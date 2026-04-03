const { Redis } = require('@upstash/redis');
require('dotenv').config();

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

const STATE_KEY = 'stream:state';
const ANALYTICS_KEY = 'stream:analytics';

// Default state
const DEFAULT_STATE = {
  videoId: 0,
  currentFrame: 0,
  timestamp: 0,
  speed: 1.0,
  loopStatus: 'stopped', // 'playing' | 'paused' | 'stopped'
};

async function saveState(partial) {
  try {
    const current = await getState();
    const updated = { ...current, ...partial, updatedAt: Date.now() };
    await redis.set(STATE_KEY, JSON.stringify(updated));
    return updated;
  } catch (err) {
    console.error('[redis] saveState error:', err.message);
  }
}

async function getState() {
  try {
    const raw = await redis.get(STATE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    // Upstash REST already parses JSON — handle both string and object
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch (err) {
    console.error('[redis] getState error:', err.message);
    return { ...DEFAULT_STATE };
  }
}

async function saveAnalytics(data) {
  try {
    // Store as a list, keep last 100 entries
    await redis.lpush(ANALYTICS_KEY, JSON.stringify({ ...data, ts: Date.now() }));
    await redis.ltrim(ANALYTICS_KEY, 0, 99);
  } catch (err) {
    console.error('[redis] saveAnalytics error:', err.message);
  }
}

async function getAnalytics(count = 20) {
  try {
    const items = await redis.lrange(ANALYTICS_KEY, 0, count - 1);
    return items.map((i) => (typeof i === 'string' ? JSON.parse(i) : i));
  } catch (err) {
    console.error('[redis] getAnalytics error:', err.message);
    return [];
  }
}

async function pingRedis() {
  try {
    await redis.set('ping', 'pong');
    const val = await redis.get('ping');
    console.log('[redis] Connection OK — ping:', val);
    return true;
  } catch (err) {
    console.error('[redis] Connection FAILED:', err.message);
    return false;
  }
}

module.exports = { saveState, getState, saveAnalytics, getAnalytics, pingRedis };
