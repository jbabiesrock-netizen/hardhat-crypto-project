#!/bin/bash

# ===========================================
# POLYGON BOT DASHBOARD - QUICK START
# ===========================================

echo "🚀 Polygon Bot Dashboard - Quick Start"
echo "======================================"
echo ""

# Check if .env exists
if [ ! -f .env ]; then
    echo "📝 No .env file found. Creating from template..."
    cp .env.example .env
    echo "✅ Created .env file"
    echo ""
    echo "⚠️  IMPORTANT: Edit .env and add your PRIVATE_KEY before starting"
    echo "   The server requires a valid private key to run"
    echo ""
    read -p "Press Enter after you've added your PRIVATE_KEY to .env..."
    echo ""
fi

# Check if node_modules exists
if [ ! -d node_modules ]; then
    echo "📦 Installing dependencies..."
    npm install
    echo ""
fi

# Kill any existing server
echo "🔄 Stopping any existing server..."
pkill -f "node.*server-integrated" 2>/dev/null
sleep 2

# Start the server
echo "🚀 Starting dashboard server..."
echo ""
npm start
