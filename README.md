# WebRTC Real-time Object Detection

A compact guide to run real-time multi-object detection streaming phone camera → browser via WebRTC with per-frame metrics.

## Clone the repository

Clone via HTTPS:
```bash
git clone https://github.com/anupammaiti10/Real-Time-WebRTC-VLM-Multi-Objects-Detection.git .
```

Or via SSH:
```bash
git clone git@github.com:anupammaiti10/Real-Time-WebRTC-VLM-Multi-Objects-Detection.git .
```

## Quick Start (Local)

1. Install dependencies and start services:
```bash
npm install
npm start   # starts signaling / API on :3001
npm run dev # starts Vite frontend on :3000
```

2. Open viewer (laptop):
```
http://localhost:3000?room=demo123&mode=viewer
```

3. Open streamer (phone):
```
http://<your-laptop-local-ip>:3000?room=demo123&mode=streamer
```
Tap Start on phone.

## Public Access via ngrok (recommended for mobile camera access)

1. Install ngrok: https://ngrok.com/download  
2. Expose frontend (port 3000):
```bash
ngrok http 3000
```
3. Copy the https tunnel host (example):
```
https://swift-otter-1234.ngrok-free.app
```
4. If signaling (server :3001) is not reachable from the phone, optionally also tunnel the server:
```bash
ngrok http 3001
```
5. Update `webrtc.ts` signaling base URL if you tunneled signaling, and add the ngrok host to `vite.config.ts` (see Vite ngrok Host Configuration below).
6. Use viewer URL:
```
https://<your-ngrok-host>?room=demo123&mode=viewer
```
Use the same host on the phone with `mode=streamer`.

## HTTPS / Camera Note

Mobile browsers require a secure origin (HTTPS) to access the camera. ngrok provides HTTPS automatically, which is why using an ngrok tunnel is convenient for demos.

## Docker Compose (Frontend + Server + ngrok)

Sequence:

1. Sign up / log in at https://dashboard.ngrok.com and copy your Authtoken.
2. Set the token in your shell as VITE_NGROK_AUTH_TOKEN:
   - Bash (Linux/macOS):
     ```bash
     export VITE_NGROK_AUTH_TOKEN=YOUR_NGROK_AUTHTOKEN
     ```
   - PowerShell (Windows):
     ```powershell
     $env:VITE_NGROK_AUTH_TOKEN="YOUR_NGROK_AUTHTOKEN"
     ```
3. Run Docker Compose (builds images, creates containers):
```bash
docker compose up --build
```

Compose file:
```yaml
version: "3.8"

services:
  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
    container_name: frontend
    ports:
      - "3000:3000"
    environment:
      - VITE_API_BASE=http://server:3001   # Used by frontend to call backend inside the compose network
    depends_on:
      - server

  server:
    build:
      context: ./server
      dockerfile: Dockerfile
    container_name: server
    ports:
      - "3001:3001"

  ngrok:
    image: ngrok/ngrok:latest
    container_name: ngrok
    depends_on:
      - frontend
    command:
      http
      frontend:3000
    environment:
      - NGROK_AUTHTOKEN=${VITE_NGROK_AUTH_TOKEN}  # Provide in .env or shell
    ports:
      - "4040:4040"  # Optional ngrok web UI
```

## Vite ngrok Host Configuration

Update `frontend/vite.config.ts` so the `server.allowedHosts` list contains your current ngrok hostname (the part before `.ngrok-free.app`). Each new ngrok session gives a new subdomain — edit this value (or set an env var) before starting.

Example:
```ts
allowedHosts: ["your-tunnel-id.ngrok-free.app"]
```

Or set an environment variable:
```bash
# Bash / Linux / macOS
export NGROK_HOST=your-tunnel-id.ngrok-free.app
# Windows PowerShell
$env:NGROK_HOST="your-tunnel-id.ngrok-free.app"
```

## After Start (quick reference)

- Frontend (local): http://localhost:3000  
- Server (API / signaling): http://localhost:3001  
- ngrok dashboard: http://localhost:4040 (shows assigned public https URL)  
- Public viewer URL (replace with actual tunnel): https://<random>.ngrok-free.app?room=demo123&mode=viewer  
- Public streamer URL (phone): https://<random>.ngrok-free.app?room=demo123&mode=streamer

## Notes

- Frontend talks to server via internal DNS name `server:3001` when using Docker Compose (set by VITE_API_BASE).
- If you need to tunnel both frontend and signaling, run two ngrok tunnels or use a reverse proxy that exposes both services.
- For production, build the frontend (`npm run build`) and serve statically instead of using Vite dev server.

## Inference Modes

- WASM (client-side inference)  
- Server (POST /api/detect)  
- Mock detections are used as a fallback when a model isn't available.

## Metrics

Click "Export Metrics" (viewer) to download `metrics.json` containing latency, FPS, and bandwidth stats.

Example metrics frame (DataChannel frame contract):
```json
{
  "timestamp": "2025-08-22T18:33:32.529Z",
  "summary": {
    "median_latency_ms": 1.7,
    "p95_latency_ms": 14.1,
    "average_fps": 10.81,
    "current_fps": 17,
    "total_frames": 281,
    "duration_seconds": 25.99,
    "uplink_kbps": 0,
    "downlink_kbps": 0
  },
  "raw_data": [
    { "timestamp": 55717.29999999888, "latency_ms": 6.2 },
    { "timestamp": 55719.5, "latency_ms": 0.9 },
    { "timestamp": 55724.699999999255, "latency_ms": 0.8 },
    { "timestamp": 55821.699999999255, "latency_ms": 1.5 }
  ]
}
```

## Troubleshooting (common issues)

| Issue | Fix |
|-------|-----|
| No video on viewer | Ensure streamer pressed Start; check renegotiation logs and that both peers are connected |
| 0 metrics | Viewer must be connected and processing frames; check DataChannel messages |
| Camera blocked | Use HTTPS (ngrok) and allow camera access on the device |
| ICE failure | Try different network, ensure STUN/TURN servers configured, or add TURN credentials |

## Next Improvement

Deploy a real YOLO (or another object detection) model server-side and compare latency vs client WASM inference.

## License

MIT
