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
  },
  pingTimeout: 10000,
  pingInterval: 5000
});

// Serve static files
app.use(express.static(path.join(__dirname, '../client')));

// ============================================
// CONFIGURATION
// ============================================
const CONFIG = {
  ROOM_LIFETIME: 60 * 60 * 1000,       // 1 hour max room lifetime
  RECONNECT_GRACE_PERIOD: 30 * 1000,   // 30 seconds to reconnect
  SCREEN_GRACE_PERIOD: 60 * 1000,      // 60 seconds for screen to reconnect
  CLEANUP_INTERVAL: 60 * 1000,         // Check for cleanup every minute
  MAX_PLAYERS: 4,
  SESSION_TOKEN_LENGTH: 16
};

const COLORS = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316'];

// ============================================
// DATA STORAGE
// ============================================
const rooms = new Map();           // roomCode -> Room
const sessions = new Map();        // sessionToken -> SessionData
const socketToSession = new Map(); // socketId -> sessionToken

// ============================================
// ROUTES
// ============================================
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/index.html'));
});

app.get('/screen', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/screen/index.html'));
});

app.get('/controller', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/controller/index.html'));
});

// API endpoint to check room status
app.get('/api/room/:code', (req, res) => {
  const room = rooms.get(req.params.code.toUpperCase());
  if (!room) {
    return res.json({ exists: false });
  }
  res.json({
    exists: true,
    hasScreen: !!room.screen,
    playerCount: room.controllers.size,
    gameState: room.gameState,
    canJoin: room.controllers.size < CONFIG.MAX_PLAYERS
  });
});

// ============================================
// UTILITY FUNCTIONS
// ============================================
function generateRoomCode() {
  return nanoid(6).toUpperCase();
}

function generateSessionToken() {
  return nanoid(CONFIG.SESSION_TOKEN_LENGTH);
}

function getOrCreateRoom(roomCode) {
  if (!rooms.has(roomCode)) {
    rooms.set(roomCode, {
      code: roomCode,
      screen: null,
      screenSession: null,
      screenDisconnectedAt: null,
      controllers: new Map(),
      gameState: 'LOBBY',
      createdAt: Date.now(),
      lastActivity: Date.now(),
      pausedDueToDisconnect: false
    });
    console.log(`[ROOM] Created room: ${roomCode}`);
  }
  return rooms.get(roomCode);
}

function updateRoomActivity(roomCode) {
  const room = rooms.get(roomCode);
  if (room) {
    room.lastActivity = Date.now();
  }
}

function getAvailableColor(room) {
  const usedColors = new Set(
    Array.from(room.controllers.values()).map(p => p.color)
  );
  return COLORS.find(c => !usedColors.has(c)) || COLORS[room.controllers.size % COLORS.length];
}

// ============================================
// SESSION MANAGEMENT
// ============================================
function createSession(type, roomCode, data = {}) {
  const token = generateSessionToken();
  const session = {
    token,
    type, // 'screen' or 'controller'
    roomCode,
    socketId: null,
    connected: false,
    disconnectedAt: null,
    data,
    createdAt: Date.now()
  };
  sessions.set(token, session);
  console.log(`[SESSION] Created ${type} session: ${token.substring(0, 8)}...`);
  return session;
}

function getSessionByToken(token) {
  return sessions.get(token);
}

function cleanupSession(token) {
  const session = sessions.get(token);
  if (session && session.socketId) {
    socketToSession.delete(session.socketId);
  }
  sessions.delete(token);
  console.log(`[SESSION] Cleaned up session: ${token.substring(0, 8)}...`);
}

