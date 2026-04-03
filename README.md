# mediasoup-binary-stream

Real-time WebRTC video streaming system using mediasoup SFU with a custom binary control protocol (STCP).

## Overview

Pre-recorded videos (A/B/C) are streamed to browser clients over WebRTC using mediasoup as the SFU (Selective Forwarding Unit). Video frames are loaded into memory, pumped through FFmpeg for VP8/RTP encoding, and injected into mediasoup via a DirectTransport. Clients connect via a React frontend using mediasoup-client. A custom binary protocol (STCP) over TCP allows real-time playback control (play, pause, switch, seek, speed). State is persisted in Upstash Redis.

## Architecture

```
frames/ (JPEG)
    └── loopEngine (30fps)
            └── FFmpeg (image2pipe → VP8/RTP)
                    └── dgram UDP relay (port 5004)
                            └── mediasoup DirectTransport → Producer
                                        └── WebRTC Consumer → Browser
```

## Stack

| Layer | Technology |
|---|---|
| SFU | mediasoup v3 |
| Backend | Node.js + Express |
| Frontend | React (Vite) + mediasoup-client |
| Video encoding | FFmpeg (libvpx VP8) |
| Binary protocol | STCP (TCP + msgpack) |
| State / Cache | Upstash Redis |
| Auth | JWT (Bearer token) |

## Quick Start

### 1. Prerequisites (Windows)

Install [Visual Studio Build Tools 2022](https://visualstudio.microsoft.com/downloads/#build-tools-for-visual-studio-2022) with **"Desktop development with C++"** (required for mediasoup native build).

Install FFmpeg and note the path (set `FFMPEG_PATH` in `.env` if not default).

### 2. Place your videos
```
videos/A.mp4
videos/B.mp4
videos/C.mp4
```

### 3. Extract frames
```bash
bash scripts/extractFrames.sh
```
This creates `frames/A/`, `frames/B/`, `frames/C/` with JPEG frames.

### 4. Configure environment

Edit `backend/.env`:
```env
PORT=3000
JWT_SECRET=your_secret_here
UPSTASH_REDIS_REST_URL=https://...
UPSTASH_REDIS_REST_TOKEN=...
FFMPEG_PATH=C:\path\to\ffmpeg.exe   # optional, if not in PATH
```

### 5. Install dependencies
```bash
# Backend
cd backend
npm install

# Frontend
cd ../frontend
npm install
```

### 6. Run
```bash
# Terminal 1 — Backend
cd backend
npm run dev

# Terminal 2 — Frontend
cd ../frontend
npm run dev
```

- Backend API: http://localhost:3000
- Frontend: http://localhost:5173

Login with any username + password — demo auth generates a JWT for the session.

## Binary Protocol (STCP)

Custom TCP protocol with msgpack-encoded payloads and a 4-byte big-endian length prefix.

| Action    | Code | Value field        |
|-----------|------|--------------------|
| PLAY      | 1    | —                  |
| PAUSE     | 2    | —                  |
| RESUME    | 3    | —                  |
| SWITCH    | 4    | videoId (0/1/2)    |
| SEEK      | 5    | frame index        |
| SET_SPEED | 6    | multiplier (float) |

Falls back to HTTP POST `/stcp/command` when WebTransport is unavailable (e.g. localhost dev).

## Redis Keys (Upstash)

- `stream:state` — current videoId, frame index, speed, play/pause status
- `stream:analytics` — rolling list of last 100 analytics snapshots

## Key Implementation Notes

- **DirectTransport** is used instead of PlainTransport to work around a Windows 11 UDP socket binding issue in the mediasoup worker process.
- A Node.js `dgram` socket binds to port 5004, receives FFmpeg RTP packets, and injects them into mediasoup via `producer.send()`.
- React StrictMode is disabled to prevent double-invocation of the WebRTC setup effect.
- VP8 codec with `rtcpFeedback` (nack, pli, goog-remb) for proper browser interop.
