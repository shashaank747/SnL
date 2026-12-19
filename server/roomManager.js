const crypto = require('crypto');
const { SNAKES, LADDERS, AVATARS, COLORS, MAX_PLAYERS, MIN_PLAYERS } = require('./gameData');

const rooms = new Map();
const gameHistory = [];

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function sanitizeName(name) {
  return String(name || '').trim().slice(0, 18) || 'Player';
}

function pickAvailableAvatar(room, requested) {
  const used = new Set(room.players.map((p) => p.avatar));
  if (requested && AVATARS.includes(requested) && !used.has(requested)) {
    return requested;
  }
  return AVATARS.find((a) => !used.has(a)) || AVATARS[0];
}

function pickAvailableColor(room, requested) {
  const used = new Set(room.players.map((p) => p.color));
  if (requested && COLORS.some((c) => c.hex === requested) && !used.has(requested)) {
    return requested;
  }
  return (COLORS.find((c) => !used.has(c.hex)) || COLORS[0]).hex;
}

function createRoom(socketId, playerInfo) {
  const code = generateRoomCode();
  const room = {
    code,
    hostId: socketId,
    status: 'waiting', // 'waiting' | 'playing' | 'finished'
    players: [],
    turnIndex: 0,
    lastDice: null,
    winnerId: null,
    standings: [],
    logs: [],
    createdAt: Date.now(),
    isRolling: false,
  };

  const player = {
    id: socketId,
    name: sanitizeName(playerInfo.name),
    avatar: pickAvailableAvatar(room, playerInfo.avatar),
    color: pickAvailableColor(room, playerInfo.color),
    position: 1,
    isHost: true,
    connected: true,
    rolls: 0,
    snakesHit: 0,
    laddersClimbed: 0,
  };

  room.players.push(player);
  rooms.set(code, room);
  addLog(room, `${player.avatar} ${player.name} created the room.`);
  return { room, player };
}

function joinRoom(code, socketId, playerInfo) {
  const normalized = String(code || '').trim().toUpperCase();
  const room = rooms.get(normalized);
  if (!room) {
    return { error: 'Room not found. Please check the Room ID.' };
  }
  if (room.status === 'playing') {
    return { error: 'Game has already started in this room.' };
  }
  if (room.status === 'finished') {
    return { error: 'This game has already finished.' };
  }
  if (room.players.length >= MAX_PLAYERS) {
    return { error: 'Room is full (maximum 4 players).' };
  }
  if (room.players.some((p) => p.id === socketId)) {
    return { error: 'You are already in this room.' };
  }

  const desiredName = sanitizeName(playerInfo.name);
  const nameExists = room.players.some((p) => p.name.toLowerCase() === desiredName.toLowerCase());
  if (nameExists) {
    return { error: 'A player with that name is already in the room.' };
  }

  const player = {
    id: socketId,
    name: desiredName,
    avatar: pickAvailableAvatar(room, playerInfo.avatar),
    color: pickAvailableColor(room, playerInfo.color),
    position: 1,
    isHost: false,
    connected: true,
    rolls: 0,
    snakesHit: 0,
    laddersClimbed: 0,
  };

  room.players.push(player);
  addLog(room, `${player.avatar} ${player.name} joined the room.`);
  return { room, player };
}

function startGame(code, socketId) {
  const room = rooms.get(code);
  if (!room) return { error: 'Room not found.' };
  if (room.hostId !== socketId) return { error: 'Only the host can start the game.' };
  if (room.players.length < MIN_PLAYERS) {
    return { error: `Need at least ${MIN_PLAYERS} players to start.` };
  }
  if (room.status === 'playing') return { error: 'Game is already in progress.' };

  room.status = 'playing';
  room.turnIndex = 0;
  room.lastDice = null;
  room.winnerId = null;
  room.standings = [];
  room.isRolling = false;
  room.players.forEach((p) => {
    p.position = 1;
    p.rolls = 0;
    p.snakesHit = 0;
    p.laddersClimbed = 0;
  });

  const first = room.players[0];
  addLog(room, `Game started! ${first.avatar} ${first.name}'s turn.`);
  return { room };
}