// ============================================
// SOCKET.IO CONNECTION HANDLING
// ============================================
io.on('connection', (socket) => {
  console.log(`[SOCKET] Client connected: ${socket.id}`);

  let currentSession = null;

  // ----------------------------------------
  // SCREEN: Create new room
  // ----------------------------------------
  socket.on('screen:join', (data, callback) => {
    // Check if reconnecting with existing session
    if (data?.sessionToken) {
      const existingSession = getSessionByToken(data.sessionToken);
      if (existingSession && existingSession.type === 'screen') {
        const room = rooms.get(existingSession.roomCode);
        if (room) {
          // Reconnection!
          console.log(`[SCREEN] Reconnecting to room: ${room.code}`);

          existingSession.socketId = socket.id;
          existingSession.connected = true;
          existingSession.disconnectedAt = null;

          room.screen = socket.id;
          room.screenSession = existingSession.token;
          room.screenDisconnectedAt = null;
          room.pausedDueToDisconnect = false;

          socketToSession.set(socket.id, existingSession.token);
          currentSession = existingSession;

          socket.join(room.code);

          // Notify controllers that screen is back
          socket.to(room.code).emit('screen:reconnected');

          callback({
            success: true,
            reconnected: true,
            roomCode: room.code,
            sessionToken: existingSession.token,
            controllers: Array.from(room.controllers.values()).map(c => ({
              deviceId: c.deviceId,
              nickname: c.nickname,
              color: c.color,
              ready: c.ready,
              connected: c.connected
            })),
            gameState: room.gameState
          });
          return;
        }
      }
    }

    // Create new room
    const roomCode = generateRoomCode();
    const room = getOrCreateRoom(roomCode);

    if (room.screen) {
      callback({ error: 'Room already has a screen' });
      return;
    }

    const session = createSession('screen', roomCode);
    session.socketId = socket.id;
    session.connected = true;

    room.screen = socket.id;
    room.screenSession = session.token;

    socketToSession.set(socket.id, session.token);
    currentSession = session;

    socket.join(roomCode);

    console.log(`[SCREEN] Screen joined room: ${roomCode}`);

    callback({
      success: true,
      roomCode,
      sessionToken: session.token,
      controllers: []
    });
  });

  // ----------------------------------------
  // CONTROLLER: Join existing room
  // ----------------------------------------
  socket.on('controller:join', ({ roomCode, nickname, sessionToken }, callback) => {
    const normalizedCode = roomCode?.toUpperCase();

    // Check if reconnecting with existing session
    if (sessionToken) {
      const existingSession = getSessionByToken(sessionToken);
      if (existingSession && existingSession.type === 'controller') {
        const room = rooms.get(existingSession.roomCode);
        if (room) {
          const playerData = room.controllers.get(existingSession.data.deviceId);
          if (playerData) {
            // Reconnection!
            console.log(`[CONTROLLER] ${playerData.nickname} reconnecting to room: ${room.code}`);

            existingSession.socketId = socket.id;
            existingSession.connected = true;
            existingSession.disconnectedAt = null;

            playerData.socketId = socket.id;
            playerData.connected = true;
            playerData.disconnectedAt = null;

            socketToSession.set(socket.id, existingSession.token);
            currentSession = existingSession;

            socket.join(room.code);

            // Notify screen of reconnection
            if (room.screen) {
              io.to(room.screen).emit('player:reconnected', {
                deviceId: playerData.deviceId,
                nickname: playerData.nickname
              });
            }

            callback({
              success: true,
              reconnected: true,
              playerData: {
                deviceId: playerData.deviceId,
                nickname: playerData.nickname,
                color: playerData.color,
                ready: playerData.ready
              },
              sessionToken: existingSession.token,
              gameState: room.gameState,
              players: Array.from(room.controllers.values()).map(c => ({
                deviceId: c.deviceId,
                nickname: c.nickname,
                color: c.color,
                ready: c.ready,
                connected: c.connected
              }))
            });
            return;
          }
        }
      }
    }

    // New join
    const room = rooms.get(normalizedCode);

    if (!room) {
      callback({ error: 'Room not found', errorCode: 'ROOM_NOT_FOUND' });
      return;
    }

    if (!room.screen && !room.screenDisconnectedAt) {
      callback({ error: 'Screen not connected yet', errorCode: 'NO_SCREEN' });
      return;
    }

    if (room.controllers.size >= CONFIG.MAX_PLAYERS) {
      callback({ error: 'Room is full', errorCode: 'ROOM_FULL' });
      return;
    }

    // Check if nickname already exists
    const existingPlayer = Array.from(room.controllers.values()).find(
      p => p.nickname.toLowerCase() === (nickname || '').toLowerCase()
    );
    if (existingPlayer && existingPlayer.connected) {
      callback({ error: 'Nickname already taken', errorCode: 'NICKNAME_TAKEN' });
      return;
    }

    const deviceId = nanoid(10);
    const color = getAvailableColor(room);
    const playerNickname = nickname || `Player ${room.controllers.size + 1}`;

    const playerData = {
      deviceId,
      socketId: socket.id,
      nickname: playerNickname,
      color,
      ready: false,
      connected: true,
      disconnectedAt: null,
      connectedAt: Date.now()
    };

    const session = createSession('controller', normalizedCode, { deviceId });
    session.socketId = socket.id;
    session.connected = true;

    room.controllers.set(deviceId, playerData);
    socketToSession.set(socket.id, session.token);
    currentSession = session;

    socket.join(normalizedCode);
    updateRoomActivity(normalizedCode);

    console.log(`[CONTROLLER] ${playerNickname} joined room: ${normalizedCode}`);

    // Notify screen
    if (room.screen) {
      io.to(room.screen).emit('player:connected', {
        deviceId: playerData.deviceId,
        nickname: playerData.nickname,
        color: playerData.color,
        ready: playerData.ready
      });
    }

    callback({
      success: true,
      playerData: {
        deviceId: playerData.deviceId,
        nickname: playerData.nickname,
        color: playerData.color,
        ready: playerData.ready
      },
      sessionToken: session.token,
      gameState: room.gameState,
      players: Array.from(room.controllers.values()).map(c => ({
        deviceId: c.deviceId,
        nickname: c.nickname,
        color: c.color,
        ready: c.ready,
        connected: c.connected
      }))
    });
  });

  // ----------------------------------------
  // MESSAGE: Controller -> Screen
  // ----------------------------------------
  socket.on('controller:message', (data) => {
    if (!currentSession || currentSession.type !== 'controller') return;

    const room = rooms.get(currentSession.roomCode);
    if (!room || !room.screen) return;

    const playerData = room.controllers.get(currentSession.data.deviceId);
    if (!playerData) return;

    updateRoomActivity(currentSession.roomCode);

    io.to(room.screen).emit('controller:message', {
      from: playerData.deviceId,
      playerData: {
        deviceId: playerData.deviceId,
        nickname: playerData.nickname,
        color: playerData.color
      },
      data
    });
  });

  // ----------------------------------------
  // MESSAGE: Screen -> Controller(s)
  // ----------------------------------------
  socket.on('screen:message', ({ to, data }) => {
    if (!currentSession || currentSession.type !== 'screen') return;

    const room = rooms.get(currentSession.roomCode);
    if (!room) return;

    updateRoomActivity(currentSession.roomCode);

    if (to === 'all') {
      socket.to(currentSession.roomCode).emit('screen:message', data);
    } else {
      // Find controller by deviceId
      const controller = room.controllers.get(to);
      if (controller && controller.socketId) {
        io.to(controller.socketId).emit('screen:message', data);
      }
    }
  });

  // ----------------------------------------
  // STATE: Game state change
  // ----------------------------------------
  socket.on('screen:state', (newState) => {
    if (!currentSession || currentSession.type !== 'screen') return;

    const room = rooms.get(currentSession.roomCode);
    if (!room) return;

    room.gameState = newState;
    updateRoomActivity(currentSession.roomCode);

    console.log(`[STATE] Room ${currentSession.roomCode}: ${newState}`);

    socket.to(currentSession.roomCode).emit('screen:state', newState);
  });

  // ----------------------------------------
  // READY: Player ready status
  // ----------------------------------------
  socket.on('controller:ready', (ready) => {
    if (!currentSession || currentSession.type !== 'controller') return;

    const room = rooms.get(currentSession.roomCode);
    if (!room) return;

    const playerData = room.controllers.get(currentSession.data.deviceId);
    if (!playerData) return;

    playerData.ready = ready;
    updateRoomActivity(currentSession.roomCode);

    console.log(`[READY] ${playerData.nickname}: ${ready}`);

    if (room.screen) {
      io.to(room.screen).emit('player:ready', {
        deviceId: playerData.deviceId,
        ready
      });
    }
  });

  // ----------------------------------------
  // KICK: Remove player from room
  // ----------------------------------------
  socket.on('screen:kick', (deviceId) => {
    if (!currentSession || currentSession.type !== 'screen') return;

    const room = rooms.get(currentSession.roomCode);
    if (!room) return;

    const playerData = room.controllers.get(deviceId);
    if (!playerData) return;

    console.log(`[KICK] ${playerData.nickname} kicked from room`);

    // Notify the kicked player
    if (playerData.socketId) {
      io.to(playerData.socketId).emit('kicked', { reason: 'Kicked by host' });
    }

    // Remove player
    room.controllers.delete(deviceId);

    // Clean up their session
    for (const [token, session] of sessions.entries()) {
      if (session.data.deviceId === deviceId) {
        cleanupSession(token);
        break;
      }
    }
  });

  // ----------------------------------------
  // DISCONNECT
  // ----------------------------------------
  socket.on('disconnect', (reason) => {
    console.log(`[SOCKET] Disconnected: ${socket.id} (${reason})`);

    if (!currentSession) return;

    const room = rooms.get(currentSession.roomCode);
    if (!room) return;

    if (currentSession.type === 'screen') {
      console.log(`[SCREEN] Screen disconnected from room: ${currentSession.roomCode}`);

      room.screen = null;
      room.screenDisconnectedAt = Date.now();
      currentSession.connected = false;
      currentSession.disconnectedAt = Date.now();

      // If in game, pause it
      if (room.gameState === 'PLAYING') {
        room.pausedDueToDisconnect = true;
        socket.to(currentSession.roomCode).emit('game:paused', {
          reason: 'Screen disconnected',
          willResumeIn: CONFIG.SCREEN_GRACE_PERIOD / 1000
        });
      }

      // Notify controllers
      socket.to(currentSession.roomCode).emit('screen:disconnected', {
        temporary: true,
        reconnectWindow: CONFIG.SCREEN_GRACE_PERIOD / 1000
      });

      // Schedule room cleanup if screen doesn't reconnect
      setTimeout(() => {
        const currentRoom = rooms.get(currentSession.roomCode);
        if (currentRoom && !currentRoom.screen) {
          console.log(`[ROOM] Screen didn't reconnect, closing room: ${currentSession.roomCode}`);

          // Notify all remaining controllers
          io.to(currentSession.roomCode).emit('room:closed', {
            reason: 'Screen did not reconnect'
          });

          // Clean up all controller sessions in this room
          for (const [token, session] of sessions.entries()) {
            if (session.roomCode === currentSession.roomCode) {
              cleanupSession(token);
            }
          }

          rooms.delete(currentSession.roomCode);
        }
      }, CONFIG.SCREEN_GRACE_PERIOD);

    } else if (currentSession.type === 'controller') {
      const playerData = room.controllers.get(currentSession.data.deviceId);
      if (!playerData) return;

      console.log(`[CONTROLLER] ${playerData.nickname} disconnected from room: ${currentSession.roomCode}`);

      playerData.connected = false;
      playerData.disconnectedAt = Date.now();
      playerData.socketId = null;

      currentSession.connected = false;
      currentSession.disconnectedAt = Date.now();

      // Notify screen of temporary disconnect
      if (room.screen) {
        io.to(room.screen).emit('player:disconnected', {
          deviceId: playerData.deviceId,
          temporary: true,
          reconnectWindow: CONFIG.RECONNECT_GRACE_PERIOD / 1000
        });
      }

      // Schedule player removal if they don't reconnect
      setTimeout(() => {
        const currentRoom = rooms.get(currentSession.roomCode);
        if (!currentRoom) return;

        const player = currentRoom.controllers.get(currentSession.data.deviceId);
        if (player && !player.connected) {
          console.log(`[CONTROLLER] ${player.nickname} didn't reconnect, removing from room`);

          currentRoom.controllers.delete(currentSession.data.deviceId);
          cleanupSession(currentSession.token);

          if (currentRoom.screen) {
            io.to(currentRoom.screen).emit('player:removed', {
              deviceId: player.deviceId,
              nickname: player.nickname
            });
          }
        }
      }, CONFIG.RECONNECT_GRACE_PERIOD);
    }

    socketToSession.delete(socket.id);
  });

  // ----------------------------------------
  // PING: Keep-alive from client
  // ----------------------------------------
  socket.on('ping', (callback) => {
    if (currentSession) {
      updateRoomActivity(currentSession.roomCode);
    }
    if (typeof callback === 'function') {
      callback({ time: Date.now() });
    }
  });
});

