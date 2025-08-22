import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import ngrok from 'ngrok';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
    credentials: true
  },
  transports: ['websocket', 'polling']
});

app.use(cors({
  origin: "*",
  credentials: true
}));

// Serve static files from dist directory
app.use(express.static(join(__dirname, '../dist')));

// API routes should come before the catch-all route
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

// Catch-all route for SPA - use regex pattern instead of string
app.get(/.*/, (req, res) => {
  res.sendFile(join(__dirname, '../dist/index.html'));
});

const rooms = new Map();

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  socket.on('join-room', (roomId, role) => {
    console.log(`${role} (${socket.id}) joining room ${roomId}`);
    socket.join(roomId);
    
    if (!rooms.has(roomId)) {
      rooms.set(roomId, { viewer: null, streamer: null });
    }
    
    const room = rooms.get(roomId);
    room[role] = socket.id;
    
    console.log(`Room ${roomId} state:`, room);
    
    socket.to(roomId).emit('user-joined', role, socket.id);
    
    if (room.viewer && room.streamer) {
      console.log(`Both users present in room ${roomId}, initiating connection`);
      io.to(room.viewer).emit('ready-to-connect', room.streamer);
    }
  });

  socket.on('webrtc-signal', (roomId, signal, targetId) => {
    console.log(`WebRTC signal in room ${roomId}:`, signal.type);
    
    if (targetId) {
      io.to(targetId).emit('webrtc-signal', signal, socket.id);
    } else {
      socket.to(roomId).emit('webrtc-signal', signal, socket.id);
    }
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
    
    for (const [roomId, room] of rooms.entries()) {
      let userLeft = false;
      
      if (room.viewer === socket.id) {
        room.viewer = null;
        userLeft = true;
      }
      if (room.streamer === socket.id) {
        room.streamer = null;
        userLeft = true;
      }
      
      if (userLeft) {
        console.log(`User left room ${roomId}, notifying others`);
        socket.to(roomId).emit('user-left', socket.id);
      }
      
      if (!room.viewer && !room.streamer) {
        rooms.delete(roomId);
        console.log(`Removed empty room ${roomId}`);
      }
    }
  });

  socket.on('error', (error) => {
    console.error('Socket error:', error);
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT,"0.0.0.0", async () => {
  // console.log(`Server running on http://localhost:${PORT}`);
  
  try {
    // Create secure public URL
    const url = await ngrok.connect({
      addr: PORT,
      proto: 'https' // Creates HTTPS endpoint
    });
    
    console.log('📱 PHONE ACCESS URL:');
    
  } catch (error) {
    console.log('❌ Ngrok failed, using local IP (may not work on phone)');
    console.log(`   Local: http://localhost:${PORT}`);
  }
});

server.on('error', (error) => {
  console.error('Server error:', error);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught exception:', error);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled rejection at:', promise, 'reason:', reason);
});