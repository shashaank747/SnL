import {
  renderBoardGrid,
  renderSnakesAndLadders,
  renderTokens,
  setTokenPositionImmediate,
} from './board.js';

let socket = {
  id: null,
  on() {},
  emit(_event, _payload, cb) {
    if (typeof cb === 'function') {
      cb({ ok: false, error: 'Online multiplayer server is not configured yet. Set SOCKET_SERVER_URL in Vercel or use Play Now (Local)!' });
    }
  },
};

function bindSocketListeners() {
  socket.on('connect', () => {
    state.myId = socket.id;
  });

  socket.on('online_count', (count) => {
    document.getElementById('onlineCount').textContent = String(count);
  });

  socket.on('room_updated', (room) => {
    state.room = room;
    if (room.status === 'waiting') {
      renderLobby(room);
    } else if (room.status === 'playing' || room.status === 'finished') {
      if (!state.isAnimating) renderGameState(room);
    }
  });

  socket.on('game_started', (room) => {
    state.mode = 'online';
    state.room = room;
    document.getElementById('winnerModal').classList.remove('open');
    diceResultLabel.textContent = 'Roll to start!';
    showView('game');
    renderGameState(room);
  });

  socket.on('dice_rolled', ({ result, room }) => {
    animateDiceAndMove(result, room);
  });
}

const DEFAULT_AVATARS = ['🦁', '🐼', '🦊', '🐸', '🐯', '🦄', '🐙', '🦉'];
const DEFAULT_COLORS = [
  { id: 'coral', name: 'Coral Red', hex: '#ff5d5d' },
  { id: 'teal', name: 'Teal Wave', hex: '#00b4a6' },
  { id: 'amber', name: 'Sunny Amber', hex: '#f59e0b' },
  { id: 'indigo', name: 'Royal Indigo', hex: '#6366f1' },
  { id: 'emerald', name: 'Mint Emerald', hex: '#10b981' },
  { id: 'pink', name: 'Berry Pink', hex: '#ec4899' },
];

const DICE_ROTATIONS = {
  1: 'rotateX(0deg) rotateY(0deg)',
  2: 'rotateX(0deg) rotateY(-90deg)',
  3: 'rotateX(0deg) rotateY(180deg)',
  4: 'rotateX(0deg) rotateY(90deg)',
  5: 'rotateX(-90deg) rotateY(0deg)',
  6: 'rotateX(90deg) rotateY(0deg)',
};

const state = {
  mode: 'online', // 'online' | 'local'
  setupMode: 'create', // 'create' | 'join'
  profile: {
    name: localStorage.getItem('snl_name') || 'Player 1',
    avatar: localStorage.getItem('snl_avatar') || '🦁',
    color: localStorage.getItem('snl_color') || '#ff5d5d',
  },
  config: { snakes: {}, ladders: {}, avatars: DEFAULT_AVATARS, colors: DEFAULT_COLORS },
  room: null,
  myId: null,
  isAnimating: false,
  localCount: 2,
  localPlayers: [],
  toastTimer: null,
};

// DOM references
const views = {
  home: document.getElementById('homeView'),
  setup: document.getElementById('setupView'),
  localSetup: document.getElementById('localSetupView'),
  lobby: document.getElementById('lobbyView'),
  game: document.getElementById('gameView'),
};

const boardGrid = document.getElementById('boardGrid');
const boardOverlay = document.getElementById('boardOverlay');
const tokensLayer = document.getElementById('tokensLayer');
const diceCube = document.getElementById('diceCube');
const diceResultLabel = document.getElementById('diceResultLabel');
const rollDiceBtn = document.getElementById('rollDiceBtn');
const turnAvatar = document.getElementById('turnAvatar');
const turnText = document.getElementById('turnText');
const gameRoomTag = document.getElementById('gameRoomTag');
const gamePlayersList = document.getElementById('gamePlayersList');
const activityLog = document.getElementById('activityLog');

function showView(name) {
  Object.entries(views).forEach(([key, el]) => {
    el.classList.toggle('active', key === name);
  });
}

