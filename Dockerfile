# JAGO SIMANTA (জাগো সীমান্ত) — production image
# Works on Render (free web service), Hugging Face Docker Spaces (paid PRO),
# or any Docker host. The server reads PORT from the environment.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Logo ships as base64 in the GitHub snapshot (binary-safe push);
# decode it back to the real JPEG before building.
RUN base64 -d public/logo.jpg.b64 > public/logo.jpg
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
ENV NODE_ENV=production \
    PORT=7860 \
    DB_PATH=/app/data/jago-simanta.db \
    UPLOAD_DIR=/app/uploads
WORKDIR /app
COPY --from=build --chown=node:node /app /app
RUN mkdir -p /app/data /app/uploads && chown -R node:node /app/data /app/uploads
USER node
EXPOSE 7860
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||7860)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["npm", "start"]
