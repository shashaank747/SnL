require('dotenv').config();
const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');
const { SNAKES, LADDERS, AVATARS, COLORS } = require('./gameData');
const roomManager = require('./roomManager');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
});

const PORT = process.env.PORT || 3000;
let onlineCount = 0;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, onlinePlayers: onlineCount });
});

app.get('/api/config', (_req, res) => {
  res.json({ snakes: SNAKES, ladders: LADDERS, avatars: AVATARS, colors: COLORS });
});

app.get('/api/rooms/:code', (req, res) => {
  const info = roomManager.getRoomInfo(req.params.code);
  if (!info) return res.status(404).json({ error: 'Room not found' });
  res.json(info);
});

app.get('/api/history', (_req, res) => {
  res.json({ history: roomManager.getHistory() });
});

io.on('connection', (socket) => {
  onlineCount += 1;
  io.emit('online_count', onlineCount);

  socket.on('create_room', (payload, cb) => {
    const { room, player } = roomManager.createRoom(socket.id, payload || {});
    socket.join(room.code);
    const state = roomManager.serializeRoom(room);
    if (typeof cb === 'function') cb({ ok: true, room: state, player });
    io.to(room.code).emit('room_updated', state);
  });

  socket.on('join_room', (payload, cb) => {
    const res = roomManager.joinRoom(payload?.code, socket.id, payload || {});
    if (res.error) {
      if (typeof cb === 'function') cb({ ok: false, error: res.error });
      return;
    }
    socket.join(res.room.code);
    const state = roomManager.serializeRoom(res.room);
    if (typeof cb === 'function') cb({ ok: true, room: state, player: res.player });
    io.to(res.room.code).emit('room_updated', state);
  });

  socket.on('leave_room', (payload) => {
    if (payload?.code) {
      socket.leave(payload.code);
    }
    const affected = roomManager.handleDisconnect(socket.id);
    affected.forEach((room) => {
      io.to(room.code).emit('room_updated', roomManager.serializeRoom(room));
    });
  });

  socket.on('start_game', (payload, cb) => {
    const res = roomManager.startGame(payload?.code, socket.id);
    if (res.error) {
      if (typeof cb === 'function') cb({ ok: false, error: res.error });
      return;
    }
    const state = roomManager.serializeRoom(res.room);
    if (typeof cb === 'function') cb({ ok: true, room: state });
    io.to(res.room.code).emit('game_started', state);
  });

  socket.on('roll_dice', (payload, cb) => {
    const res = roomManager.rollDice(payload?.code, socket.id);
    if (res.error) {
      if (typeof cb === 'function') cb({ ok: false, error: res.error });
      return;
    }
    const state = roomManager.serializeRoom(res.room);
    if (typeof cb === 'function') cb({ ok: true, result: res.result, room: state });
    io.to(res.room.code).emit('dice_rolled', { result: res.result, room: state });
  });

  socket.on('restart_game', (payload, cb) => {
    const res = roomManager.restartGame(payload?.code, socket.id);
    if (res.error) {
      if (typeof cb === 'function') cb({ ok: false, error: res.error });
      return;
    }
    const state = roomManager.serializeRoom(res.room);
    if (typeof cb === 'function') cb({ ok: true, room: state });
    io.to(res.room.code).emit('game_started', state);
  });

  socket.on('disconnect', () => {
    onlineCount = Math.max(0, onlineCount - 1);
    io.emit('online_count', onlineCount);
    const affected = roomManager.handleDisconnect(socket.id);
    affected.forEach((room) => {
      io.to(room.code).emit('room_updated', roomManager.serializeRoom(room));
    });
  });
});

server.listen(PORT, () => {
  console.log(`Snake & Ladder server running on http://localhost:${PORT}`);
});
