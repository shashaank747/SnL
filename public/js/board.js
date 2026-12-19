// Board rendering (1-100 zigzag), SVG snakes & ladders, and token animation

export function getCellCoords(square) {
  const zero = square - 1;
  const rowFromBottom = Math.floor(zero / 10); // 0..9
  const colInRow = zero % 10; // 0..9
  const col = rowFromBottom % 2 === 0 ? colInRow : 9 - colInRow;
  const rowFromTop = 9 - rowFromBottom; // 0..9
  return {
    row: rowFromTop,
    col,
    cx: (col + 0.5) * 100, // in 0..1000 SVG space
    cy: (rowFromTop + 0.5) * 100,
    leftPct: (col + 0.5) * 10,
    topPct: (rowFromTop + 0.5) * 10,
  };
}

export function renderBoardGrid(gridEl) {
  gridEl.innerHTML = '';
  for (let row = 0; row < 10; row++) {
    const rowFromBottom = 9 - row;
    for (let col = 0; col < 10; col++) {
      const colInRow = rowFromBottom % 2 === 0 ? col : 9 - col;
      const num = rowFromBottom * 10 + colInRow + 1;
      const cell = document.createElement('div');
      const colorClass = `c${(row + col) % 4}`;
      cell.className = `cell ${colorClass}`;
      if (num === 1) cell.classList.add('start-cell');
      if (num === 100) cell.classList.add('finish-cell');
      cell.dataset.square = String(num);

      const label = document.createElement('span');
      label.className = 'cell-num';
      label.textContent = String(num);
      cell.appendChild(label);

      if (num === 1) {
        const tag = document.createElement('span');
        tag.className = 'cell-tag start';
        tag.textContent = 'START';
        cell.appendChild(tag);
      } else if (num === 100) {
        const tag = document.createElement('span');
        tag.className = 'cell-tag finish';
        tag.textContent = 'WIN';
        cell.appendChild(tag);
      }
      gridEl.appendChild(cell);
    }
  }
}

