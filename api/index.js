const { SNAKES, LADDERS, AVATARS, COLORS } = require('../server/gameData');
const roomManager = require('../server/roomManager');

module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const url = (req.url || '').split('?')[0];

  if (url === '/api/health') {
    return res.status(200).json({ ok: true, mode: 'vercel-serverless', onlinePlayers: 0 });
  }
  if (url === '/api/config') {
    return res.status(200).json({
      snakes: SNAKES,
      ladders: LADDERS,
      avatars: AVATARS,
      colors: COLORS,
      socketServerUrl: process.env.SOCKET_SERVER_URL || '',
    });
  }
  if (url === '/api/history') {
    return res.status(200).json({ history: roomManager.getHistory() });
  }
  if (url.startsWith('/api/rooms/')) {
    const code = url.slice('/api/rooms/'.length);
    const info = roomManager.getRoomInfo(code);
    if (!info) return res.status(404).json({ error: 'Room not found' });
    return res.status(200).json(info);
  }
  return res.status(404).json({ error: 'Not found' });
};