// ============================================
// CLEANUP: Remove stale rooms and sessions
// ============================================
setInterval(() => {
  const now = Date.now();

  // Clean up inactive rooms
  for (const [code, room] of rooms.entries()) {
    const inactive = now - room.lastActivity > CONFIG.ROOM_LIFETIME;
    const empty = !room.screen && room.controllers.size === 0;

    if (inactive || empty) {
      console.log(`[CLEANUP] Removing room ${code} (inactive: ${inactive}, empty: ${empty})`);

      // Notify any remaining clients
      io.to(code).emit('room:closed', { reason: 'Room expired' });

      // Clean up sessions for this room
      for (const [token, session] of sessions.entries()) {
        if (session.roomCode === code) {
          cleanupSession(token);
        }
      }

      rooms.delete(code);
    }
  }

  // Clean up orphaned sessions
  for (const [token, session] of sessions.entries()) {
    if (!rooms.has(session.roomCode)) {
      cleanupSession(token);
    }
  }

  // Log stats
  console.log(`[STATS] Rooms: ${rooms.size}, Sessions: ${sessions.size}`);
}, CONFIG.CLEANUP_INTERVAL);

// ============================================
// START SERVER
// ============================================
const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`
╔════════════════════════════════════════════════╗
║     Local AirConsole Server v2.0 Started!      ║
╠════════════════════════════════════════════════╣
║  Features:                                     ║
║  ✓ Session-based reconnection                  ║
║  ✓ Graceful disconnect handling                ║
║  ✓ Automatic room cleanup                      ║
║  ✓ Player kick support                         ║
╚════════════════════════════════════════════════╝

🎮 Server running on:
   - Local:   http://localhost:${PORT}
   - Network: http://0.0.0.0:${PORT}

📺 Screen:     http://localhost:${PORT}/screen
🎮 Controller: http://localhost:${PORT}/controller

Press Ctrl+C to stop
  `);
});
