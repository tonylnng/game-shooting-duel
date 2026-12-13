import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { fileURLToPath } from 'node:url';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const WS_PORT = Number(process.env.WS_TLS_PORT || process.env.WS_PORT || 8787);
const HEALTH_PORT = Number(process.env.HEALTH_PORT || 8081);
const TLS_CERT_PATH = process.env.TLS_CERT || '';
const TLS_KEY_PATH = process.env.TLS_KEY || '';

/** @typedef {{ id: string, socket: import('node:net').Socket, alive: boolean, roomCode: string | null, partner: ClientConn | null, meta: any }} ClientConn */

/** @type {Set<ClientConn>} */
const allClients = new Set();

/** @type {ClientConn | null} */
let quickMatchWaiting = null;

/** @type {Map<string, { code: string, host: ClientConn, arena: string, statsMode: 'FAIR' | 'GEAR', hostFighter: any, hostWallTier: number }>} */
const waitingRooms = new Map();

function encodeWsFrame(opcode, payloadBuf) {
  const len = payloadBuf.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x80 | opcode, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuf]);
}

function sendJson(client, msg) {
  if (!client || client.socket.destroyed) return;
  try {
    const buf = Buffer.from(JSON.stringify(msg), 'utf8');
    client.socket.write(encodeWsFrame(0x01, buf));
  } catch {
    // Ignore write errors on closing sockets
  }
}

function generateRoomCode() {
  for (let i = 0; i < 50; i++) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    if (!waitingRooms.has(code)) return code;
  }
  return String(Date.now()).slice(-4);
}

function cleanupClientQueueAndRoom(client) {
  if (quickMatchWaiting === client) {
    quickMatchWaiting = null;
  }
  if (client.roomCode && waitingRooms.has(client.roomCode)) {
    const room = waitingRooms.get(client.roomCode);
    if (room && room.host === client) {
      waitingRooms.delete(client.roomCode);
    }
  }
  client.roomCode = null;
}

function disconnectClient(client) {
  if (!allClients.has(client)) return;
  allClients.delete(client);
  cleanupClientQueueAndRoom(client);

  if (client.partner) {
    const other = client.partner;
    client.partner = null;
    other.partner = null;
    sendJson(other, { type: 'OPPONENT_LEFT' });
  }

  try {
    client.socket.destroy();
  } catch {
    // Ignore
  }
}

function pairPlayers(host, guest, roomCode, arena, statsMode) {
  cleanupClientQueueAndRoom(host);
  cleanupClientQueueAndRoom(guest);

  host.partner = guest;
  guest.partner = host;
  host.roomCode = roomCode;
  guest.roomCode = roomCode;

  sendJson(host, {
    type: 'MATCH_START',
    roomCode,
    role: 'HOST',
    arena,
    statsMode,
    opponentFighter: guest.meta.fighter,
    opponentWallTier: guest.meta.wallTier,
  });

  sendJson(guest, {
    type: 'MATCH_START',
    roomCode,
    role: 'GUEST',
    arena,
    statsMode,
    opponentFighter: host.meta.fighter,
    opponentWallTier: host.meta.wallTier,
  });
}

function handleClientMessage(client, msg) {
  if (!msg || typeof msg.type !== 'string') return;

  switch (msg.type) {
    case 'PING':
      sendJson(client, { type: 'PONG', onlineCount: allClients.size });
      break;

    case 'CANCEL_QUEUE':
      cleanupClientQueueAndRoom(client);
      sendJson(client, { type: 'QUEUE_CANCELLED' });
      break;

    case 'QUICK_MATCH': {
      cleanupClientQueueAndRoom(client);
      client.meta = {
        fighter: msg.fighter,
        arena: msg.arena || 'SEA_ISLANDS',
        wallTier: msg.wallTier || 2,
      };

      if (quickMatchWaiting && quickMatchWaiting !== client && !quickMatchWaiting.socket.destroyed) {
        const host = quickMatchWaiting;
        quickMatchWaiting = null;
        const code = generateRoomCode();
        pairPlayers(host, client, code, host.meta.arena, 'FAIR');
      } else {
        quickMatchWaiting = client;
        sendJson(client, { type: 'QUEUE_WAITING', onlineCount: allClients.size });
      }
      break;
    }

    case 'CREATE_ROOM': {
      cleanupClientQueueAndRoom(client);
      const code = generateRoomCode();
      const statsMode = msg.statsMode === 'GEAR' ? 'GEAR' : 'FAIR';
      const arena = msg.arena || 'SEA_ISLANDS';
      client.meta = {
        fighter: msg.fighter,
        arena,
        wallTier: msg.wallTier || 1,
      };
      client.roomCode = code;
      waitingRooms.set(code, {
        code,
        host: client,
        arena,
        statsMode,
        hostFighter: msg.fighter,
        hostWallTier: msg.wallTier || 1,
      });
      sendJson(client, {
        type: 'ROOM_CREATED',
        roomCode: code,
        statsMode,
        arena,
      });
      break;
    }

    case 'JOIN_ROOM': {
      const code = String(msg.roomCode || '').trim();
      const room = waitingRooms.get(code);
      if (!room || room.host === client || room.host.socket.destroyed) {
        sendJson(client, {
          type: 'ROOM_ERROR',
          message: '找不到此房號，或房間已關閉',
        });
        return;
      }
      waitingRooms.delete(code);
      client.meta = {
        fighter: msg.fighter,
        arena: room.arena,
        wallTier: msg.wallTier || 1,
      };
      pairPlayers(room.host, client, code, room.arena, room.statsMode);
      break;
    }

    case 'LEAVE_MATCH': {
      cleanupClientQueueAndRoom(client);
      if (client.partner) {
        const other = client.partner;
        client.partner = null;
        other.partner = null;
        sendJson(other, { type: 'OPPONENT_LEFT' });
      }
      break;
    }

    case 'RELAY': {
      if (client.partner && !client.partner.socket.destroyed) {
        sendJson(client.partner, {
          type: 'RELAY',
          payload: msg.payload,
        });
      }
      break;
    }
  }
}

