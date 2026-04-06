# mediasoup-binary-stream

Real-time video streaming system with WebRTC (mediasoup SFU), binary control protocol (STCP), JWT auth, and Upstash Redis state management.

## Architecture

```
frames/ (JPEG)
    └── loopEngine (30fps)
            ├── FFmpeg → VP8/RTP → mediasoup PlainTransport → WebRTC Consumer → Browser
            └── MJPEG HTTP stream → browser <img> (direct fallback)
```

> **Windows note:** mediasoup's worker UDP socket does not bind reliably on Windows 11.
> The MJPEG fallback stream (`/video-stream`) delivers live video directly over HTTP in that case.
> On Linux/Mac/WSL2 the full WebRTC pipeline works without the fallback.

## Stack

| Layer | Technology |
|---|---|
| SFU | mediasoup v3 (WebRTC) |
| Backend | Node.js + Express |
| Frontend | React (Vite) + mediasoup-client |
| Video encoding | FFmpeg (libvpx VP8) |
| Binary protocol | STCP (TCP + msgpack) |
| State / Cache | Upstash Redis |
| Auth | JWT (Bearer token) |

## Quick Start

### 1. Prerequisites

**FFmpeg** — install via winget (Windows):
```bash
winget install Gyan.FFmpeg
```
Or download from https://ffmpeg.org/download.html and set `FFMPEG_PATH` in `backend/.env`.

**Node.js** v18+ required. mediasoup v3 also requires **Visual Studio Build Tools** on Windows:
- Download [VS Build Tools 2022](https://visualstudio.microsoft.com/downloads/#build-tools-for-visual-studio-2022)
- Select **"Desktop development with C++"**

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
Creates `frames/A/`, `frames/B/`, `frames/C/` with JPEG frames at 30fps.

### 4. Configure environment

Edit `backend/.env`:
```env
JWT_SECRET=your_secret_here
UPSTASH_REDIS_REST_URL=https://...
UPSTASH_REDIS_REST_TOKEN=...
FFMPEG_PATH=C:\path\to\ffmpeg.exe    # Windows only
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
cd frontend
npm run dev
```

- Backend API + video stream: `http://localhost:3000`
- Frontend: `http://localhost:5173`
- Direct video stream: `http://localhost:3000/video-stream`

Login with any username + password — demo auth accepts any credentials and returns a JWT.

## Binary Protocol (STCP)

Custom TCP protocol over port 4000. Payload encoded with msgpack, framed with 4-byte big-endian length prefix. Falls back to HTTP POST `/stcp/command` when WebTransport is unavailable.

| Action    | Code | Value field        |
|-----------|------|--------------------|
| PLAY      | 1    | —                  |
| PAUSE     | 2    | —                  |
| RESUME    | 3    | —                  |
| SWITCH    | 4    | videoId (0/1/2)    |
| SEEK      | 5    | frame index        |
| SET_SPEED | 6    | multiplier (float) |

## Redis Keys (Upstash)

- `stream:state` — current videoId, frame index, speed, play/pause status
- `stream:analytics` — rolling list of last 100 analytics snapshots

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/auth/login` | — | Get JWT token |
| GET | `/rtpCapabilities` | — | mediasoup router codec info |
| POST | `/createTransport` | ✓ | Create WebRTC receive transport |
| POST | `/connectTransport` | ✓ | Connect transport (DTLS handshake) |
| POST | `/consume` | ✓ | Create mediasoup consumer |
| GET | `/video-stream` | — | MJPEG live video stream |
| POST | `/stcp/command` | ✓ | Binary command fallback (HTTP) |
| GET | `/state` | ✓ | Current stream state from Redis |
| GET | `/analytics` | ✓ | Last 100 analytics snapshots |

## Known Issues

- **Windows + mediasoup PlainTransport**: mediasoup worker does not bind UDP sockets on Windows 11. The MJPEG fallback at `/video-stream` is used instead for actual video display.
- **WebTransport**: Requires HTTPS — not available on localhost. App automatically falls back to HTTP POST for STCP commands.
- **React DevTools warning**: Informational only, not an error.
