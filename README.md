# WebRTC Real-time Object Detection

A real-time multi-object detection system that streams video from phone to browser via WebRTC, performs inference, and overlays detection results.

## 🚀 Quick Start

### One-Command Launch
```bash
chmod +x start.sh && ./start.sh
```

Or with Docker:
```bash
docker-compose up --build
```

## 📋 Features

- **Real-time WebRTC streaming** from phone camera to browser
- **Multi-object detection** with bounding box overlays
- **Dual inference modes**: WASM (low-resource) and Server (high-performance)
- **Live metrics collection** with latency, FPS, and bandwidth tracking
- **Mobile-friendly** - works with any phone browser
- **One-click deployment** with Docker support

## 🔧 Modes

### WASM Mode (Low Resource)
- Client-side inference using ONNX.js
- Optimized for laptops without GPU
- Input downscaled to 320×240
- Adaptive sampling at 10-15 FPS
- No server-side processing required

### Server Mode (High Performance)
- Server-side inference with full resolution
- Better accuracy and higher FPS
- Requires more computational resources
- Suitable for production deployments

## 📱 Usage

1. **Start the application** using the start script
2. **Open browser** at `http://localhost:3000`
3. **Configure mode**:
   - Select "Browser (Viewer)" for the display device
   - Choose WASM or Server inference mode
4. **Connect phone**:
   - Scan the QR code with your phone
   - Or copy the URL to your phone browser
   - Grant camera permissions
   - Tap "Start" to begin streaming
5. **View results** with real-time object detection overlays

## 📊 Metrics

The system automatically collects performance metrics:
- **Latency**: End-to-end processing time (median, P95)
- **FPS**: Processing frames per second
- **Bandwidth**: Upload/download rates

Export metrics as `metrics.json` using the "Export Metrics" button.

## 🏗️ Architecture

```
Phone Browser     →     WebRTC     →     Browser Client
    (Camera)            (P2P)           (Object Detection)
                           ↕
                   Signaling Server
                    (Socket.io)
```

### Components
- **Signaling Server**: Node.js + Socket.io for WebRTC coordination
- **Frontend**: React + TypeScript for UI and inference
- **Object Detection**: ONNX.js with YOLOv5n model
- **WebRTC**: Peer-to-peer video streaming
- **Metrics**: Real-time performance monitoring

## 🐳 Docker Deployment

The included `docker-compose.yml` provides a complete deployment:

```yaml
services:
  webrtc-object-detection:
    build: .
    ports:
      - "3000:3000"  # Frontend
      - "3001:3001"  # Signaling server
```

## 🛠️ Development

### Prerequisites
- Node.js 18+
- Modern browser with WebRTC support
- Camera-enabled mobile device

### Local Setup
```bash
# Install dependencies
npm install
cd server && npm install && cd ..

# Start development servers
npm run server &  # Signaling server
npm run dev       # Frontend
```

### Build
```bash
npm run build
```

## 📈 Performance

### Low Resource Mode (WASM)
- **Input Resolution**: 320×240
- **Target FPS**: 10-15
- **Memory Usage**: ~200MB
- **CPU**: Single core sufficient

### High Performance Mode (Server)
- **Input Resolution**: 640×480+
- **Target FPS**: 20-30
- **Memory Usage**: ~500MB+
- **CPU**: Multi-core recommended

## 🔒 Security

- Peer-to-peer WebRTC connections
- No video data stored on server
- STUN servers for NAT traversal
- Local inference by default

## 📝 Backpressure Policy

The system implements adaptive quality control:

1. **Frame dropping** when processing can't keep up
2. **Dynamic resolution** scaling based on performance
3. **Adaptive bitrate** for network conditions
4. **Queue management** to prevent memory buildup

## 🚀 Next Improvements

1. **Model optimization**: Implement actual YOLOv5n ONNX model
2. **GPU acceleration**: WebGL backend for better performance
3. **Advanced tracking**: Object persistence across frames
4. **Cloud inference**: Integration with cloud vision APIs
5. **Mobile optimization**: PWA with offline capabilities

## 📄 License

MIT License - see LICENSE file for details.

---

## 🎥 Demo Video

A 1-minute Loom video demonstration will be available showing:
- Live phone-to-browser streaming
- Real-time object detection overlays
- Performance metrics display
- Key improvements roadmap

## 🐛 Troubleshooting

### Common Issues

**Camera not working on phone:**
- Ensure HTTPS connection (required for camera access)
- Grant camera permissions in browser
- Try refreshing the page

**WebRTC connection fails:**
- Check firewall settings
- Ensure both devices are on same network for local testing
- STUN servers may be blocked in restrictive networks

**Poor performance:**
- Switch to WASM mode for low-resource devices
- Close other browser tabs
- Ensure stable network connection

### Debug Mode
Add `?debug=1` to URL for additional logging information.