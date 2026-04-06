const { spawn } = require('child_process');
const { getRouter } = require('./worker');
const { setProducer } = require('./producer');

const FFMPEG_BIN = process.env.FFMPEG_PATH ||
  'C:\\Users\\ADMIN\\AppData\\Local\\Microsoft\\WinGet\\Packages\\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\\ffmpeg-8.1-full_build\\bin\\ffmpeg.exe';

let ffmpegProcess = null;
let plainTransport = null;
let producer = null;

function spawnFFmpeg(rtpPort) {
  const args = [
    '-f', 'image2pipe',
    '-framerate', '30',
    '-i', 'pipe:0',
    '-c:v', 'libvpx',
    '-b:v', '500k',
    '-deadline', 'realtime',
    '-cpu-used', '4',
    '-f', 'rtp',
    `rtp://127.0.0.1:${rtpPort}?pkt_size=1200&ssrc=22222222`,
  ];

  const proc = spawn(FFMPEG_BIN, args, {
    stdio: ['pipe', 'ignore', 'pipe'],
  });

  proc.stderr.on('data', (data) => {
    console.log('[FFmpeg]', data.toString().trim());
  });

  proc.on('error', (err) => {
    console.error('[rtpProducer] FFmpeg spawn error:', err.message);
  });

  proc.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.warn(`[rtpProducer] FFmpeg exited with code ${code}`);
    }
  });

  console.log(`[rtpProducer] FFmpeg spawned — sending RTP to port ${rtpPort}`);
  return proc;
}

async function createRtpProducer() {
  const router = getRouter();

  // PlainTransport with comedia:true — worker opens UDP socket, FFmpeg sends to it.
  // comedia auto-detects remote address from first incoming packet.
  plainTransport = await router.createPlainTransport({
    listenIp: { ip: '0.0.0.0', announcedIp: '127.0.0.1' },
    rtcpMux: true,
    comedia: true,
  });

  const localPort = plainTransport.tuple.localPort;
  console.log(`[rtpProducer] PlainTransport created — localPort: ${localPort}`);

  producer = await plainTransport.produce({
    kind: 'video',
    rtpParameters: {
      codecs: [
        {
          mimeType: 'video/VP8',
          payloadType: 96,
          clockRate: 90000,
          parameters: {},
          rtcpFeedback: [
            { type: 'nack' },
            { type: 'nack', parameter: 'pli' },
            { type: 'goog-remb' },
          ],
        },
      ],
      encodings: [{ ssrc: 22222222 }],
      rtcp: { cname: 'ffmpeg-stream' },
    },
  });

  setProducer('main', producer);
  console.log(`[rtpProducer] Producer created — id: ${producer.id}`);

  // Stats every 5s
  setInterval(async () => {
    if (!producer) return;
    const stats = await producer.getStats();
    if (stats.length === 0) {
      console.log('[producer] getStats() empty — no RTP yet');
    } else {
      stats.forEach(s => {
        console.log(`[producer] packets:${s.packetCount} bytes:${s.byteCount} ssrc:${s.ssrc}`);
      });
    }
  }, 5000);

  // Spawn FFmpeg — sends RTP to PlainTransport's UDP port
  ffmpegProcess = spawnFFmpeg(localPort);

  return { producer, ffmpegProcess };
}

function pushFrame(jpegBuffer) {
  if (!ffmpegProcess || !ffmpegProcess.stdin || ffmpegProcess.stdin.destroyed) return;
  try {
    ffmpegProcess.stdin.write(jpegBuffer);
  } catch (_) {}
}

function stopRtpProducer() {
  if (ffmpegProcess) {
    ffmpegProcess.stdin.end();
    ffmpegProcess.kill('SIGTERM');
    ffmpegProcess = null;
  }
  if (producer) {
    producer.close();
    producer = null;
  }
  if (plainTransport) {
    plainTransport.close();
    plainTransport = null;
  }
  console.log('[rtpProducer] Stopped');
}

module.exports = { createRtpProducer, pushFrame, stopRtpProducer };
