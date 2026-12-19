// Predefined Snake and Ladder board configuration

const SNAKES = {
  99: 54,
  95: 75,
  92: 88,
  89: 68,
  74: 53,
  62: 19,
  49: 11,
  46: 25,
  16: 6,
};

const LADDERS = {
  2: 38,
  7: 14,
  8: 31,
  15: 26,
  21: 42,
  28: 84,
  36: 44,
  51: 67,
  71: 91,
  78: 98,
  87: 94,
};

const AVATARS = ['🦁', '🐼', '🦊', '🐸', '🐯', '🦄', '🐙', '🦉'];

const COLORS = [
  { id: 'coral', name: 'Coral Red', hex: '#ff5d5d' },
  { id: 'teal', name: 'Teal Wave', hex: '#00b4a6' },
  { id: 'amber', name: 'Sunny Amber', hex: '#f59e0b' },
  { id: 'indigo', name: 'Royal Indigo', hex: '#6366f1' },
  { id: 'emerald', name: 'Mint Emerald', hex: '#10b981' },
  { id: 'pink', name: 'Berry Pink', hex: '#ec4899' },
];

const MAX_PLAYERS = 4;
const MIN_PLAYERS = 2;

module.exports = {
  SNAKES,
  LADDERS,
  AVATARS,
  COLORS,
  MAX_PLAYERS,
  MIN_PLAYERS,
};