function showToast(message, type = '') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, 3000);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function updateProfileUI() {
  localStorage.setItem('snl_name', state.profile.name);
  localStorage.setItem('snl_avatar', state.profile.avatar);
  localStorage.setItem('snl_color', state.profile.color);

  document.getElementById('chipAvatar').textContent = state.profile.avatar;
  document.getElementById('chipName').textContent = state.profile.name || 'Player';
  document.getElementById('homeNameInput').value = state.profile.name;
  document.getElementById('setupNameInput').value = state.profile.name;

  renderPicker('homeAvatarPicker', 'homeColorPicker');
  renderPicker('setupAvatarPicker', 'setupColorPicker');
}

function renderPicker(avatarContainerId, colorContainerId) {
  const aEl = document.getElementById(avatarContainerId);
  const cEl = document.getElementById(colorContainerId);
  aEl.innerHTML = '';
  cEl.innerHTML = '';

  state.config.avatars.forEach((av) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `avatar-opt ${state.profile.avatar === av ? 'selected' : ''}`;
    btn.textContent = av;
    btn.addEventListener('click', () => {
      state.profile.avatar = av;
      updateProfileUI();
    });
    aEl.appendChild(btn);
  });

  state.config.colors.forEach((col) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `color-opt ${state.profile.color === col.hex ? 'selected' : ''}`;
    btn.style.background = col.hex;
    btn.title = col.name;
    btn.addEventListener('click', () => {
      state.profile.color = col.hex;
      updateProfileUI();
    });
    cEl.appendChild(btn);
  });
}

function showSetup(mode) {
  state.setupMode = mode;
  document.getElementById('setupError').classList.remove('show');
  const codeGroup = document.getElementById('roomCodeGroup');
  if (mode === 'create') {
    document.getElementById('setupTitle').textContent = 'Create Game Room';
    document.getElementById('setupSubtitle').textContent = 'Host a private room and invite 1–3 friends.';
    document.getElementById('setupSubmitBtn').textContent = 'Create Private Room';
    codeGroup.style.display = 'none';
  } else {
    document.getElementById('setupTitle').textContent = 'Join Game Room';
    document.getElementById('setupSubtitle').textContent = 'Enter the 6-character Room ID from your host.';
    document.getElementById('setupSubmitBtn').textContent = 'Join Room';
    codeGroup.style.display = 'block';
    document.getElementById('joinCodeInput').value = '';
  }
  showView('setup');
}

function renderLocalSetup() {
  const container = document.getElementById('localPlayersList');
  container.innerHTML = '';
  state.localPlayers = [];
  for (let i = 0; i < state.localCount; i++) {
    const p = {
      id: `local-${i + 1}`,
      name: i === 0 ? state.profile.name : `Player ${i + 1}`,
      avatar: i === 0 ? state.profile.avatar : state.config.avatars[(i + 1) % state.config.avatars.length],
      color: i === 0 ? state.profile.color : state.config.colors[(i + 1) % state.config.colors.length].hex,
      position: 1,
      connected: true,
      rolls: 0,
      snakesHit: 0,
      laddersClimbed: 0,
    };
    state.localPlayers.push(p);

    const row = document.createElement('div');
    row.className = 'local-player-row';
    const swatch = document.createElement('div');
    swatch.className = 'local-player-swatch';
    swatch.style.background = p.color;
    swatch.textContent = p.avatar;

    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 18;
    input.value = p.name;
    input.addEventListener('input', (e) => {
      p.name = e.target.value.trim() || `Player ${i + 1}`;
    });

    row.appendChild(swatch);
    row.appendChild(input);
    container.appendChild(row);
  }
}

