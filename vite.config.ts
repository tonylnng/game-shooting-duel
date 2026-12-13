import { defineConfig } from 'vite';
// @ts-expect-error Pure ESM server helper shared between standalone container and Vite dev server
import { attachWebSocketUpgrade } from './server/wsServer.mjs';

export default defineConfig({
  server: {
    port: 5173,
    host: true,
  },
  plugins: [
    {
      name: 'shootingduel-inline-ws',
      configureServer(server) {
        if (server.httpServer) {
          attachWebSocketUpgrade(server.httpServer, '/ws');
        }
      },
    },
  ],
});
