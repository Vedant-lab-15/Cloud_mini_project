require('dotenv').config();
const http = require('http');
const { WebSocketServer } = require('ws');
const app = require('./app');

const server = http.createServer(app);

// WebSocket server — attach to app so routes can broadcast
const wss = new WebSocketServer({ server, path: '/ws' });
app.set('wss', wss);

wss.on('connection', (ws) => {
  ws.send(JSON.stringify({ type: 'CONNECTED', message: 'Real-time log stream active' }));
  ws.on('close', () => {});
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`WebSocket available at ws://localhost:${PORT}/ws`);
});
