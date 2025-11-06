import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { nanoid } from 'nanoid';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Serve static files
app.use(express.static(path.join(__dirname, '../client')));

// Game rooms storage
const rooms = new Map();
const COLORS = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316'];

// Routes
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/index.html'));
});

app.get('/screen', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/screen/index.html'));
});

app.get('/controller', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/controller/index.html'));
});

// Generate room code
function generateRoomCode() {
  return nanoid(6).toUpperCase();
}

// Create or get room
function getOrCreateRoom(roomCode) {
  if (!rooms.has(roomCode)) {
    rooms.set(roomCode, {
      code: roomCode,
      screen: null,
      controllers: new Map(),
      gameState: 'LOBBY',
      createdAt: Date.now()
    });
    console.log(`[ROOM] Created room: ${roomCode}`);
  }
  return rooms.get(roomCode);
}

// Socket.IO connection handling
io.on('connection', (socket) => {
  console.log(`[SOCKET] Client connected: ${socket.id}`);

  let currentRoom = null;
  let deviceType = null; // 'screen' or 'controller'
  let playerData = null;

  // Screen joins room
  socket.on('screen:join', (callback) => {
    const roomCode = generateRoomCode();
    const room = getOrCreateRoom(roomCode);

    if (room.screen) {
      callback({ error: 'Room already has a screen' });
      return;
    }

    room.screen = socket.id;
    currentRoom = roomCode;
    deviceType = 'screen';

    socket.join(roomCode);

    console.log(`[SCREEN] Screen joined room: ${roomCode}`);

    callback({
      success: true,
      roomCode,
      controllers: Array.from(room.controllers.values())
    });
  });

  // Controller joins room
  socket.on('controller:join', ({ roomCode, nickname }, callback) => {
    const room = rooms.get(roomCode);

    if (!room) {
      callback({ error: 'Room not found' });
      return;
    }

    if (!room.screen) {
      callback({ error: 'Screen not connected yet' });
      return;
    }

    const deviceId = socket.id;
    const color = COLORS[room.controllers.size % COLORS.length];

    playerData = {
      deviceId,
      socketId: socket.id,
      nickname: nickname || `Player ${room.controllers.size + 1}`,
      color,
      ready: false,
      connectedAt: Date.now()
    };

    room.controllers.set(deviceId, playerData);
    currentRoom = roomCode;
    deviceType = 'controller';

    socket.join(roomCode);

    console.log(`[CONTROLLER] ${playerData.nickname} joined room: ${roomCode}`);

    // Notify screen
    io.to(room.screen).emit('player:connected', playerData);

    // Send room state to controller
    callback({
      success: true,
      playerData,
      gameState: room.gameState,
      players: Array.from(room.controllers.values())
    });
  });

  // Message from controller to screen
  socket.on('controller:message', (data) => {
    if (!currentRoom || deviceType !== 'controller') return;

    const room = rooms.get(currentRoom);
    if (!room || !room.screen) return;

    console.log(`[MESSAGE] Controller → Screen:`, data);
    io.to(room.screen).emit('controller:message', {
      from: socket.id,
      playerData,
      data
    });
  });

  // Message from screen to controller(s)
  socket.on('screen:message', ({ to, data }) => {
    if (!currentRoom || deviceType !== 'screen') return;

    console.log(`[MESSAGE] Screen → Controller(s):`, data);

    if (to === 'all') {
      // Broadcast to all controllers in room
      socket.to(currentRoom).emit('screen:message', data);
    } else {
      // Send to specific controller
      io.to(to).emit('screen:message', data);
    }
  });

  // State change from screen
  socket.on('screen:state', (newState) => {
    if (!currentRoom || deviceType !== 'screen') return;

    const room = rooms.get(currentRoom);
    if (!room) return;

    room.gameState = newState;
    console.log(`[STATE] Room ${currentRoom} state changed to: ${newState}`);

    // Broadcast state to all controllers
    socket.to(currentRoom).emit('screen:state', newState);
  });

  // Player ready status
  socket.on('controller:ready', (ready) => {
    if (!currentRoom || deviceType !== 'controller') return;

    const room = rooms.get(currentRoom);
    if (!room || !playerData) return;

    playerData.ready = ready;
    room.controllers.set(playerData.deviceId, playerData);

    console.log(`[READY] ${playerData.nickname}: ${ready}`);

    // Notify screen
    io.to(room.screen).emit('player:ready', {
      deviceId: playerData.deviceId,
      ready
    });
  });

  // Disconnect
  socket.on('disconnect', () => {
    console.log(`[SOCKET] Client disconnected: ${socket.id}`);

    if (!currentRoom) return;

    const room = rooms.get(currentRoom);
    if (!room) return;

    if (deviceType === 'screen') {
      console.log(`[SCREEN] Screen left room: ${currentRoom}`);
      // Notify all controllers
      socket.to(currentRoom).emit('screen:disconnected');
      // Clean up room after delay
      setTimeout(() => {
        rooms.delete(currentRoom);
        console.log(`[ROOM] Deleted room: ${currentRoom}`);
      }, 5000);
    } else if (deviceType === 'controller' && playerData) {
      console.log(`[CONTROLLER] ${playerData.nickname} left room: ${currentRoom}`);
      room.controllers.delete(playerData.deviceId);
      // Notify screen
      if (room.screen) {
        io.to(room.screen).emit('player:disconnected', playerData.deviceId);
      }
    }
  });
});

// Clean up old rooms (every 5 minutes)
setInterval(() => {
  const now = Date.now();
  const ROOM_LIFETIME = 30 * 60 * 1000; // 30 minutes

  for (const [code, room] of rooms.entries()) {
    if (now - room.createdAt > ROOM_LIFETIME && room.controllers.size === 0) {
      rooms.delete(code);
      console.log(`[CLEANUP] Deleted inactive room: ${code}`);
    }
  }
}, 5 * 60 * 1000);

const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`
╔════════════════════════════════════════╗
║   Local AirConsole Server Started!    ║
╚════════════════════════════════════════╝

🎮 Server running on:
   - Local:   http://localhost:${PORT}
   - Network: http://192.168.1.47:${PORT}

📺 Screen:     http://localhost:${PORT}/screen
🎮 Controller: http://localhost:${PORT}/controller

Press Ctrl+C to stop
  `);
});
