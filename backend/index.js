require('dotenv').config();
const express = require('express');
const http = require('http');

const { createWorker, createRouter } = require('./mediasoup/worker');
const { createWebRtcTransport, connectTransport, createConsumer } = require('./mediasoup/producer');
const { createRtpProducer, pushFrame } = require('./mediasoup/rtpProducer');
const { createSTCPServer } = require('./stcp/tcpServer');
const { loadAllVideos } = require('./video/frameLoader');
const { createLoopEngine } = require('./video/loopEngine');
const { pingRedis, getState } = require('./state/redisManager');
const { requireAuth, generateToken } = require('./auth/jwtMiddleware');

const PORT = process.env.PORT || 3000;

const app = express();
app.use(express.json());

// CORS — allow frontend dev server
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// ─── Auth Routes ────────────────────────────────────────────────────────────

// Demo login — returns JWT (replace with real auth in prod)
app.post('/auth/login', (req, res) => {
  const { username, password } = req.body;
  // TODO: validate against real user store
  if (!username || !password) {
    return res.status(400).json({ error: 'username and password required' });
  }
  const token = generateToken({ username, role: 'viewer' });
  res.json({ token });
});

// ─── Mediasoup Signalling Routes ─────────────────────────────────────────────

// Returns router RTP capabilities (needed by mediasoup-client)
app.get('/rtpCapabilities', (req, res) => {
  const { getRouter } = require('./mediasoup/worker');
  res.json({ rtpCapabilities: getRouter().rtpCapabilities });
});

// Client requests a WebRTC transport
app.post('/createTransport', requireAuth, async (req, res) => {
  try {
    const clientId = req.user.username + '_' + Date.now();
    const transportParams = await createWebRtcTransport(clientId);
    res.json({ clientId, ...transportParams });
  } catch (err) {
    console.error('/createTransport error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Client connects its transport
app.post('/connectTransport', requireAuth, async (req, res) => {
  try {
    const { clientId, dtlsParameters } = req.body;
    await connectTransport(clientId, dtlsParameters);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Client requests to consume the video producer
app.post('/consume', requireAuth, async (req, res) => {
  try {
    const { clientId, rtpCapabilities } = req.body;
    const { getProducer } = require('./mediasoup/producer');
    const producer = getProducer('main');
    if (!producer) return res.status(503).json({ error: 'Producer not ready yet' });

    const consumerParams = await createConsumer(clientId, producer.id, rtpCapabilities);
    res.json(consumerParams);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── MJPEG Video Stream ───────────────────────────────────────────────────────
// Direct JPEG frame streaming — bypasses mediasoup RTP for Windows compatibility

const mjpegClients = new Set();

app.get('/video-stream', (req, res) => {
  res.setHeader('Content-Type', 'multipart/x-mixed-replace; boundary=frame');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  mjpegClients.add(res);
  req.on('close', () => mjpegClients.delete(res));
});

function broadcastMjpeg(jpegBuffer) {
  for (const res of mjpegClients) {
    try {
      res.write(`--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ${jpegBuffer.length}\r\n\r\n`);
      res.write(jpegBuffer);
      res.write('\r\n');
    } catch (_) {
      mjpegClients.delete(res);
    }
  }
}

// ─── STCP HTTP Fallback Route ─────────────────────────────────────────────────
// Used when WebTransport is not available (HTTP localhost dev)

app.post('/stcp/command', requireAuth, express.raw({ type: 'application/octet-stream' }), async (req, res) => {
  try {
    const { decode } = require('@msgpack/msgpack');
    const message = decode(req.body);
    const { handleCommand } = require('./stcp/commandHandler');
    // Create a fake socket-like object with write method for response
    const fakeSocket = {
      _responseData: null,
      write(data) { this._responseData = data; },
      destroy() {},
    };
    await handleCommand(message, fakeSocket);
    if (fakeSocket._responseData) {
      res.set('Content-Type', 'application/octet-stream');
      res.send(fakeSocket._responseData);
    } else {
      res.json({ ok: true });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── State & Analytics Routes ────────────────────────────────────────────────

app.get('/state', requireAuth, async (req, res) => {
  const state = await getState();
  res.json(state);
});

app.get('/analytics', requireAuth, async (req, res) => {
  const { getAnalytics } = require('./state/redisManager');
  const data = await getAnalytics(20);
  res.json(data);
});

// ─── Bootstrap ───────────────────────────────────────────────────────────────

async function start() {
  console.log('[server] Starting mediasoup-binary-stream backend...');

  // 1. Check Redis
  await pingRedis();

  // 2. Load video frames into memory
  let videoBuffers;
  try {
    videoBuffers = loadAllVideos();
  } catch (err) {
    console.warn('[server] WARNING: Could not load video frames:', err.message);
    console.warn('[server] Run scripts/extractFrames.sh first. Continuing without video...');
    videoBuffers = { A: [], B: [], C: [] };
  }

  // 3. Create mediasoup worker + router
  await createWorker();
  await createRouter();

  // 4. Create RTP producer — FFmpeg pipe → PlainTransport → mediasoup Producer
  await createRtpProducer();
  console.log('[server] Mediasoup RTP producer ready');

  // 5. Start loop engine — onFrame pushes JPEG into FFmpeg stdin
  const engine = createLoopEngine(videoBuffers, (frameBuffer) => {
    pushFrame(frameBuffer);
    broadcastMjpeg(frameBuffer);
  });

  if (videoBuffers.A.length > 0) {
    engine.play();
  }

  // 6. Start STCP TCP server
  createSTCPServer();

  // 7. Start HTTP server
  const server = http.createServer(app);
  server.listen(PORT, () => {
    console.log(`[server] HTTP API listening on http://localhost:${PORT}`);
    console.log(`[server] Ready. Steps completed: auth, redis, mediasoup, stcp`);
  });
}

start().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});