export function renderSnakesAndLadders(svgEl, snakes, ladders) {
  const ns = 'http://www.w3.org/2000/svg';
  svgEl.innerHTML = '';

  const defs = document.createElementNS(ns, 'defs');

  // Soft cast shadow filter for 3D elevation off the board
  const shadowFilter = document.createElementNS(ns, 'filter');
  shadowFilter.setAttribute('id', 'boardDropShadow');
  shadowFilter.setAttribute('x', '-25%');
  shadowFilter.setAttribute('y', '-25%');
  shadowFilter.setAttribute('width', '150%');
  shadowFilter.setAttribute('height', '150%');
  shadowFilter.innerHTML = `
    <feDropShadow dx="6" dy="10" stdDeviation="5" flood-color="#0f172a" flood-opacity="0.38" />
  `;
  defs.appendChild(shadowFilter);

  // Stronger head shadow so the snake head pops higher
  const headShadow = document.createElementNS(ns, 'filter');
  headShadow.setAttribute('id', 'snakeHeadShadow');
  headShadow.setAttribute('x', '-40%');
  headShadow.setAttribute('y', '-40%');
  headShadow.setAttribute('width', '180%');
  headShadow.setAttribute('height', '180%');
  headShadow.innerHTML = `
    <feDropShadow dx="5" dy="9" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.45" />
  `;
  defs.appendChild(headShadow);

  // Wood gradient for 3D ladders
  const woodGrad = document.createElementNS(ns, 'linearGradient');
  woodGrad.setAttribute('id', 'ladderWood');
  woodGrad.setAttribute('x1', '0%');
  woodGrad.setAttribute('y1', '0%');
  woodGrad.setAttribute('x2', '100%');
  woodGrad.setAttribute('y2', '0%');
  woodGrad.innerHTML = `
    <stop offset="0%" stop-color="#78350f" />
    <stop offset="35%" stop-color="#f59e0b" />
    <stop offset="65%" stop-color="#fcd34d" />
    <stop offset="100%" stop-color="#92400e" />
  `;
  defs.appendChild(woodGrad);

  // Rich 3D snake palettes (dark base, midtone, bright belly/highlight, specular)
  const snakePalettes = [
    { name: 'ruby', dark: '#7f1d1d', mid: '#e11d48', bright: '#fb7185', pattern: '#fef08a', eye: '#fef08a' },
    { name: 'emerald', dark: '#064e3b', mid: '#059669', bright: '#34d399', pattern: '#a7f3d0', eye: '#fde047' },
    { name: 'violet', dark: '#3b0764', mid: '#9333ea', bright: '#c084fc', pattern: '#fbcfe8', eye: '#fef08a' },
    { name: 'amber', dark: '#7c2d12', mid: '#ea580c', bright: '#fb923c', pattern: '#fef3c7', eye: '#ffffff' },
    { name: 'crimson', dark: '#450a0a', mid: '#dc2626', bright: '#f87171', pattern: '#fde68a', eye: '#fef08a' },
  ];

  snakePalettes.forEach((pal) => {
    const grad = document.createElementNS(ns, 'radialGradient');
    grad.setAttribute('id', `snakeHeadGrad-${pal.name}`);
    grad.setAttribute('cx', '35%');
    grad.setAttribute('cy', '30%');
    grad.setAttribute('r', '70%');
    grad.innerHTML = `
      <stop offset="0%" stop-color="${pal.bright}" />
      <stop offset="55%" stop-color="${pal.mid}" />
      <stop offset="100%" stop-color="${pal.dark}" />
    `;
    defs.appendChild(grad);
  });

  svgEl.appendChild(defs);

  // Draw ladders with 3D cast shadows and beveled wooden rails
  Object.entries(ladders).forEach(([fromStr, toStr]) => {
    const from = getCellCoords(Number(fromStr));
    const to = getCellCoords(Number(toStr));
    const dx = to.cx - from.cx;
    const dy = to.cy - from.cy;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * 14;
    const ny = (dx / len) * 14;

    const g = document.createElementNS(ns, 'g');
    g.setAttribute('filter', 'url(#boardDropShadow)');

    const makeLine = (x1, y1, x2, y2, stroke, width) => {
      const line = document.createElementNS(ns, 'line');
      line.setAttribute('x1', x1);
      line.setAttribute('y1', y1);
      line.setAttribute('x2', x2);
      line.setAttribute('y2', y2);
      line.setAttribute('stroke', stroke);
      line.setAttribute('stroke-width', width);
      line.setAttribute('stroke-linecap', 'round');
      return line;
    };

    // Rungs behind rails slightly for realism
    const rungCount = Math.max(3, Math.floor(len / 46));
    for (let i = 1; i < rungCount; i++) {
      const t = i / rungCount;
      const rx = from.cx + dx * t;
      const ry = from.cy + dy * t;
      g.appendChild(makeLine(rx + nx, ry + ny, rx - nx, ry - ny, '#78350f', '9'));
      g.appendChild(makeLine(rx + nx, ry + ny, rx - nx, ry - ny, '#d97706', '5.5'));
      g.appendChild(makeLine(rx + nx - 1.5, ry + ny - 1.5, rx - nx - 1.5, ry - ny - 1.5, '#fde68a', '2'));
    }

    // Side rails (dark edge + warm wood + specular shine)
    g.appendChild(makeLine(from.cx + nx, from.cy + ny, to.cx + nx, to.cy + ny, '#78350f', '11'));
    g.appendChild(makeLine(from.cx - nx, from.cy - ny, to.cx - nx, to.cy - ny, '#78350f', '11'));
    g.appendChild(makeLine(from.cx + nx, from.cy + ny, to.cx + nx, to.cy + ny, '#d97706', '6.5'));
    g.appendChild(makeLine(from.cx - nx, from.cy - ny, to.cx - nx, to.cy - ny, '#d97706', '6.5'));
    g.appendChild(makeLine(from.cx + nx - 1.5, from.cy + ny - 1.5, to.cx + nx - 1.5, to.cy + ny - 1.5, '#fef3c7', '2.2'));
    g.appendChild(makeLine(from.cx - nx - 1.5, from.cy - ny - 1.5, to.cx - nx - 1.5, to.cy - ny - 1.5, '#fef3c7', '2.2'));

    svgEl.appendChild(g);
  });

  // Draw 3D volumetric snakes with cast shadows, scales, glossy ridge, sculpted head & flicking tongue
  Object.entries(snakes).forEach(([headStr, tailStr], idx) => {
    const head = getCellCoords(Number(headStr));
    const tail = getCellCoords(Number(tailStr));
    const dx = tail.cx - head.cx;
    const dy = tail.cy - head.cy;
    const len = Math.hypot(dx, dy) || 1;
    const perpX = (-dy / len) * Math.min(72, Math.max(36, len * 0.28));
    const perpY = (dx / len) * Math.min(72, Math.max(36, len * 0.28));
    const dir = idx % 2 === 0 ? 1 : -1;

    const c1x = head.cx + dx * 0.28 + perpX * dir;
    const c1y = head.cy + dy * 0.28 + perpY * dir;
    const c2x = head.cx + dx * 0.72 - perpX * dir;
    const c2y = head.cy + dy * 0.72 - perpY * dir;

    const d = `M ${head.cx} ${head.cy} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tail.cx} ${tail.cy}`;
    const pal = snakePalettes[idx % snakePalettes.length];

    const makePath = (attrs) => {
      const p = document.createElementNS(ns, 'path');
      p.setAttribute('d', d);
      p.setAttribute('fill', 'none');
      p.setAttribute('stroke-linecap', 'round');
      p.setAttribute('stroke-linejoin', 'round');
      Object.entries(attrs).forEach(([k, v]) => p.setAttribute(k, v));
      return p;
    };

    const g = document.createElementNS(ns, 'g');
    g.setAttribute('class', 'snake-3d');

    // 1. Cast shadow floating below the snake on the board surface
    const shadow = makePath({
      stroke: 'rgba(15, 23, 42, 0.32)',
      'stroke-width': '24',
      transform: 'translate(7, 12)',
    });
    g.appendChild(shadow);

    // 2. Dark underside outline (gives rounded depth)
    g.appendChild(makePath({
      stroke: pal.dark,
      'stroke-width': '24',
    }));

    // 3. Main cylindrical body color
    g.appendChild(makePath({
      stroke: pal.mid,
      'stroke-width': '18',
    }));

    // 4. Reptilian scale bands along the body
    g.appendChild(makePath({
      stroke: pal.pattern,
      'stroke-width': '11',
      'stroke-dasharray': '4 16',
      opacity: '0.68',
    }));

    // 5. Specular 3D top ridge highlight (shifted up-left for cylindrical lighting)
    g.appendChild(makePath({
      stroke: 'rgba(255, 255, 255, 0.55)',
      'stroke-width': '5',
      transform: 'translate(-2.2, -3)',
    }));

    // 6. Subtle glossy core highlight
    g.appendChild(makePath({
      stroke: pal.bright,
      'stroke-width': '7',
      opacity: '0.45',
      transform: 'translate(-1.5, -2)',
    }));

    // 7. Tail tip accent
    const tailTip = document.createElementNS(ns, 'circle');
    tailTip.setAttribute('cx', tail.cx);
    tailTip.setAttribute('cy', tail.cy);
    tailTip.setAttribute('r', '5.5');
    tailTip.setAttribute('fill', pal.dark);
    g.appendChild(tailTip);

    // 8. Sculpted 3D Head oriented away from body curve
    const tangentX = head.cx - c1x;
    const tangentY = head.cy - c1y;
    const angleDeg = (Math.atan2(tangentY, tangentX) * 180) / Math.PI;

    const headGroup = document.createElementNS(ns, 'g');
    headGroup.setAttribute('transform', `translate(${head.cx}, ${head.cy}) rotate(${angleDeg})`);
    headGroup.setAttribute('filter', 'url(#snakeHeadShadow)');

    // Flicking forked tongue
    const tongue = document.createElementNS(ns, 'path');
    tongue.setAttribute('d', 'M 18 0 L 29 0 L 34 -4 M 29 0 L 34 4');
    tongue.setAttribute('fill', 'none');
    tongue.setAttribute('stroke', '#ff2d55');
    tongue.setAttribute('stroke-width', '2.6');
    tongue.setAttribute('stroke-linecap', 'round');
    tongue.setAttribute('class', 'snake-tongue');
    headGroup.appendChild(tongue);

    // Rounded viper head silhouette
    const headShape = document.createElementNS(ns, 'path');
    headShape.setAttribute(
      'd',
      'M -14 -12 C -2 -18, 18 -13, 21 0 C 18 13, -2 18, -14 12 C -20 6, -20 -6, -14 -12 Z'
    );
    headShape.setAttribute('fill', `url(#snakeHeadGrad-${pal.name})`);
    headShape.setAttribute('stroke', pal.dark);
    headShape.setAttribute('stroke-width', '2.8');
    headGroup.appendChild(headShape);

    // Glossy forehead highlight
    const sheen = document.createElementNS(ns, 'ellipse');
    sheen.setAttribute('cx', '3');
    sheen.setAttribute('cy', '-5.5');
    sheen.setAttribute('rx', '9');
    sheen.setAttribute('ry', '4');
    sheen.setAttribute('fill', 'rgba(255,255,255,0.42)');
    headGroup.appendChild(sheen);

    // Nostrils
    [-2.5, 2.5].forEach((ny) => {
      const nostril = document.createElementNS(ns, 'circle');
      nostril.setAttribute('cx', '15');
      nostril.setAttribute('cy', ny);
      nostril.setAttribute('r', '1.4');
      nostril.setAttribute('fill', pal.dark);
      headGroup.appendChild(nostril);
    });

    // Raised glowing 3D eyes with vertical slit pupils & catchlights
    [-7.5, 7.5].forEach((ey) => {
      const eyeSocket = document.createElementNS(ns, 'circle');
      eyeSocket.setAttribute('cx', '4');
      eyeSocket.setAttribute('cy', ey);
      eyeSocket.setAttribute('r', '5');
      eyeSocket.setAttribute('fill', pal.eye);
      eyeSocket.setAttribute('stroke', pal.dark);
      eyeSocket.setAttribute('stroke-width', '1.6');
      headGroup.appendChild(eyeSocket);

      const pupil = document.createElementNS(ns, 'ellipse');
      pupil.setAttribute('cx', '5.2');
      pupil.setAttribute('cy', ey);
      pupil.setAttribute('rx', '1.5');
      pupil.setAttribute('ry', '3.6');
      pupil.setAttribute('fill', '#111827');
      headGroup.appendChild(pupil);

      const glint = document.createElementNS(ns, 'circle');
      glint.setAttribute('cx', '3.2');
      glint.setAttribute('cy', ey - 1.5);
      glint.setAttribute('r', '1.3');
      glint.setAttribute('fill', '#ffffff');
      headGroup.appendChild(glint);
    });

    g.appendChild(headGroup);
    svgEl.appendChild(g);
  });
}

