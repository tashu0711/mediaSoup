const { saveState } = require('../state/redisManager');

// Target framerate: 30 FPS → interval = 1000/30 ≈ 33ms
const DEFAULT_FPS = 30;

let engineInstance = null;

class LoopEngine {
  constructor(videoBuffers, onFrame) {
    // videoBuffers: { A: Buffer[], B: Buffer[], C: Buffer[] }
    // onFrame(frameBuffer): called each tick with the current frame
    this.videoBuffers = videoBuffers;
    this.onFrame = onFrame;

    this.currentVideoId = 0;        // 0=A, 1=B, 2=C
    this.currentFrame = 0;
    this.speed = 1.0;
    this.paused = false;
    this._timer = null;
    this._fps = DEFAULT_FPS;
  }

  get currentVideoName() {
    return ['A', 'B', 'C'][this.currentVideoId];
  }

  get currentFrames() {
    return this.videoBuffers[this.currentVideoName];
  }

  _interval() {
    return Math.round(1000 / (this._fps * this.speed));
  }

  play() {
    if (this._timer) return; // already running
    this.paused = false;
    this._tick();
    console.log(`[loopEngine] Playing video ${this.currentVideoName}`);
  }

  pause() {
    this.paused = true;
    if (this._timer) {
      clearTimeout(this._timer);
      this._timer = null;
    }
    console.log('[loopEngine] Paused');
  }

  resume() {
    if (!this.paused) return;
    this.paused = false;
    this._tick();
    console.log('[loopEngine] Resumed');
  }

  // videoId: 0=A, 1=B, 2=C
  switchVideo(videoId) {
    this.currentVideoId = videoId;
    this.currentFrame = 0;  // reset to start of new video
    console.log(`[loopEngine] Switched to video ${this.currentVideoName}`);
  }

  seek(frameIndex) {
    const frames = this.currentFrames;
    this.currentFrame = Math.max(0, Math.min(frameIndex, frames.length - 1));
    console.log(`[loopEngine] Seeked to frame ${this.currentFrame}`);
  }

  setSpeed(multiplier) {
    this.speed = multiplier;
    console.log(`[loopEngine] Speed set to ${multiplier}x`);
    // Restart timer with new interval
    if (this._timer) {
      clearTimeout(this._timer);
      this._timer = null;
      this._tick();
    }
  }

  _tick() {
    if (this.paused) return;

    const frames = this.currentFrames;
    if (!frames || frames.length === 0) return;

    // Send current frame
    try {
      this.onFrame(frames[this.currentFrame], {
        videoId: this.currentVideoId,
        frameIndex: this.currentFrame,
        totalFrames: frames.length,
      });
    } catch (err) {
      console.error('[loopEngine] onFrame error:', err.message);
    }

    // Advance frame, loop back to 0 seamlessly
    this.currentFrame = (this.currentFrame + 1) % frames.length;

    // Schedule next tick
    this._timer = setTimeout(() => this._tick(), this._interval());
  }

  stop() {
    if (this._timer) {
      clearTimeout(this._timer);
      this._timer = null;
    }
    console.log('[loopEngine] Stopped');
  }

  getStats() {
    return {
      videoId: this.currentVideoId,
      videoName: this.currentVideoName,
      currentFrame: this.currentFrame,
      totalFrames: this.currentFrames?.length || 0,
      speed: this.speed,
      paused: this.paused,
      fps: this._fps,
    };
  }
}

function createLoopEngine(videoBuffers, onFrame) {
  engineInstance = new LoopEngine(videoBuffers, onFrame);
  return engineInstance;
}

function getLoopEngine() {
  return engineInstance;
}

module.exports = { createLoopEngine, getLoopEngine };