function rollDice(code, socketId) {
  const room = rooms.get(code);
  if (!room) return { error: 'Room not found.' };
  if (room.status !== 'playing') return { error: 'Game is not currently active.' };
  if (room.isRolling) return { error: 'Dice roll already in progress.' };

  const current = room.players[room.turnIndex];
  if (!current || current.id !== socketId) {
    return { error: "It's not your turn!" };
  }

  // Server-side cryptographically random dice value (1-6)
  const diceValue = crypto.randomInt(1, 7);
  const startPos = current.position;
  current.rolls += 1;
  room.lastDice = diceValue;

  let path = [];
  let endPos = startPos;
  let event = null; // { type: 'snake' | 'ladder' | 'overshoot' | 'extra_roll' | 'win', from, to, message }
  let extraTurn = false;
  let won = false;

  if (startPos + diceValue > 100) {
    // Must land exactly on 100
    event = {
      type: 'overshoot',
      from: startPos,
      to: startPos,
      message: `${current.name} needs ${100 - startPos} to win, stayed on ${startPos}.`,
    };
    addLog(room, event.message);
  } else {
    for (let sq = startPos + 1; sq <= startPos + diceValue; sq++) {
      path.push(sq);
    }
    endPos = startPos + diceValue;
    current.position = endPos;

    if (SNAKES[endPos]) {
      const tail = SNAKES[endPos];
      current.snakesHit += 1;
      current.position = tail;
      event = {
        type: 'snake',
        from: endPos,
        to: tail,
        message: `Oh no! ${current.name} got bitten by a snake (${endPos} → ${tail})!`,
      };
      addLog(room, `🐍 ${event.message}`);
      endPos = tail;
    } else if (LADDERS[endPos]) {
      const top = LADDERS[endPos];
      current.laddersClimbed += 1;
      current.position = top;
      event = {
        type: 'ladder',
        from: endPos,
        to: top,
        message: `Great! ${current.name} climbed a ladder (${endPos} → ${top})!`,
      };
      addLog(room, `🪜 ${event.message}`);
      endPos = top;
    } else {
      addLog(room, `${current.avatar} ${current.name} rolled ${diceValue} and moved to ${endPos}.`);
    }

    if (endPos === 100) {
      won = true;
      room.status = 'finished';
      room.winnerId = current.id;
      room.standings = [...room.players]
        .sort((a, b) => b.position - a.position)
        .map((p, idx) => ({
          rank: idx + 1,
          id: p.id,
          name: p.name,
          avatar: p.avatar,
          color: p.color,
          position: p.position,
          rolls: p.rolls,
          snakesHit: p.snakesHit,
          laddersClimbed: p.laddersClimbed,
        }));
      event = {
        type: 'win',
        from: startPos,
        to: 100,
        message: `🏆 ${current.name} reached square 100 and won the game!`,
      };
      addLog(room, event.message);
      gameHistory.unshift({
        roomCode: room.code,
        winner: current.name,
        winnerAvatar: current.avatar,
        players: room.standings.length,
        finishedAt: new Date().toISOString(),
      });
      if (gameHistory.length > 25) gameHistory.pop();
    }
  }

  if (!won) {
    if (diceValue === 6) {
      extraTurn = true;
      addLog(room, `🎲 ${current.name} rolled a 6 and gets an extra turn!`);
    } else {
      advanceTurn(room);
    }
  }

  return {
    room,
    result: {
      playerId: current.id,
      playerName: current.name,
      playerAvatar: current.avatar,
      diceValue,
      startPos,
      path,
      endPos,
      event,
      extraTurn,
      won,
      nextPlayerId: room.status === 'playing' ? room.players[room.turnIndex]?.id : null,
    },
  };
}

function advanceTurn(room) {
  if (room.players.length === 0) return;
  for (let i = 1; i <= room.players.length; i++) {
    const idx = (room.turnIndex + i) % room.players.length;
    if (room.players[idx].connected) {
      room.turnIndex = idx;
      return;
    }
  }
}

function restartGame(code, socketId) {
  const room = rooms.get(code);
  if (!room) return { error: 'Room not found.' };
  if (room.hostId !== socketId) return { error: 'Only the host can restart the game.' };
  room.status = 'playing';
  room.turnIndex = 0;
  room.lastDice = null;
  room.winnerId = null;
  room.standings = [];
  room.players.forEach((p) => {
    p.position = 1;
    p.rolls = 0;
    p.snakesHit = 0;
    p.laddersClimbed = 0;
  });
  addLog(room, `🔄 Rematch started! ${room.players[0].avatar} ${room.players[0].name}'s turn.`);
  return { room };
}

function handleDisconnect(socketId) {
  const affected = [];
  for (const [code, room] of rooms.entries()) {
    const idx = room.players.findIndex((p) => p.id === socketId);
    if (idx === -1) continue;

    const player = room.players[idx];
    if (room.status === 'waiting') {
      room.players.splice(idx, 1);
      addLog(room, `${player.avatar} ${player.name} left the lobby.`);
    } else {
      player.connected = false;
      addLog(room, `${player.avatar} ${player.name} disconnected.`);
      if (room.status === 'playing' && room.turnIndex === idx) {
        advanceTurn(room);
      }
    }

    const connectedPlayers = room.players.filter((p) => p.connected);
    if (connectedPlayers.length === 0) {
      rooms.delete(code);
      continue;
    }

    if (room.hostId === socketId) {
      const nextHost = connectedPlayers[0];
      room.hostId = nextHost.id;
      room.players.forEach((p) => {
        p.isHost = p.id === nextHost.id;
      });
      addLog(room, `${nextHost.avatar} ${nextHost.name} is now the host.`);
    }

    affected.push(room);
  }
  return affected;
}

function addLog(room, message) {
  room.logs.unshift({
    id: crypto.randomBytes(4).toString('hex'),
    message,
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  });
  if (room.logs.length > 40) room.logs.pop();
}

function serializeRoom(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    status: room.status,
    players: room.players,
    turnIndex: room.turnIndex,
    currentPlayerId: room.players[room.turnIndex]?.id || null,
    lastDice: room.lastDice,
    winnerId: room.winnerId,
    standings: room.standings,
    logs: room.logs,
    maxPlayers: MAX_PLAYERS,
    minPlayers: MIN_PLAYERS,
  };
}

function getRoomInfo(code) {
  const room = rooms.get(String(code || '').trim().toUpperCase());
  if (!room) return null;
  return serializeRoom(room);
}

function getHistory() {
  return gameHistory;
}

module.exports = {
  createRoom,
  joinRoom,
  startGame,
  rollDice,
  restartGame,
  handleDisconnect,
  serializeRoom,
  getRoomInfo,
  getHistory,
};
