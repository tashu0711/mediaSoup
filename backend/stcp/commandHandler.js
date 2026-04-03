const { encode } = require('@msgpack/msgpack');
const { getLoopEngine } = require('../video/loopEngine');
const { saveState } = require('../state/redisManager');

// Action codes matching binary protocol spec
const ACTIONS = {
  PLAY: 1,
  PAUSE: 2,
  RESUME: 3,
  SWITCH: 4,
  SEEK: 5,
  SET_SPEED: 6,
};

const VIDEO_NAMES = { 0: 'A', 1: 'B', 2: 'C' };

// Send a framed msgpack response back over TCP
function sendResponse(socket, payload) {
  try {
    const encoded = encode(payload);
    const frame = Buffer.allocUnsafe(4 + encoded.length);
    frame.writeUInt32BE(encoded.length, 0);
    encoded.copy ? encoded.copy(frame, 4) : frame.set(encoded, 4);
    socket.write(frame);
  } catch (err) {
    console.error('[commandHandler] Failed to send response:', err.message);
  }
}

async function handleCommand(message, socket) {
  const { action, videoId, value, timestamp } = message;
  const engine = getLoopEngine();

  if (!engine) {
    sendResponse(socket, { ok: false, error: 'Loop engine not ready' });
    return;
  }

  let result = { ok: true, action, timestamp: Date.now() };

  try {
    switch (action) {
      case ACTIONS.PLAY:
        engine.play();
        await saveState({ videoId: engine.currentVideoId, status: 'playing' });
        result.status = 'playing';
        break;

      case ACTIONS.PAUSE:
        engine.pause();
        await saveState({ videoId: engine.currentVideoId, status: 'paused' });
        result.status = 'paused';
        break;

      case ACTIONS.RESUME:
        engine.resume();
        await saveState({ videoId: engine.currentVideoId, status: 'playing' });
        result.status = 'playing';
        break;

      case ACTIONS.SWITCH:
        if (videoId === undefined || !VIDEO_NAMES[videoId]) {
          throw new Error(`Invalid videoId: ${videoId}`);
        }
        engine.switchVideo(videoId);
        await saveState({ videoId, status: 'playing' });
        result.videoId = videoId;
        result.videoName = VIDEO_NAMES[videoId];
        break;

      case ACTIONS.SEEK:
        if (typeof value !== 'number') throw new Error('SEEK requires a numeric value (frame index)');
        engine.seek(Math.floor(value));
        await saveState({ videoId: engine.currentVideoId, currentFrame: Math.floor(value) });
        result.frame = Math.floor(value);
        break;

      case ACTIONS.SET_SPEED:
        if (typeof value !== 'number' || value <= 0) throw new Error('SET_SPEED requires positive number');
        engine.setSpeed(value);
        await saveState({ videoId: engine.currentVideoId, speed: value });
        result.speed = value;
        break;

      default:
        throw new Error(`Unknown action: ${action}`);
    }
  } catch (err) {
    result = { ok: false, error: err.message, action, timestamp: Date.now() };
    console.error('[commandHandler] Error:', err.message);
  }

  sendResponse(socket, result);
}

module.exports = { handleCommand };
