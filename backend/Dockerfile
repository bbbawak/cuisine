FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY backend/package*.json ./backend/
RUN npm ci --prefix backend --omit=dev
COPY backend ./backend
COPY shared ./shared
COPY src/lib/pantry.js ./src/lib/pantry.js
ENV NODE_ENV=production CUISINE_DATABASE=1 PORT=5556 CUISINE_DB_DIR=/data/database DATA_DIR=/data/documents VIDEO_DIR=/data/videos
RUN mkdir -p /data/database /data/documents /data/videos && chown -R node:node /data /app
USER node
EXPOSE 5556
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/system/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node","backend/index.js"]
