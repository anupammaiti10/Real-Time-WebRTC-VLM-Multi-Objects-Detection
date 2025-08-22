#!/bin/bash

echo "🚀 Starting WebRTC Object Detection Demo"
echo "========================================"

# Check if Docker is available
if command -v docker &> /dev/null; then
    echo "📦 Using Docker deployment..."
    
    # Build and start with docker-compose
    docker-compose up --build
else
    echo "🔧 Using local development mode..."
    
    # Install dependencies if needed
    if [ ! -d "node_modules" ]; then
        echo "📥 Installing frontend dependencies..."
        npm install
    fi
    
    if [ ! -d "server/node_modules" ]; then
        echo "📥 Installing server dependencies..."
        cd server && npm install && cd ..
    fi
    
    # Start server in background
    echo "🚀 Starting signaling server..."
    cd server && npm start &
    SERVER_PID=$!
    
    # Wait a moment for server to start
    sleep 2
    
    # Start frontend
    echo "🚀 Starting frontend..."
    cd .. && npm run dev &
    FRONTEND_PID=$!
    
    echo ""
    echo "✅ Demo is starting up..."
    echo "📱 Browser (Viewer): http://localhost:3000"
    echo "📞 Phone (Streamer): Scan QR code or use URL from browser"
    echo ""
    echo "Press Ctrl+C to stop"
    
    # Wait for user interrupt
    trap 'echo "🛑 Shutting down..."; kill $SERVER_PID $FRONTEND_PID; exit 0' SIGINT
    wait
fi