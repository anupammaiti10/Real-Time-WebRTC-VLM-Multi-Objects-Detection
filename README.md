# WebRTC Real-time Object Detection

Real-time multi-object detection streaming phone camera → browser via WebRTC with per-frame metrics.

## 🚀 Quick Start (Local)

```bash
npm install
npm start   # starts signaling / API on :3001
npm run dev      # starts Vite frontend on :3000
```

Open viewer (laptop):
```
http://localhost:3000?room=demo123&mode=viewer
```
Open streamer (phone):
```
http://<your-laptop-local-ip>:3000?room=demo123&mode=streamer
```
Tap Start on phone.

## 🌐 Public Access via ngrok

1. Install ngrok: https://ngrok.com/download  
2. Expose frontend (port 3000):
   ```bash
   ngrok http 3000
   ```
3. Copy the https tunnel host, e.g. `https://swift-otter-1234.ngrok-free.app`
4. Update `webrtc.ts` signaling base URL (if signaling also tunneled) or tunnel port 3001 separately:
   ```bash
   ngrok http 3001   # optional if phone cannot reach local signaling directly
   ```
5. In `vite.config.ts` add allowedHosts entry (see patch below).
6. Use viewer URL:
   ```
   https://swift-otter-1234.ngrok-free.app?room=demo123&mode=viewer
   ```
   On phone:
   ```
   https://swift-otter-1234.ngrok-free.app?room=demo123&mode=streamer
   ```

## 🔐 HTTPS / Camera Note
Mobile browsers require secure origin (HTTPS) for camera. ngrok provides HTTPS automatically.

## 🐳 Docker Compose (Frontend + Server + ngrok)

Follow exactly this sequence:

1. Sign up / log in at https://dashboard.ngrok.com and copy your Authtoken.
2. Set the token in your shell as VITE_NGROK_AUTH_TOKEN.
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
````
### 🔧 Vite ngrok Host Configuration

Update `frontend/vite.config.ts` so the `server.allowedHosts` list contains YOUR current ngrok hostname (the part before `.ngrok-free.app`).  
Each new ngrok session gives a new subdomain—edit this value (or set an env var) before starting.

Example after replacing:
```ts
allowedHosts: ["your-tunnel-id.ngrok-free.app"]
```

If you prefer an environment variable:
```bash
# Bash / Linux / macOS
export NGROK_HOST=your-tunnel-id.ngrok-free.app
# Windows PowerShell
$env:NGROK_HOST="your-tunnel-id.ngrok-free.app"
```

### After Start
- Frontend (local): http://localhost:3000
- Server (API / signaling): http://localhost:3001
- ngrok dashboard: http://localhost:4040 (shows assigned public https URL)
- Public viewer URL (replace with actual tunnel): https://<random>.ngrok-free.app?room=demo123&mode=viewer
- Public streamer URL (phone): https://<random>.ngrok-free.app?room=demo123&mode=streamer

### Notes
- Frontend talks to server via internal DNS name server:3001 (set in VITE_API_BASE).
- If you also need to tunnel the signaling port separately, run a second ngrok instance for 3001 or switch to a unified reverse proxy.
- For production, replace Vite dev server with a static build (npm run build) served by a lightweight HTTP server.

// ...existing content below...
## 🔧 Inference Modes
WASM (client) or Server (POST /api/detect). Mock detections fallback.

## 📊 Metrics
Click Export Metrics (viewer) → `metrics.json` (latency, FPS, bandwidth).

## 🌉 DataChannel Frame Contract
JSON per frame:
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
    {
      "timestamp": 55717.29999999888,
      "latency_ms": 6.2
    },
    {
      "timestamp": 55719.5,
      "latency_ms": 0.9
    },
    {
      "timestamp": 55724.699999999255,
      "latency_ms": 0.8
    },
    {
      "timestamp": 55821.699999999255,
      "latency_ms": 1.5
    },
]
}
```

## 🛠️ Ngrok Configuration Steps Summary
1. Run local services.
2. Start ngrok for each needed port.
3. Put ngrok hostname into:
   - `vite.config.ts` → `server.allowedHosts`
   - (Optional) `.env` or constant consumed by signaling client (webrtc.ts)
4. Reload pages using HTTPS ngrok URL.

## 🚀 Next Improvement (Demo Line)
Deploy real YOLO model server-side and compare latency vs client WASM.

## 🐛 Troubleshooting
| Issue | Fix |
|-------|-----|
| No video on viewer | Ensure streamer pressed Start; renegotiation logs present |
| 0 metrics | Viewer must be connected and processing frames |
| Camera blocked | Use HTTPS (ngrok) |
| ICE failure | Try different network or add TURN server credentials |

## 📄 License
MIT
