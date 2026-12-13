import {
  AmmoInventory,
  AmmoType,
  ArenaId,
  CardboardDecoy,
  FighterState,
  InjuryState,
  ShotResolution,
  Stance,
  Vec3,
} from '../core/types';

export type StatsMode = 'FAIR' | 'GEAR';
export type OnlineRole = 'HOST' | 'GUEST';

export interface OnlineMatchStartInfo {
  roomCode: string;
  role: OnlineRole;
  arena: ArenaId;
  statsMode: StatsMode;
  opponentFighter: FighterState;
  opponentWallTier: number;
}

export type RelayPacket =
  | {
      kind: 'HIDER_STATE';
      x: number;
      stance: Stance;
      diveTimer: number;
      diveDir: -1 | 1;
      hp: number;
      ammo: AmmoInventory;
    }
  | {
      kind: 'DECOY_SPAWNED';
      decoy: CardboardDecoy;
    }
  | {
      kind: 'WALL_PATCHED';
      nearX: number;
    }
  | {
      kind: 'SHOT_FIRED';
      aimPoint: Vec3;
      ammo: AmmoType;
      shooterAmmoAfter: AmmoInventory;
      resolution: ShotResolution;
      targetHpAfter: number;
      targetInjuriesAfter: InjuryState;
    }
  | {
      kind: 'SHOOTER_OUT_OF_AMMO';
    }
  | {
      kind: 'EMOTE';
      text: string;
    };

export interface MultiplayerEvents {
  onStatusChange?: (connected: boolean, onlineCount: number) => void;
  onQueueWaiting?: () => void;
  onRoomCreated?: (roomCode: string, statsMode: StatsMode) => void;
  onRoomError?: (message: string) => void;
  onMatchStart?: (info: OnlineMatchStartInfo) => void;
  onRelayPacket?: (packet: RelayPacket) => void;
  onOpponentLeft?: () => void;
}

export function applyFairModeNormalization(fighter: FighterState): FighterState {
  return {
    ...fighter,
    combatPower: 300,
    maxHp: 220,
    hp: 220,
    baseDamage: 56,
    moveSpeed: 5.1,
    ammo: {
      STANDARD: 2,
      ARMOR_PIERCING: Math.min(1, fighter.ammo.ARMOR_PIERCING),
      BUNKER_BUSTER: Math.min(1, fighter.ammo.BUNKER_BUSTER),
      SCATTER_SHOT: Math.min(1, fighter.ammo.SCATTER_SHOT),
    },
    decoyCharges: Math.max(1, Math.min(2, fighter.decoyCharges)),
  };
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private events: MultiplayerEvents;
  public connected = false;
  public onlineCount = 1;
  private connectPromise: Promise<boolean> | null = null;

  constructor(events: MultiplayerEvents) {
    this.events = events;
  }

  public setEvents(events: MultiplayerEvents): void {
    this.events = { ...this.events, ...events };
  }

  public ensureConnected(): Promise<boolean> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve(true);
    }
    if (this.connectPromise) {
      return this.connectPromise;
    }

    this.connectPromise = new Promise<boolean>((resolve) => {
      try {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const url = `${proto}//${window.location.host}/ws`;
        const socket = new WebSocket(url);
        this.ws = socket;

        const timeout = window.setTimeout(() => {
          if (socket.readyState !== WebSocket.OPEN) {
            socket.close();
            this.connected = false;
            this.connectPromise = null;
            resolve(false);
          }
        }, 4500);

        socket.addEventListener('open', () => {
          window.clearTimeout(timeout);
          this.connected = true;
          this.connectPromise = null;
          this.events.onStatusChange?.(true, this.onlineCount);
          resolve(true);
        });

        socket.addEventListener('message', (ev) => {
          try {
            const msg = JSON.parse(String(ev.data));
            this.handleServerMessage(msg);
          } catch {
            // Ignore malformed message
          }
        });

        socket.addEventListener('close', () => {
          window.clearTimeout(timeout);
          this.connected = false;
          this.ws = null;
          this.connectPromise = null;
          this.events.onStatusChange?.(false, this.onlineCount);
          resolve(false);
        });

        socket.addEventListener('error', () => {
          window.clearTimeout(timeout);
          this.connected = false;
          this.connectPromise = null;
          resolve(false);
        });
      } catch {
        this.connectPromise = null;
        resolve(false);
      }
    });

    return this.connectPromise;
  }

  public async startQuickMatch(
    fighter: FighterState,
    arena: ArenaId,
    wallTier: number
  ): Promise<boolean> {
    const ok = await this.ensureConnected();
    if (!ok) return false;
    this.sendRaw({ type: 'QUICK_MATCH', fighter, arena, wallTier });
    return true;
  }

  public async createRoom(
    fighter: FighterState,
    arena: ArenaId,
    wallTier: number,
    statsMode: StatsMode
  ): Promise<boolean> {
    const ok = await this.ensureConnected();
    if (!ok) return false;
    this.sendRaw({ type: 'CREATE_ROOM', fighter, arena, wallTier, statsMode });
    return true;
  }

  public async joinRoom(
    roomCode: string,
    fighter: FighterState,
    wallTier: number
  ): Promise<boolean> {
    const ok = await this.ensureConnected();
    if (!ok) return false;
    this.sendRaw({ type: 'JOIN_ROOM', roomCode, fighter, wallTier });
    return true;
  }

  public cancelQueue(): void {
    this.sendRaw({ type: 'CANCEL_QUEUE' });
  }

  public leaveMatch(): void {
    this.sendRaw({ type: 'LEAVE_MATCH' });
  }

  public sendRelay(packet: RelayPacket): void {
    this.sendRaw({ type: 'RELAY', payload: packet });
  }

  private sendRaw(obj: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
    }
  }

  private handleServerMessage(msg: Record<string, unknown>): void {
    if (typeof msg.onlineCount === 'number') {
      this.onlineCount = msg.onlineCount;
      this.events.onStatusChange?.(this.connected, this.onlineCount);
    }

    switch (msg.type) {
      case 'WELCOME':
        this.events.onStatusChange?.(true, this.onlineCount);
        break;
      case 'QUEUE_WAITING':
        this.events.onQueueWaiting?.();
        break;
      case 'ROOM_CREATED':
        this.events.onRoomCreated?.(
          String(msg.roomCode),
          msg.statsMode === 'GEAR' ? 'GEAR' : 'FAIR'
        );
        break;
      case 'ROOM_ERROR':
        this.events.onRoomError?.(String(msg.message || '無法加入房間'));
        break;
      case 'MATCH_START':
        this.events.onMatchStart?.({
          roomCode: String(msg.roomCode),
          role: msg.role === 'HOST' ? 'HOST' : 'GUEST',
          arena: (msg.arena as ArenaId) || 'SEA_ISLANDS',
          statsMode: msg.statsMode === 'GEAR' ? 'GEAR' : 'FAIR',
          opponentFighter: msg.opponentFighter as FighterState,
          opponentWallTier: Number(msg.opponentWallTier || 2),
        });
        break;
      case 'RELAY':
        if (msg.payload) {
          this.events.onRelayPacket?.(msg.payload as RelayPacket);
        }
        break;
      case 'OPPONENT_LEFT':
        this.events.onOpponentLeft?.();
        break;
    }
  }
}
