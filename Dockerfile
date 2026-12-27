# Image frontend Policare: dibangun dengan Node, disajikan oleh Caddy.
FROM node:22-bookworm AS bangun
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Alamat backend ditanam saat build, jadi image harus dibangun ulang bila alamatnya berubah.
ARG VITE_API_URL
RUN test -n "$VITE_API_URL" || (echo "VITE_API_URL kosong: isi ALAMAT di .env" && exit 1)
RUN VITE_API_URL="$VITE_API_URL" npm run build

FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=bangun /app/dist /srv
