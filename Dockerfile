# Stage 1: Build Unified SEO Writer & GSC Hub
FROM node:24-alpine AS builder-writer
WORKDIR /app/seo-writer-pwa
COPY seo-writer-pwa/package*.json ./
RUN ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci
COPY seo-writer-pwa/ ./
RUN npm run build

# Stage 3: Build Media Compressor
FROM node:24-alpine AS builder-media
WORKDIR /app/media-compressor
COPY media-compressor/package*.json ./
RUN npm ci
COPY media-compressor/ ./
RUN npm run build

# Stage 6: Build Prompt Extractor
FROM node:24-alpine AS builder-prompt
WORKDIR /app/prompt-extractor
COPY prompt-extractor/package*.json ./
RUN npm ci
COPY prompt-extractor/ ./
RUN npm run build

# Stage 7: Production Runner
FROM node:24-alpine AS runner
WORKDIR /app

# Use a real constant-quality video encoder in production. Browser
# MediaRecorder treats bitrate as a hint and can produce visibly blurry files.
RUN apk add --no-cache ffmpeg

# Set production environment variables
ENV NODE_ENV=production
ENV PORT=3000

# Copy root server & shared portal files
COPY package.json ./
COPY server.js video-target.js health-check-service.js ./
COPY index.html ./
COPY global-theme.css global-theme.js global-header.css global-header.js help-widget.js ./
COPY assets ./assets
COPY help ./help
COPY site-health-check ./site-health-check
COPY gsc-boost ./gsc-boost
COPY seo-planner ./seo-planner
COPY chatgpt-bridge ./chatgpt-bridge
COPY footer-qrcode.jpg ./
COPY *.webp ./

# Copy compiled frontend assets from building stages
COPY --from=builder-writer /app/seo-writer-pwa/dist ./seo-writer-pwa/dist
COPY --from=builder-media /app/media-compressor/dist ./media-compressor/dist
COPY --from=builder-prompt /app/prompt-extractor/dist ./prompt-extractor/dist

EXPOSE 3000

# Start Portal Server in production mode
CMD ["node", "server.js"]
