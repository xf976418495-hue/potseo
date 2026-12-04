# Stage 1: Build the frontend app
FROM node:20-alpine AS builder
WORKDIR /app

# Copy package files and install dependencies
COPY package*.json ./
RUN npm ci

# Copy source code and build the production static files
COPY . .
RUN npm run build

# Stage 2: Create the final lightweight production image
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

# Copy the server file, package.json (defines "type": "module"), and static assets
COPY package.json ./
COPY server.js ./
COPY --from=builder /app/dist ./dist

# Expose the server port
EXPOSE 3000

# Start the web server
CMD ["node", "server.js"]
