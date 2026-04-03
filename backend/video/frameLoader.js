const fs = require('fs');
const path = require('path');

const FRAMES_DIR = path.resolve(__dirname, '../../frames');

/**
 * Loads all JPEG frames for a given video (A, B, C) into memory.
 * Frames must be pre-extracted by scripts/extractFrames.sh
 * Naming convention: frames/A/frame0001.jpg, frames/B/frame0001.jpg, etc.
 *
 * Returns: Buffer[]
 */
function loadFrames(videoName) {
  const videoFrameDir = path.join(FRAMES_DIR, videoName);

  if (!fs.existsSync(videoFrameDir)) {
    throw new Error(
      `Frames directory not found: ${videoFrameDir}\n` +
      `Run scripts/extractFrames.sh first to extract frames from videos/`
    );
  }

  const files = fs
    .readdirSync(videoFrameDir)
    .filter((f) => f.endsWith('.jpg') || f.endsWith('.jpeg'))
    .sort(); // lexicographic sort keeps frame order (frame0001, frame0002...)

  if (files.length === 0) {
    throw new Error(`No JPEG frames found in ${videoFrameDir}`);
  }

  console.log(`[frameLoader] Loading ${files.length} frames for video ${videoName}...`);

  const frames = files.map((file) => {
    return fs.readFileSync(path.join(videoFrameDir, file));
  });

  console.log(`[frameLoader] Video ${videoName} loaded — ${frames.length} frames in memory`);
  return frames;
}

/**
 * Loads all 3 videos (A, B, C) into memory.
 * Returns: { A: Buffer[], B: Buffer[], C: Buffer[] }
 */
function loadAllVideos() {
  const videos = {};
  for (const name of ['A', 'B', 'C']) {
    videos[name] = loadFrames(name);
  }
  console.log('[frameLoader] All videos loaded into memory');
  return videos;
}

module.exports = { loadFrames, loadAllVideos };
