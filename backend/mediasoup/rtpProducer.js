const { spawn } = require('child_process');
const dgram = require('dgram');
const { getRouter } = require('./worker');
const { setProducer } = require('./producer');

const LISTEN_IP = '127.0.0.1';
const FFMPEG_RTP_LOCAL_PORT = 5004;   // dgram relay binds here; FFmpeg sends RTP here

// Full path to ffmpeg.exe (Windows — winget install location)
const FFMPEG_BIN = process.env.FFMPEG_PATH ||
  'C:\\Users\\ADMIN\\AppData\\Local\\Microsoft\\WinGet\\Packages\\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\\ffmpeg-8.1-full_build\\bin\\ffmpeg.exe';

let ffmpegProcess = null;
let directTransport = null;
let producer = null;
let udpRelaySocket = null;

// FFmpeg reads raw JPEG frames from stdin and sends VP8 RTP to port 5004
function spawnFFmpeg(rtpPort) {
  const args = [
    // Input: raw JPEG images from stdin, 30fps
    '-f', 'image2pipe',
    '-framerate', '30',
    '-i', 'pipe:0',

    // Output: VP8 RTP stream
    '-c:v', 'libvpx',
    '-b:v', '500k',
    '-deadline', 'realtime',
    '-cpu-used', '4',
    '-f', 'rtp',
    `rtp://${LISTEN_IP}:${rtpPort}?pkt_size=1200&ssrc=22222222`,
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

  console.log('[rtpProducer] FFmpeg spawned — reading frames from stdin');
  return proc;
}

async function createRtpProducer() {
  const router = getRouter();

  // 1. DirectTransport — no UDP socket needed, RTP injected via producer.send()
  //    Bypasses the Windows PlainTransport UDP binding failure.
  directTransport = await router.createDirectTransport({
    maxMessageSize: 262144,
  });

  console.log(`[rtpProducer] DirectTransport created — id: ${directTransport.id}`);

  // 2. Create Producer on the DirectTransport
  producer = await directTransport.produce({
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

  // Debug: log producer stats every 5s to confirm RTP is flowing
  setInterval(async () => {
    if (!producer) return;
    const stats = await producer.getStats();
    if (stats.length === 0) {
      console.log('[producer] getStats() returned empty — no RTP received yet');
    } else {
      stats.forEach(s => {
        console.log(`[producer] stat — type:${s.type} packets:${s.packetCount} bytes:${s.byteCount} ssrc:${s.ssrc}`);
      });
    }
  }, 5000);

  // 3. Node.js dgram relay — binds port 5004, receives FFmpeg RTP packets,
  //    injects each one directly into mediasoup via producer.send()
  await new Promise((resolve, reject) => {
    udpRelaySocket = dgram.createSocket({ type: 'udp4', recvBufferSize: 4 * 1024 * 1024 });

    let relayCount = 0;
    udpRelaySocket.on('message', (msg) => {
      relayCount++;
      if (relayCount <= 5 || relayCount % 100 === 0) {
        console.log(`[relay] packet #${relayCount} received — ${msg.length} bytes`);
      }
      if (!producer || producer.closed) return;
      try {
        producer.send(msg);
      } catch (err) {
        if (relayCount <= 5) {
          console.error(`[relay] producer.send() error:`, err.message);
        }
      }
    });

    udpRelaySocket.on('error', (err) => {
      console.error('[rtpProducer] UDP relay socket error:', err.message);
    });

    udpRelaySocket.bind(FFMPEG_RTP_LOCAL_PORT, LISTEN_IP, () => {
      const addr = udpRelaySocket.address();
      console.log(`[rtpProducer] UDP relay listening on ${addr.address}:${addr.port}`);
      resolve();
    });

    // reject if bind fails (port already in use, etc.)
    udpRelaySocket.once('error', reject);
  });

  // 4. Spawn FFmpeg — sends RTP to dgram relay on port 5004
  ffmpegProcess = spawnFFmpeg(FFMPEG_RTP_LOCAL_PORT);

  return { producer, ffmpegProcess };
}

// Called by loopEngine onFrame — pushes JPEG buffer into FFmpeg stdin
function pushFrame(jpegBuffer) {
  if (!ffmpegProcess || !ffmpegProcess.stdin || ffmpegProcess.stdin.destroyed) return;
  try {
    ffmpegProcess.stdin.write(jpegBuffer);
  } catch (_) {
    // stdin might be closed during shutdown — ignore
  }
}

function stopRtpProducer() {
  if (ffmpegProcess) {
    ffmpegProcess.stdin.end();
    ffmpegProcess.kill('SIGTERM');
    ffmpegProcess = null;
  }
  if (udpRelaySocket) {
    udpRelaySocket.close();
    udpRelaySocket = null;
  }
  if (producer) {
    producer.close();
    producer = null;
  }
  if (directTransport) {
    directTransport.close();
    directTransport = null;
  }
  console.log('[rtpProducer] Stopped');
}

module.exports = { createRtpProducer, pushFrame, stopRtpProducer };