const TOKEN_OFFSETS = [
  { x: -1.8, y: -1.6 },
  { x: 1.8, y: -1.6 },
  { x: -1.8, y: 1.6 },
  { x: 1.8, y: 1.6 },
];

export function renderTokens(layerEl, players, currentPlayerId) {
  // Group players by position to offset overlapping tokens
  const byPos = new Map();
  players.forEach((p) => {
    const pos = p.position || 1;
    if (!byPos.has(pos)) byPos.set(pos, []);
    byPos.get(pos).push(p);
  });

  // Remove tokens for players no longer present
  const activeIds = new Set(players.map((p) => p.id));
  layerEl.querySelectorAll('.player-token').forEach((el) => {
    if (!activeIds.has(el.dataset.playerId)) el.remove();
  });

  players.forEach((p) => {
    let el = layerEl.querySelector(`.player-token[data-player-id="${p.id}"]`);
    if (!el) {
      el = document.createElement('div');
      el.className = 'player-token';
      el.dataset.playerId = p.id;
      layerEl.appendChild(el);
    }
    el.textContent = p.avatar;
    el.style.background = p.color;
    el.classList.toggle('active-turn', p.id === currentPlayerId);

    const group = byPos.get(p.position || 1) || [p];
    const indexInGroup = group.findIndex((x) => x.id === p.id);
    const coords = getCellCoords(p.position || 1);
    const offset = group.length > 1 ? TOKEN_OFFSETS[indexInGroup % TOKEN_OFFSETS.length] : { x: 0, y: 0 };

    el.style.left = `${coords.leftPct + offset.x}%`;
    el.style.top = `${coords.topPct + offset.y}%`;
  });
}

export function setTokenPositionImmediate(layerEl, playerId, square) {
  const el = layerEl.querySelector(`.player-token[data-player-id="${playerId}"]`);
  if (!el) return;
  const coords = getCellCoords(square);
  el.style.left = `${coords.leftPct}%`;
  el.style.top = `${coords.topPct}%`;
}
