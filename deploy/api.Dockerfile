FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8799 DB_PATH=/data/kpi.db TRUST_PROXY=1 NODE_NO_WARNINGS=1
COPY api/dist/server.mjs ./server.mjs
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 8799
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1:8799/api/health || exit 1
CMD ["node", "server.mjs"]
