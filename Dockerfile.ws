# shootingduel-ws: Real-time 1v1 multiplayer WebSocket server over internal TLS/HTTPS
FROM node:22-alpine

RUN apk add --no-cache openssl && \
    mkdir -p /certs && \
    openssl req -x509 -newkey rsa:2048 -nodes \
      -keyout /certs/shootingduel-ws.key \
      -out /certs/shootingduel-ws.crt \
      -days 3650 \
      -subj "/CN=shootingduel-ws"

WORKDIR /app
COPY server/wsServer.mjs ./wsServer.mjs

ENV TLS_CERT=/certs/shootingduel-ws.crt
ENV TLS_KEY=/certs/shootingduel-ws.key
ENV WS_TLS_PORT=8444
ENV HEALTH_PORT=8081

EXPOSE 8444 8081
CMD ["node", "wsServer.mjs"]
