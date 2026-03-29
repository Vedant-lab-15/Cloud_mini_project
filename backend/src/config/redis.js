const { createClient } = require('redis');

const client = createClient({
  socket: {
    host: process.env.REDIS_HOST || 'localhost',
    port: process.env.REDIS_PORT || 6379,
  },
  password: process.env.REDIS_PASSWORD || undefined,
});

client.on('error', (err) => console.error('Redis Client Error:', err));
client.on('connect', () => console.log('Redis connected'));

// Connect on startup
(async () => {
  try {
    await client.connect();
  } catch (err) {
    console.error('Redis connection failed:', err.message);
  }
})();

module.exports = client;
