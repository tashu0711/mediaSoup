const net = require('net');
const { decode } = require('@msgpack/msgpack');
const { handleCommand } = require('./commandHandler');

const STCP_PORT = process.env.STCP_PORT || 4000;

// Simple framing: 4-byte big-endian length prefix + msgpack payload
function readFramed(socket, onMessage) {
  let buffer = Buffer.alloc(0);

  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);

    while (buffer.length >= 4) {
      const msgLen = buffer.readUInt32BE(0);

      // Guard against absurdly large messages
      if (msgLen > 1_000_000) {
        console.error('[stcp] Message too large, closing socket');
        socket.destroy();
        return;
      }

      if (buffer.length < 4 + msgLen) break; // wait for full frame

      const payload = buffer.slice(4, 4 + msgLen);
      buffer = buffer.slice(4 + msgLen);

      try {
        const message = decode(payload);
        onMessage(message);
      } catch (err) {
        console.error('[stcp] Failed to decode msgpack:', err.message);
      }
    }
  });
}

function createSTCPServer() {
  const server = net.createServer((socket) => {
    const remoteAddr = `${socket.remoteAddress}:${socket.remotePort}`;
    console.log(`[stcp] Client connected — ${remoteAddr}`);

    readFramed(socket, (message) => {
      console.log(`[stcp] Command received from ${remoteAddr}:`, message);
      handleCommand(message, socket);
    });

    socket.on('error', (err) => {
      console.error(`[stcp] Socket error (${remoteAddr}):`, err.message);
    });

    socket.on('close', () => {
      console.log(`[stcp] Client disconnected — ${remoteAddr}`);
    });
  });

  server.listen(STCP_PORT, () => {
    console.log(`[stcp] TCP server listening on port ${STCP_PORT}`);
  });

  server.on('error', (err) => {
    console.error('[stcp] Server error:', err.message);
  });

  return server;
}

module.exports = { createSTCPServer };
