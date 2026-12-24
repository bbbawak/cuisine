FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY ops/chloe-reel-worker/package.json ops/chloe-reel-worker/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY backend/durable-reel-*.js backend/private-reel-staging-upload.js backend/private-reel-staging-storage.js backend/private-reel-staging-ffmpeg.js backend/database-target.js backend/supabase-ca.pem /app/backend/
COPY shared/ /app/shared/
ENV NODE_ENV=production PORT=10000 CUISINE_VIDEO_FFMPEG=/usr/bin/ffmpeg CUISINE_VIDEO_FFPROBE=/usr/bin/ffprobe CUISINE_DURABLE_REEL_TLS_CA_PATH=/app/backend/supabase-ca.pem
USER node
EXPOSE 10000
CMD ["node","/app/backend/durable-reel-processor-server.js"]