function renderLobby(room) {
  document.getElementById('lobbyRoomCode').textContent = room.code;
  document.getElementById('lobbySlotsInfo').textContent =
    `Players joined: ${room.players.length}/${room.maxPlayers} · ${room.maxPlayers - room.players.length} slot(s) open`;

  const grid = document.getElementById('lobbyPlayersGrid');
  grid.innerHTML = '';
  for (let i = 0; i < room.maxPlayers; i++) {
    const p = room.players[i];
    const slot = document.createElement('div');
    if (p) {
      slot.className = 'lobby-slot';
      slot.innerHTML = `
        <div class="slot-avatar" style="background:${p.color}">${p.avatar}</div>
        <div class="slot-name">${escapeHtml(p.name)}</div>
        ${p.isHost ? '<span class="host-tag">HOST</span>' : ''}
      `;
    } else {
      slot.className = 'lobby-slot empty';
      slot.innerHTML = `<div class="slot-avatar" style="background:#e5e7eb">?</div><div class="slot-name">Open Slot</div>`;
    }
    grid.appendChild(slot);
  }

  const startBtn = document.getElementById('startOnlineGameBtn');
  const isHost = room.hostId === state.myId;
  if (!isHost) {
    startBtn.disabled = true;
    startBtn.textContent = 'Waiting for host to start...';
  } else if (room.players.length < room.minPlayers) {
    startBtn.disabled = true;
    startBtn.textContent = `Start Game (Need ${room.minPlayers - room.players.length} more)`;
  } else {
    startBtn.disabled = false;
    startBtn.textContent = '🚀 Start Game';
  }
}

function renderGameState(room) {
  state.room = room;
  gameRoomTag.textContent = state.mode === 'local' ? 'LOCAL' : `ROOM ${room.code}`;

  const current = room.players[room.turnIndex];
  if (current) {
    turnAvatar.textContent = current.avatar;
    if (room.status === 'finished') {
      const winner = room.players.find((p) => p.id === room.winnerId);
      turnText.textContent = winner ? `${winner.name} Won!` : 'Game Over';
    } else if (state.mode === 'local') {
      turnText.textContent = `${current.name}'s Turn`;
    } else if (current.id === state.myId) {
      turnText.textContent = 'Your Turn! Roll the dice';
    } else {
      turnText.textContent = `${current.name}'s Turn`;
    }
  }

  const canRoll =
    room.status === 'playing' &&
    !state.isAnimating &&
    (state.mode === 'local' || room.currentPlayerId === state.myId);
  rollDiceBtn.disabled = !canRoll;

  // Player list
  gamePlayersList.innerHTML = '';
  room.players.forEach((p) => {
    const item = document.createElement('div');
    item.className = `gp-item ${p.id === room.currentPlayerId ? 'active' : ''} ${p.connected === false ? 'disconnected' : ''}`;
    item.innerHTML = `
      <div class="gp-avatar" style="background:${p.color}">${p.avatar}</div>
      <div class="gp-info">
        <div class="gp-name">${escapeHtml(p.name)}${p.id === state.myId && state.mode === 'online' ? ' (You)' : ''}</div>
        <div class="gp-meta">Rolls: ${p.rolls} · 🪜 ${p.laddersClimbed} · 🐍 ${p.snakesHit}</div>
      </div>
      <div class="gp-pos">${p.position}</div>
    `;
    gamePlayersList.appendChild(item);
  });

  // Activity log
  activityLog.innerHTML = '';
  (room.logs || []).slice(0, 20).forEach((entry) => {
    const li = document.createElement('li');
    li.textContent = entry.message;
    activityLog.appendChild(li);
  });

  renderTokens(tokensLayer, room.players, room.currentPlayerId);
}

