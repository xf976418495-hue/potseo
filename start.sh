#!/bin/bash

# Define colors
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${BLUE}===================================================${NC}"
echo -e "${GREEN}   Starting SEO Workspace Portal in Production...${NC}"
echo -e "${BLUE}===================================================${NC}"

# Set production environment variables
export NODE_ENV=production
export PORT=3000

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo -e "${YELLOW}Error: Node.js is not installed. Please install Node.js first.${NC}"
    exit 1
fi

# Video compression uses server-side FFmpeg constant-quality encoding.
if command -v ffmpeg &> /dev/null; then
    echo -e "${GREEN}FFmpeg detected. High-quality server video compression is ready.${NC}"
else
    echo -e "${YELLOW}Warning: FFmpeg is not installed. The portal can start, but video compression will be unavailable.${NC}"
    echo -e "${YELLOW}Install it first (CentOS/Alma/Rocky: dnf install -y epel-release && dnf install -y ffmpeg; Ubuntu: apt update && apt install -y ffmpeg).${NC}"
fi

# Check if PM2 is installed for background running
if command -v pm2 &> /dev/null; then
    echo -e "${GREEN}PM2 detected. Starting application as background daemon...${NC}"
    pm2 start server.js --name "seo-workspace" --update-env
    echo -e "${GREEN}Application started under PM2. Check status with: pm2 status${NC}"
else
    echo -e "${YELLOW}PM2 not detected. Starting application in foreground...${NC}"
    echo -e "${BLUE}Press Ctrl+C to stop.${NC}"
    node server.js
fi
