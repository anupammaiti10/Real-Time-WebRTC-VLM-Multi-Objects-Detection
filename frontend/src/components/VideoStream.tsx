import React, { useRef, useEffect, useState } from 'react';
import { Play, Square, AlertCircle, Camera } from 'lucide-react';
import { WebRTCManager } from '../utils/webrtc';
import { ObjectDetector } from '../utils/inference';
import { MetricsCollector } from '../utils/metrics';

interface VideoStreamProps {
  mode: 'viewer' | 'streamer';
  roomId: string;
  inferenceMode: 'wasm' | 'server';
  onConnectionChange: (connected: boolean) => void;
}

interface Detection {
  x: number;
  y: number;
  width: number;
  height: number;
  confidence: number;
  class: string;
}

const VideoStream: React.FC<VideoStreamProps> = ({
  mode,
  roomId,
  inferenceMode,
  onConnectionChange
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const webrtcRef = useRef<WebRTCManager | null>(null);
  const detectorRef = useRef<ObjectDetector | null>(null);
  const metricsRef = useRef<MetricsCollector | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detections, setDetections] = useState<Detection[]>([]);
  const [fps, setFps] = useState(0);
  const [connectionStatus, setConnectionStatus] = useState<string>('Disconnected');

  useEffect(() => {
    initializeComponents();
    return cleanup;
  }, [mode, roomId, inferenceMode]);

  const initializeComponents = async () => {
  try {
    setError(null);
    setConnectionStatus('Connecting...');
    webrtcRef.current = new WebRTCManager();
    webrtcRef.current.onConnectionChange = (connected) => {
      onConnectionChange(connected);
      setConnectionStatus(connected ? 'Connected' : 'Disconnected');
    };
    webrtcRef.current.onStream = handleIncomingStream;
    webrtcRef.current.onError = (err) => {
      setError(err);
      setConnectionStatus('Error');
    };
    metricsRef.current = new MetricsCollector();
    metricsRef.current.reset(); // <-- Add this line
    if (mode === 'viewer') {
      detectorRef.current = new ObjectDetector(inferenceMode);
      await detectorRef.current.initialize();
    }
    await webrtcRef.current.connect(roomId, mode);
  } catch (err) {
    const errorMsg = `Initialization failed: ${err instanceof Error ? err.message : 'Unknown error'}`;
    setError(errorMsg);
    setConnectionStatus('Error');
  }
};

  const handleIncomingStream = (stream: MediaStream) => {
    console.log('Received incoming stream');
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      videoRef.current.onloadedmetadata = () => {
        videoRef.current?.play().catch(console.error);
        if (mode === 'viewer') {
          startDetectionLoop();
        }
      };
    }
  };

  const startStreaming = async () => {
    try {
      setError(null);
      console.log('Starting streaming...');
      
      if (mode === 'streamer') {
        const stream = await webrtcRef.current?.startStreaming();
        
        if (videoRef.current && stream) {
          videoRef.current.srcObject = stream;
          videoRef.current.onloadedmetadata = () => {
            videoRef.current?.play().catch(console.error);
          };
        }
        
        setIsStreaming(true);
        console.log('Streaming started successfully');
      }
    } catch (err) {
      const errorMsg = `Failed to start streaming: ${err instanceof Error ? err.message : 'Unknown error'}`;
      setError(errorMsg);
      console.error('Streaming error:', err);
    }
  };

  const stopStreaming = () => {
    console.log('Stopping streaming...');
    webrtcRef.current?.stopStreaming();
    
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    
    setIsStreaming(false);
  };

  const startDetectionLoop = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }

    const processFrame = async () => {
      if (!videoRef.current || !canvasRef.current || !detectorRef.current || !metricsRef.current) {
        animationFrameRef.current = requestAnimationFrame(processFrame);
        return;
      }

      const video = videoRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      
      if (video.readyState >= 2 && ctx && video.videoWidth > 0 && video.videoHeight > 0) {
        // Set canvas size to match video
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        
        const startTime = performance.now();
        
        try {
          // Run object detection
          const results = await detectorRef.current.detect(video);
          
          const endTime = performance.now();
          const latency = endTime - startTime;
          
          // Update metrics
          metricsRef.current.recordFrame(latency);
          setFps(metricsRef.current.getCurrentFPS());
          
          // Draw video frame
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          
          // Draw bounding boxes
          drawDetections(ctx, results, canvas.width, canvas.height);
          setDetections(results);
          
        } catch (err) {
          console.error('Detection error:', err);
        }
      }
      
      animationFrameRef.current = requestAnimationFrame(processFrame);
    };

    processFrame();
  };

  const drawDetections = (
    ctx: CanvasRenderingContext2D,
    detections: Detection[],
    canvasWidth: number,
    canvasHeight: number
  ) => {
    detections.forEach((detection) => {
      const x = detection.x * canvasWidth;
      const y = detection.y * canvasHeight;
      const width = detection.width * canvasWidth;
      const height = detection.height * canvasHeight;
      
      // Draw bounding box
      ctx.strokeStyle = '#00ff00';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, width, height);
      
      // Draw label background
      const label = `${detection.class} ${(detection.confidence * 100).toFixed(1)}%`;
      ctx.font = 'bold 16px Arial';
      const textMetrics = ctx.measureText(label);
      const textWidth = textMetrics.width;
      const textHeight = 20;
      
      ctx.fillStyle = 'rgba(0, 255, 0, 0.8)';
      ctx.fillRect(x, y - textHeight - 4, textWidth + 8, textHeight + 4);
      
      // Draw label text
      ctx.fillStyle = '#000';
      ctx.fillText(label, x + 4, y - 8);
    });
  };

  const cleanup = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }
    webrtcRef.current?.disconnect();
    detectorRef.current?.cleanup();
  };

    const exportMetrics = async () => {
    if (metricsRef.current && webrtcRef.current) {
      const metricsData = metricsRef.current.exportMetrics();
      const networkStats = await metricsRef.current.getNetworkStats(webrtcRef.current['peerConnection']);
      const combined = JSON.parse(metricsData);
      combined.summary.uplink_kbps = networkStats.uplinkKbps;
      combined.summary.downlink_kbps = networkStats.downlinkKbps;
      const blob = new Blob([JSON.stringify(combined, null, 2)], {
        type: 'application/json'
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'metrics.json';
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  return (
    <div className="bg-white/10 backdrop-blur-sm rounded-lg p-6">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-xl font-semibold text-white">
          {mode === 'viewer' ? 'Video Stream & Detection' : 'Phone Camera'}
        </h2>
        
        <div className="flex items-center space-x-4">
          <div className="text-sm text-blue-200">
            Status: <span className={`font-medium ${
              connectionStatus === 'Connected' ? 'text-green-400' : 
              connectionStatus === 'Error' ? 'text-red-400' : 'text-yellow-400'
            }`}>
              {connectionStatus}
            </span>
          </div>
          
          {mode === 'viewer' && (
            <div className="text-sm text-blue-200">
              FPS: {fps.toFixed(1)} | Objects: {detections.length}
            </div>
          )}
          
          {mode === 'streamer' && (
            <button
              onClick={isStreaming ? stopStreaming : startStreaming}
              className={`flex items-center space-x-2 px-4 py-2 rounded-lg transition-all ${
                isStreaming
                  ? 'bg-red-600 hover:bg-red-700 text-white'
                  : 'bg-green-600 hover:bg-green-700 text-white'
              }`}
            >
              {isStreaming ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{isStreaming ? 'Stop' : 'Start'}</span>
            </button>
          )}
          
          {mode === 'viewer' && (
            <button
              onClick={exportMetrics}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm"
            >
              Export Metrics
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-500/20 border border-red-500/50 rounded-lg flex items-center">
          <AlertCircle className="w-5 h-5 text-red-400 mr-2" />
          <span className="text-red-200">{error}</span>
        </div>
      )}

      <div className="relative">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full rounded-lg bg-black ${mode === 'viewer' ? 'hidden' : 'block'}`}
          style={{ maxHeight: '500px' }}
        />
        
        {mode === 'viewer' && (
          <canvas
            ref={canvasRef}
            className="w-full rounded-lg bg-black"
            style={{ maxHeight: '500px' }}
          />
        )}
        
        {!isStreaming && mode === 'streamer' && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-lg">
            <div className="text-center text-white">
              <Camera className="w-12 h-12 mx-auto mb-2 opacity-50" />
              <p>Tap "Start" to begin streaming</p>
              <p className="text-sm text-blue-200 mt-2">
                Make sure to allow camera permissions
              </p>
            </div>
          </div>
        )}
      </div>
      
      {detections.length > 0 && (
        <div className="mt-4">
          <h3 className="text-sm font-medium text-blue-200 mb-2">Detected Objects:</h3>
          <div className="flex flex-wrap gap-2">
            {detections.map((detection, index) => (
              <span
                key={index}
                className="px-2 py-1 bg-green-500/20 text-green-200 rounded text-xs"
              >
                {detection.class} ({(detection.confidence * 100).toFixed(1)}%)
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default VideoStream;