export function attachWebSocketUpgrade(server, pathPrefix = '/ws') {
  server.on('upgrade', (req, socket) => {
    const reqPath = (req.url || '').split('?')[0];
    if (pathPrefix && reqPath !== pathPrefix && !reqPath.startsWith(`${pathPrefix}/`)) {
      // Allow Vite HMR websocket upgrades on '/' to pass through undisturbed!
      return;
    }

    const key = req.headers['sec-websocket-key'];
    if (!key || Array.isArray(key)) {
      socket.destroy();
      return;
    }

    const accept = crypto
      .createHash('sha1')
      .update(key + WS_GUID)
      .digest('base64');

    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${accept}`,
        '\r\n',
      ].join('\r\n')
    );

    socket.setNoDelay(true);

    /** @type {ClientConn} */
    const client = {
      id: crypto.randomUUID(),
      socket,
      alive: true,
      roomCode: null,
      partner: null,
      meta: {},
    };
    allClients.add(client);

    sendJson(client, {
      type: 'WELCOME',
      clientId: client.id,
      onlineCount: allClients.size,
    });

    let recvBuf = Buffer.alloc(0);

    socket.on('data', (chunk) => {
      recvBuf = Buffer.concat([recvBuf, chunk]);

      while (recvBuf.length >= 2) {
        const byte0 = recvBuf[0];
        const opcode = byte0 & 0x0f;
        const byte1 = recvBuf[1];
        const masked = (byte1 & 0x80) !== 0;
        let payloadLen = byte1 & 0x7f;
        let offset = 2;

        if (payloadLen === 126) {
          if (recvBuf.length < 4) return;
          payloadLen = recvBuf.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (recvBuf.length < 10) return;
          payloadLen = Number(recvBuf.readBigUInt64BE(2));
          offset = 10;
        }

        if (payloadLen > 1024 * 256) {
          disconnectClient(client);
          return;
        }

        const maskLen = masked ? 4 : 0;
        if (recvBuf.length < offset + maskLen + payloadLen) {
          return;
        }

        let mask = null;
        if (masked) {
          mask = recvBuf.subarray(offset, offset + 4);
          offset += 4;
        }

        const payload = Buffer.from(recvBuf.subarray(offset, offset + payloadLen));
        recvBuf = recvBuf.subarray(offset + payloadLen);

        if (mask) {
          for (let i = 0; i < payload.length; i++) {
            payload[i] ^= mask[i & 3];
          }
        }

        client.alive = true;

        if (opcode === 0x08) {
          // Close frame
          disconnectClient(client);
          return;
        } else if (opcode === 0x09) {
          // Ping -> Pong
          socket.write(encodeWsFrame(0x0a, payload));
        } else if (opcode === 0x01) {
          try {
            const parsed = JSON.parse(payload.toString('utf8'));
            handleClientMessage(client, parsed);
          } catch {
            // Ignore malformed JSON
          }
        }
      }
    });

    socket.on('close', () => disconnectClient(client));
    socket.on('end', () => disconnectClient(client));
    socket.on('error', () => disconnectClient(client));
  });
}

const requestHandler = (req, res) => {
  if (req.url === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, clients: allClients.size, rooms: waitingRooms.size }));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('shootingduel-ws multiplayer server active');
};

const isMainEntry =
  process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (isMainEntry) {
  const useTls = Boolean(TLS_CERT_PATH && TLS_KEY_PATH && fs.existsSync(TLS_CERT_PATH));
  const mainServer = useTls
    ? https.createServer(
        {
          cert: fs.readFileSync(TLS_CERT_PATH),
          key: fs.readFileSync(TLS_KEY_PATH),
        },
        requestHandler
      )
    : http.createServer(requestHandler);

  attachWebSocketUpgrade(mainServer, '/ws');

  mainServer.listen(WS_PORT, '0.0.0.0', () => {
    console.log(
      `[shootingduel-ws] listening on ${useTls ? 'wss' : 'ws'}://0.0.0.0:${WS_PORT}`
    );
  });

  if (useTls && HEALTH_PORT && HEALTH_PORT !== WS_PORT) {
    http.createServer(requestHandler).listen(HEALTH_PORT, '0.0.0.0', () => {
      console.log(`[shootingduel-ws] healthcheck on http://0.0.0.0:${HEALTH_PORT}/healthz`);
    });
  }

  // Keepalive heartbeat every 25s
  setInterval(() => {
    for (const c of allClients) {
      if (c.socket.destroyed) {
        disconnectClient(c);
        continue;
      }
      try {
        c.socket.write(encodeWsFrame(0x09, Buffer.alloc(0)));
      } catch {
        disconnectClient(c);
      }
    }
  }, 25000);
}