async function rollDiceAcrossScreen(diceValue) {
  const flyLayer = document.getElementById('diceFlyLayer');
  const trayRect = diceCube.getBoundingClientRect();
  const startX = trayRect.left + trayRect.width / 2 - 42;
  const startY = trayRect.top + trayRect.height / 2 - 42;

  const boardRect = document.querySelector('.board-wrapper')?.getBoundingClientRect();
  const targetX = boardRect
    ? boardRect.left + boardRect.width * 0.5 - 42
    : window.innerWidth * 0.4 - 42;
  const targetY = boardRect
    ? boardRect.top + boardRect.height * 0.5 - 42
    : window.innerHeight * 0.5 - 42;

  // Randomize sweep path so every roll feels fresh
  const sweepDir = Math.random() > 0.5 ? 1 : -1;
  const p1X = targetX - sweepDir * 140;
  const p1Y = Math.max(40, targetY - 110);
  const p2X = targetX + sweepDir * 95;
  const p2Y = Math.min(window.innerHeight - 130, targetY + 75);

  const mover = document.createElement('div');
  mover.className = 'dice-fly-mover';
  const cloneCube = diceCube.cloneNode(true);
  cloneCube.removeAttribute('id');
  cloneCube.classList.remove('rolling');
  mover.appendChild(cloneCube);

  const shadow = document.createElement('div');
  shadow.className = 'dice-fly-shadow';

  flyLayer.appendChild(shadow);
  flyLayer.appendChild(mover);
  diceCube.style.visibility = 'hidden';

  const moveAnim = mover.animate(
    [
      { transform: `translate(${startX}px, ${startY}px) scale(0.84)`, offset: 0 },
      { transform: `translate(${p1X}px, ${p1Y}px) scale(1.22)`, offset: 0.28 },
      { transform: `translate(${p2X}px, ${p2Y}px) scale(1.12)`, offset: 0.56 },
      { transform: `translate(${targetX}px, ${targetY - 18}px) scale(1.28)`, offset: 0.72 },
      { transform: `translate(${targetX}px, ${targetY}px) scale(1.24)`, offset: 0.85 },
      { transform: `translate(${targetX}px, ${targetY}px) scale(1.24)`, offset: 1 },
    ],
    { duration: 920, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
  );

  shadow.animate(
    [
      { transform: `translate(${startX + 4}px, ${startY + 76}px) scale(0.7)`, opacity: 0.2, offset: 0 },
      { transform: `translate(${p1X + 4}px, ${p1Y + 125}px) scale(1.15)`, opacity: 0.45, offset: 0.28 },
      { transform: `translate(${p2X + 4}px, ${p2Y + 86}px) scale(1.05)`, opacity: 0.5, offset: 0.56 },
      { transform: `translate(${targetX + 4}px, ${targetY + 86}px) scale(1.25)`, opacity: 0.55, offset: 0.85 },
      { transform: `translate(${targetX + 4}px, ${targetY + 86}px) scale(1.25)`, opacity: 0.55, offset: 1 },
    ],
    { duration: 920, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
  );

  const finalRot = DICE_ROTATIONS[diceValue] || DICE_ROTATIONS[1];
  const spinAnim = cloneCube.animate(
    [
      { transform: 'rotateX(0deg) rotateY(0deg) rotateZ(0deg)', offset: 0 },
      { transform: 'rotateX(420deg) rotateY(300deg) rotateZ(120deg)', offset: 0.35 },
      { transform: 'rotateX(760deg) rotateY(640deg) rotateZ(240deg)', offset: 0.68 },
      { transform: `${finalRot}`, offset: 1 },
    ],
    { duration: 920, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
  );

  await Promise.all([moveAnim.finished, spinAnim.finished]);
  await sleep(320);

  // Glide back to the tray
  const returnAnim = mover.animate(
    [
      { transform: `translate(${targetX}px, ${targetY}px) scale(1.24)` },
      { transform: `translate(${startX}px, ${startY}px) scale(0.84)` },
    ],
    { duration: 300, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' }
  );
  shadow.animate([{ opacity: 0.55 }, { opacity: 0 }], { duration: 250, fill: 'forwards' });
  await returnAnim.finished;

  diceCube.style.transform = finalRot;
  diceCube.style.visibility = 'visible';
  flyLayer.innerHTML = '';
}

async function animateDiceAndMove(result, finalRoom) {
  state.isAnimating = true;
  rollDiceBtn.disabled = true;

  // Roll the 3D dice out across the screen & board
  diceResultLabel.textContent = `${result.playerName} is rolling...`;
  await rollDiceAcrossScreen(result.diceValue);
  diceResultLabel.textContent = `${result.playerAvatar} ${result.playerName} rolled a ${result.diceValue}!`;

  // Square-by-square movement
  for (const sq of result.path) {
    setTokenPositionImmediate(tokensLayer, result.playerId, sq);
    await sleep(220);
  }

  // Snake or Ladder jump
  if (result.event?.type === 'snake') {
    showToast(`🐍 ${result.event.message}`, 'snake');
    await sleep(300);
    setTokenPositionImmediate(tokensLayer, result.playerId, result.event.to);
    await sleep(450);
  } else if (result.event?.type === 'ladder') {
    showToast(`🪜 ${result.event.message}`, 'ladder');
    await sleep(300);
    setTokenPositionImmediate(tokensLayer, result.playerId, result.event.to);
    await sleep(450);
  } else if (result.event?.type === 'overshoot') {
    showToast(result.event.message);
  } else if (result.extraTurn && !result.won) {
    showToast(`🎲 ${result.playerName} rolled a 6! Extra turn!`);
  }

  state.isAnimating = false;
  renderGameState(finalRoom);

  if (result.won) {
    openWinnerModal(finalRoom);
  }
}

function openWinnerModal(room) {
  const winner = room.players.find((p) => p.id === room.winnerId) || room.players[0];
  document.getElementById('winnerAvatar').textContent = winner.avatar;
  document.getElementById('winnerName').textContent = `${winner.name} Wins!`;

  const list = document.getElementById('standingsList');
  list.innerHTML = '';
  (room.standings || []).forEach((s) => {
    const row = document.createElement('div');
    row.className = 'standing-row';
    const medal = s.rank === 1 ? '🥇' : s.rank === 2 ? '🥈' : s.rank === 3 ? '🥉' : `#${s.rank}`;
    row.innerHTML = `
      <span class="standing-rank">${medal}</span>
      <span>${s.avatar}</span>
      <span style="flex:1">${escapeHtml(s.name)}</span>
      <span>Sq ${s.position}</span>
    `;
    list.appendChild(row);
  });

  // Confetti pieces
  const confetti = document.getElementById('confettiContainer');
  confetti.innerHTML = '';
  const colors = ['#ff5d5d', '#f59e0b', '#10b981', '#6366f1', '#ec4899'];
  for (let i = 0; i < 36; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = colors[i % colors.length];
    piece.style.animationDelay = `${Math.random() * 2}s`;
    piece.style.animationDuration = `${2 + Math.random() * 1.5}s`;
    confetti.appendChild(piece);
  }

  const playAgainBtn = document.getElementById('playAgainBtn');
  if (state.mode === 'online' && room.hostId !== state.myId) {
    playAgainBtn.disabled = true;
    playAgainBtn.textContent = 'Waiting for host...';
  } else {
    playAgainBtn.disabled = false;
    playAgainBtn.textContent = '🔄 Play Again';
  }

  document.getElementById('winnerModal').classList.add('open');
}

function handleLocalRoll() {
  const room = state.room;
  if (!room || room.status !== 'playing' || state.isAnimating) return;

  const current = room.players[room.turnIndex];
  const diceValue = Math.floor(Math.random() * 6) + 1;
  const startPos = current.position;
  current.rolls += 1;

  const path = [];
  let endPos = startPos;
  let event = null;
  let extraTurn = false;
  let won = false;

  if (startPos + diceValue > 100) {
    event = {
      type: 'overshoot',
      from: startPos,
      to: startPos,
      message: `${current.name} needs ${100 - startPos} to win, stayed on ${startPos}.`,
    };
    room.logs.unshift({ message: event.message });
  } else {
    for (let sq = startPos + 1; sq <= startPos + diceValue; sq++) path.push(sq);
    endPos = startPos + diceValue;
    current.position = endPos;

    if (state.config.snakes[endPos]) {
      const tail = state.config.snakes[endPos];
      current.snakesHit += 1;
      current.position = tail;
      event = {
        type: 'snake',
        from: endPos,
        to: tail,
        message: `Oh no! ${current.name} got bitten by a snake (${endPos} → ${tail})!`,
      };
      room.logs.unshift({ message: `🐍 ${event.message}` });
      endPos = tail;
    } else if (state.config.ladders[endPos]) {
      const top = state.config.ladders[endPos];
      current.laddersClimbed += 1;
      current.position = top;
      event = {
        type: 'ladder',
        from: endPos,
        to: top,
        message: `Great! ${current.name} climbed a ladder (${endPos} → ${top})!`,
      };
      room.logs.unshift({ message: `🪜 ${event.message}` });
      endPos = top;
    } else {
      room.logs.unshift({ message: `${current.avatar} ${current.name} rolled ${diceValue} and moved to ${endPos}.` });
    }

    if (endPos === 100) {
      won = true;
      room.status = 'finished';
      room.winnerId = current.id;
      room.standings = [...room.players]
        .sort((a, b) => b.position - a.position)
        .map((p, idx) => ({ rank: idx + 1, ...p }));
      room.logs.unshift({ message: `🏆 ${current.name} reached square 100 and won!` });
    }
  }

  if (!won) {
    if (diceValue === 6) {
      extraTurn = true;
      room.logs.unshift({ message: `🎲 ${current.name} rolled a 6 and gets an extra turn!` });
    } else {
      room.turnIndex = (room.turnIndex + 1) % room.players.length;
    }
  }
  room.currentPlayerId = room.players[room.turnIndex]?.id;

  const result = {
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
  };

  animateDiceAndMove(result, room);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Event Listeners
document.getElementById('brandHomeBtn').addEventListener('click', () => {
  if (state.mode === 'online' && state.room) {
    socket.emit('leave_room', { code: state.room.code });
    state.room = null;
  }
  showView('home');
});

document.querySelectorAll('[data-nav="home"]').forEach((btn) => {
  btn.addEventListener('click', () => showView('home'));
});

document.getElementById('homeNameInput').addEventListener('input', (e) => {
  state.profile.name = e.target.value;
  document.getElementById('chipName').textContent = e.target.value.trim() || 'Player';
  localStorage.setItem('snl_name', state.profile.name);
});

document.getElementById('setupNameInput').addEventListener('input', (e) => {
  state.profile.name = e.target.value;
  document.getElementById('chipName').textContent = e.target.value.trim() || 'Player';
  localStorage.setItem('snl_name', state.profile.name);
});

document.getElementById('playNowBtn').addEventListener('click', () => {
  renderLocalSetup();
  showView('localSetup');
});

document.getElementById('goCreateBtn').addEventListener('click', () => showSetup('create'));
document.getElementById('goJoinBtn').addEventListener('click', () => showSetup('join'));

document.getElementById('howToPlayBtn').addEventListener('click', () => {
  document.getElementById('howToPlayModal').classList.add('open');
});
document.getElementById('rulesBtn').addEventListener('click', () => {
  document.getElementById('rulesModal').classList.add('open');
});
document.querySelectorAll('.close-modal').forEach((btn) => {
  btn.addEventListener('click', () => {
    btn.closest('.modal-backdrop').classList.remove('open');
  });
});

document.querySelectorAll('#localCountSelector .count-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#localCountSelector .count-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.localCount = Number(btn.dataset.count);
    renderLocalSetup();
  });
});

document.getElementById('startLocalGameBtn').addEventListener('click', () => {
  state.mode = 'local';
  const room = {
    code: 'LOCAL',
    hostId: 'local-1',
    status: 'playing',
    players: state.localPlayers.map((p) => ({ ...p, position: 1, rolls: 0, snakesHit: 0, laddersClimbed: 0 })),
    turnIndex: 0,
    currentPlayerId: 'local-1',
    winnerId: null,
    standings: [],
    logs: [{ message: `Game started! ${state.localPlayers[0].avatar} ${state.localPlayers[0].name}'s turn.` }],
  };
  diceResultLabel.textContent = 'Roll to start!';
  showView('game');
  renderGameState(room);
});

document.getElementById('setupSubmitBtn').addEventListener('click', () => {
  const errEl = document.getElementById('setupError');
  errEl.classList.remove('show');
  const payload = {
    name: state.profile.name.trim() || 'Player',
    avatar: state.profile.avatar,
    color: state.profile.color,
  };

  if (state.setupMode === 'create') {
    socket.emit('create_room', payload, (res) => {
      if (!res?.ok) {
        errEl.textContent = res?.error || 'Could not create room.';
        errEl.classList.add('show');
        return;
      }
      state.mode = 'online';
      state.room = res.room;
      renderLobby(res.room);
      showView('lobby');
    });
  } else {
    const code = document.getElementById('joinCodeInput').value.trim().toUpperCase();
    if (!code) {
      errEl.textContent = 'Please enter a Room ID.';
      errEl.classList.add('show');
      return;
    }
    socket.emit('join_room', { ...payload, code }, (res) => {
      if (!res?.ok) {
        errEl.textContent = res?.error || 'Could not join room.';
        errEl.classList.add('show');
        return;
      }
      state.mode = 'online';
      state.room = res.room;
      renderLobby(res.room);
      showView('lobby');
    });
  }
});

document.getElementById('copyCodeBtn').addEventListener('click', () => {
  const code = document.getElementById('lobbyRoomCode').textContent;
  navigator.clipboard?.writeText(code).catch(() => {});
  showToast(`Copied Room ID: ${code}`);
});

document.getElementById('leaveLobbyBtn').addEventListener('click', () => {
  if (state.room) socket.emit('leave_room', { code: state.room.code });
  state.room = null;
  showView('home');
});

document.getElementById('startOnlineGameBtn').addEventListener('click', () => {
  if (!state.room) return;
  socket.emit('start_game', { code: state.room.code }, (res) => {
    if (!res?.ok) {
      const errEl = document.getElementById('lobbyError');
      errEl.textContent = res?.error || 'Cannot start game.';
      errEl.classList.add('show');
    }
  });
});

rollDiceBtn.addEventListener('click', () => {
  if (state.mode === 'local') {
    handleLocalRoll();
    return;
  }
  if (!state.room || state.isAnimating) return;
  rollDiceBtn.disabled = true;
  socket.emit('roll_dice', { code: state.room.code }, (res) => {
    if (!res?.ok) {
      showToast(res?.error || 'Cannot roll right now.');
      renderGameState(state.room);
    }
  });
});

document.getElementById('quitGameBtn').addEventListener('click', () => {
  if (state.mode === 'online' && state.room) {
    socket.emit('leave_room', { code: state.room.code });
    state.room = null;
  }
  document.getElementById('winnerModal').classList.remove('open');
  showView('home');
});

document.getElementById('playAgainBtn').addEventListener('click', () => {
  document.getElementById('winnerModal').classList.remove('open');
  if (state.mode === 'local') {
    state.room.status = 'playing';
    state.room.turnIndex = 0;
    state.room.winnerId = null;
    state.room.standings = [];
    state.room.players.forEach((p) => {
      p.position = 1;
      p.rolls = 0;
      p.snakesHit = 0;
      p.laddersClimbed = 0;
    });
    state.room.currentPlayerId = state.room.players[0].id;
    state.room.logs = [{ message: '🔄 Rematch started!' }];
    diceResultLabel.textContent = 'Roll to start!';
    renderGameState(state.room);
  } else if (state.room) {
    socket.emit('restart_game', { code: state.room.code });
  }
});

document.getElementById('winnerHomeBtn').addEventListener('click', () => {
  document.getElementById('winnerModal').classList.remove('open');
  if (state.mode === 'online' && state.room) {
    socket.emit('leave_room', { code: state.room.code });
    state.room = null;
  }
  showView('home');
});

// Bootstrap
async function init() {
  try {
    const res = await fetch('/api/config');
    if (res.ok) {
      state.config = await res.json();
    }
  } catch {
    // fallback defaults already loaded
  }

  // Connect to same-origin Socket.IO (local/Render) or configured SOCKET_SERVER_URL (Vercel)
  const isLocalHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  const remoteUrl = state.config.socketServerUrl || '';
  if (typeof window.io === 'function' && (isLocalHost || remoteUrl)) {
    socket = remoteUrl ? window.io(remoteUrl, { transports: ['websocket', 'polling'] }) : window.io();
    bindSocketListeners();
  }

  renderBoardGrid(boardGrid);
  renderSnakesAndLadders(boardOverlay, state.config.snakes, state.config.ladders);
  updateProfileUI();
}

init();
