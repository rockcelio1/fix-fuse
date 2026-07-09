# SEC-020 — Dockerfile self-host reforçado
# - Multi-stage build (menor superfície)
# - Instalação determinística (npm ci)
# - Nginx com usuário não-root + HEALTHCHECK
# - Sem cache de layers desnecessário

FROM node:20-alpine AS builder
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine
USER 0
COPY --from=builder /app/dist /usr/share/nginx/html
COPY deploy/nginx.conf.example /etc/nginx/conf.d/default.conf
RUN chown -R nginx:nginx /usr/share/nginx/html \
    && chmod -R a-w /usr/share/nginx/html
USER 101
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
CMD ["nginx", "-g", "daemon off;"]
