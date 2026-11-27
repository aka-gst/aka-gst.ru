# akkaunty на bonita (сессия сайта, 28.11.2026): общий вход «аккаунт aka-gst» для игр и Творча.
# Контекст сборки — папка с белым списком из репо _services/akkaunty: src/, client/, package.json, package-lock.json.
# Образ на Debian (slim), не alpine: better-sqlite3 и argon2 ставятся готовыми бинарниками под glibc.
# Наружу порт не публикуется: контейнер в сети zakriva-net, Caddy ходит на akkaunty:8473.
FROM node:24-slim
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8473 DB_PATH=/data/akkaunty.sqlite3 TRUST_PROXY=1
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY src ./src
COPY client ./client
RUN mkdir -p /data && chown -R node:node /data
VOLUME /data
USER node
EXPOSE 8473
HEALTHCHECK --interval=30s --timeout=3s CMD node -e "fetch('http://127.0.0.1:8473/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "src/server.js"]
