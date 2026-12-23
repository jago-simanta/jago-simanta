# JAGO SIMANTA — Render free deploy bundle.
# Put these 3 files in a public GitHub repo root:
#   Dockerfile, render.yaml, jago-simanta-platform-source.zip
# Render builds this image; source comes from the zip in the repo
# (no expiring download link needed).
FROM node:22-alpine AS build
WORKDIR /app
COPY jago-simanta-platform-source.zip /tmp/source.zip
RUN unzip -q /tmp/source.zip -d /app && rm /tmp/source.zip \
 && npm ci --no-audit --no-fund \
 && npm run build \
 && npm prune --omit=dev

FROM node:22-alpine
ENV NODE_ENV=production \
    PORT=10000 \
    DB_PATH=/app/data/jago-simanta.db \
    UPLOAD_DIR=/app/uploads
WORKDIR /app
COPY --from=build --chown=node:node /app /app
RUN mkdir -p /app/data /app/uploads && chown -R node:node /app/data /app/uploads
USER node
EXPOSE 10000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||10000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["npm", "start"]
