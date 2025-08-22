import _, { useState, useEffect } from 'react';
import { Camera, Monitor, Settings, Activity } from 'lucide-react';
import VideoStream from './components/VideoStream';
import QRCodeGenerator from './components/QRCode';
import MetricsDisplay from './components/MetricsDisplay';
import { generateRoomId } from './utils/helpers';

function App() {
  const [mode, setMode] = useState<'viewer' | 'streamer'>('viewer');
  const [roomId, setRoomId] = useState<string>('');
  const [connected, setConnected] = useState(false);
  const [inferenceMode, setInferenceMode] = useState<'wasm' | 'server'>('wasm');

  useEffect(() => {
    // Check URL parameters
    const urlParams = new URLSearchParams(window.location.search);
    const urlRoomId = urlParams.get('room');
    const urlMode = urlParams.get('mode') as 'viewer' | 'streamer';
    
    if (urlRoomId && urlMode) {
      setRoomId(urlRoomId);
      setMode(urlMode);
      console.log(`URL params detected: room=${urlRoomId}, mode=${urlMode}`);
    } else if (!roomId) {
      setRoomId(generateRoomId());
    }
  }, [roomId]);

  const getStreamUrl = () => {
    const baseUrl = window.location.origin;
    const port = window.location.port ? `:${window.location.port}` : '';
    const fullUrl = `${window.location.protocol}//${window.location.hostname}${port}`;
    return `${fullUrl}?room=${roomId}&mode=streamer`;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-900 via-purple-900 to-indigo-900">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-white mb-2">
            WebRTC Object Detection
          </h1>
          <p className="text-blue-200">
            Real-time multi-object detection via phone camera
          </p>
        </div>

        {/* Mode Selection */}
        <div className="bg-white/10 backdrop-blur-sm rounded-lg p-6 mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold text-white">Configuration</h2>
            <div className="flex items-center space-x-2">
              <Settings className="w-5 h-5 text-blue-300" />
              <select
                value={inferenceMode}
                onChange={(e) => setInferenceMode(e.target.value as 'wasm' | 'server')}
                className="bg-white/20 text-white border border-white/30 rounded px-3 py-1 text-sm"
              >
                <option value="wasm">WASM Mode (Low Resource)</option>
                <option value="server">Server Mode (High Performance)</option>
              </select>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {/* Role Selection */}
            <div>
              <label className="block text-sm font-medium text-blue-200 mb-2">
                Device Role
              </label>
              <div className="flex space-x-4">
                <button
                  onClick={() => setMode('viewer')}
                  className={`flex items-center space-x-2 px-4 py-2 rounded-lg transition-all ${
                    mode === 'viewer'
                      ? 'bg-blue-600 text-white'
                      : 'bg-white/20 text-blue-200 hover:bg-white/30'
                  }`}
                >
                  <Monitor className="w-4 h-4" />
                  <span>Browser (Viewer)</span>
                </button>
                <button
                  onClick={() => setMode('streamer')}
                  className={`flex items-center space-x-2 px-4 py-2 rounded-lg transition-all ${
                    mode === 'streamer'
                      ? 'bg-green-600 text-white'
                      : 'bg-white/20 text-blue-200 hover:bg-white/30'
                  }`}
                >
                  <Camera className="w-4 h-4" />
                  <span>Phone (Streamer)</span>
                </button>
              </div>
            </div>

            {/* Room ID */}
            <div>
              <label className="block text-sm font-medium text-blue-200 mb-2">
                Room ID
              </label>
              <input
                type="text"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                className="w-full bg-white/20 text-white border border-white/30 rounded-lg px-3 py-2"
                placeholder="Enter room ID"
              />
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="grid lg:grid-cols-3 gap-8">
          {/* Video Stream */}
          <div className="lg:col-span-2">
            <VideoStream
              mode={mode}
              roomId={roomId}
              inferenceMode={inferenceMode}
              onConnectionChange={setConnected}
            />
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* QR Code for Phone Connection */}
            {mode === 'viewer' && (
              <div className="bg-white/10 backdrop-blur-sm rounded-lg p-6">
                <h3 className="text-lg font-semibold text-white mb-4 flex items-center">
                  <Camera className="w-5 h-5 mr-2" />
                  Connect Phone
                </h3>
                <QRCodeGenerator url={getStreamUrl()} />
                <div className="mt-4 p-3 bg-white/20 rounded-lg">
                  <p className="text-sm text-blue-200 mb-2">Or open this URL on your phone:</p>
                  <code className="text-xs text-white break-all bg-black/30 p-2 rounded block">
                    {getStreamUrl()}
                  </code>
                </div>
              </div>
            )}

            {/* Connection Status */}
            <div className="bg-white/10 backdrop-blur-sm rounded-lg p-6">
              <h3 className="text-lg font-semibold text-white mb-4 flex items-center">
                <Activity className="w-5 h-5 mr-2" />
                Status
              </h3>
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-blue-200">Connection:</span>
                  <span className={`font-medium ${connected ? 'text-green-400' : 'text-red-400'}`}>
                    {connected ? 'Connected' : 'Disconnected'}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-blue-200">Mode:</span>
                  <span className="font-medium text-white capitalize">{mode}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-blue-200">Inference:</span>
                  <span className="font-medium text-white">{inferenceMode.toUpperCase()}</span>
                </div>
              </div>
            </div>

            {/* Metrics */}
            <MetricsDisplay connected={connected} />
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;