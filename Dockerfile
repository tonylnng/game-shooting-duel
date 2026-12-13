# Stage 1: Compile TypeScript + Three.js production bundle
FROM node:22-alpine AS builder
WORKDIR /build

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html tsconfig.json vite.config.ts ./
COPY server ./server
COPY src ./src
RUN npm run build

# Stage 2: Serve game bundle over internal HTTPS via Caddy 2
FROM caddy:2-alpine
COPY deploy/Caddyfile.web /etc/caddy/Caddyfile
COPY --from=builder /build/dist /srv/shootingduel-web
EXPOSE 8443 8080
