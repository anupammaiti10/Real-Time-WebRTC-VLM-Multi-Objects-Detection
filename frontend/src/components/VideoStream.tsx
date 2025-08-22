import React, { useRef, useEffect, useState } from "react";
import { Play, Square, AlertCircle, Camera } from "lucide-react";
import { WebRTCManager } from "../utils/webrtc";
import { ObjectDetector } from "../utils/inference";
import type {  Detection } from "../utils/inference";
import { MetricsCollector } from "../utils/metrics";

interface VideoStreamProps {
  mode: "viewer" | "streamer";
  roomId: string;
  inferenceMode: "wasm" | "server";
  onConnectionChange: (c: boolean) => void;
}

const VideoStream: React.FC<VideoStreamProps> = ({
  mode,
  roomId,
  inferenceMode,
  onConnectionChange,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const webrtcRef = useRef<WebRTCManager | null>(null);
  const detectorRef = useRef<ObjectDetector | null>(null);
  const metricsRef = useRef<MetricsCollector | null>(null);
  const loopRef = useRef<number | null>(null);

  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detections, setDetections] = useState<Detection[]>([]);
  const [fps, setFps] = useState(0);
  const [connectionStatus, setConnectionStatus] = useState("Disconnected");

  useEffect(() => {
    if (!roomId) return;
    init();
    return () => cleanup();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, roomId, inferenceMode]);

  const init = async () => {
    cleanup();
    setError(null);
    setConnectionStatus("Connecting...");
    metricsRef.current = new MetricsCollector();
    webrtcRef.current = new WebRTCManager();
    webrtcRef.current.onConnectionChange = (c) => {
      onConnectionChange(c);
      setConnectionStatus(c ? "Connected" : "Disconnected");
    };
    webrtcRef.current.onError = (e) => {
      setError(e);
      setConnectionStatus("Error");
    };
    webrtcRef.current.onStream = (stream) => {
      if (!videoRef.current) return;
      videoRef.current.srcObject = stream;
      videoRef.current.onloadedmetadata = () => {
        videoRef.current?.play().catch(() => {});
        if (mode === "viewer") startDetectionLoop();
      };
    };

    if (mode === "viewer") {
      detectorRef.current = new ObjectDetector(inferenceMode);
      await detectorRef.current.initialize();
    }

    await webrtcRef.current.connect(roomId, mode);
  };

  const startStreaming = async () => {
    try {
      setError(null);
      const mgr = webrtcRef.current;
      if (!mgr) return;
      const stream = await mgr.startStreaming();
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setIsStreaming(true);
    } catch (e) {
      setError(
        `Start failed: ${e instanceof Error ? e.message : "Unknown error"}`
      );
    }
  };

  const stopStreaming = () => {
    webrtcRef.current?.stopStreaming();
    if (videoRef.current) videoRef.current.srcObject = null;
    setIsStreaming(false);
  };

  const startDetectionLoop = () => {
    if (loopRef.current) cancelAnimationFrame(loopRef.current);
    const run = async () => {
      if (
        !videoRef.current ||
        !canvasRef.current ||
        !detectorRef.current ||
        !metricsRef.current
      ) {
        loopRef.current = requestAnimationFrame(run);
        return;
      }

      const vid = videoRef.current;
      if (
        vid.readyState >= 2 &&
        vid.videoWidth > 0 &&
        vid.videoHeight > 0
      ) {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          canvas.width = vid.videoWidth;
          canvas.height = vid.videoHeight;

            const t0 = performance.now();
          const dets = await detectorRef.current.detect(vid);
          const t1 = performance.now();
          metricsRef.current.recordFrame(t1 - t0);
          setFps(metricsRef.current.getCurrentFPS());

          ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
          drawDetections(ctx, dets, canvas.width, canvas.height);
          setDetections(dets);
        }
      }
      loopRef.current = requestAnimationFrame(run);
    };
    run();
  };

  const drawDetections = (
    ctx: CanvasRenderingContext2D,
    dets: Detection[],
    W: number,
    H: number
  ) => {
    dets.forEach((d) => {
      const x = d.x * W;
      const y = d.y * H;
      const w = d.width * W;
      const h = d.height * H;
      ctx.strokeStyle = "#00ff88";
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, w, h);
      const label = `${d.class} ${(d.confidence * 100).toFixed(1)}%`;
      ctx.font = "bold 14px Arial";
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = "rgba(0,255,136,0.8)";
      ctx.fillRect(x, y - 22, tw + 8, 20);
      ctx.fillStyle = "#000";
      ctx.fillText(label, x + 4, y - 8);
    });
  };

  const exportMetrics = async () => {
    if (!metricsRef.current || !webrtcRef.current) return;
    const json = JSON.parse(metricsRef.current.exportMetrics());
    const net = await metricsRef.current.getNetworkStats(
      webrtcRef.current.peer);
    json.summary.uplink_kbps = net.uplinkKbps;
    json.summary.downlink_kbps = net.downlinkKbps;
    const blob = new Blob([JSON.stringify(json, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "metrics.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const cleanup = () => {
    if (loopRef.current) cancelAnimationFrame(loopRef.current);
    webrtcRef.current?.disconnect();
    detectorRef.current?.cleanup();
    metricsRef.current?.reset();
  };

  return (
    <div className="bg-white/10 backdrop-blur-sm rounded-lg p-6">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-xl font-semibold text-white">
          {mode === "viewer" ? "Video Stream & Detection" : "Phone Camera"}
        </h2>
        <div className="flex items-center space-x-4">
          <div className="text-sm text-blue-200">
            Status:{" "}
            <span
              className={`font-medium ${
                connectionStatus === "Connected"
                  ? "text-green-400"
                  : connectionStatus === "Error"
                  ? "text-red-400"
                  : "text-yellow-400"
              }`}
            >
              {connectionStatus}
            </span>
          </div>
          {mode === "viewer" && (
            <div className="text-sm text-blue-200">
              FPS: {fps.toFixed(1)} | Objects: {detections.length}
            </div>
          )}
          {mode === "streamer" && (
            <button
              onClick={isStreaming ? stopStreaming : startStreaming}
              className={`flex items-center space-x-2 px-4 py-2 rounded-lg ${
                isStreaming
                  ? "bg-red-600 hover:bg-red-700"
                  : "bg-green-600 hover:bg-green-700"
              } text-white`}
            >
              {isStreaming ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{isStreaming ? "Stop" : "Start"}</span>
            </button>
          )}
          {mode === "viewer" && (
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
        <div className="mb-4 p-4 bg-red-500/20 border border-red-500/50 rounded-lg flex items-center text-red-200">
          <AlertCircle className="w-5 h-5 mr-2" />
          {error}
        </div>
      )}

      <div className="relative">
        <video
          ref={videoRef}
            autoPlay
          playsInline
          muted={mode === "streamer"}
          className={`w-full rounded-lg bg-black ${
            mode === "viewer" ? "hidden" : "block"
          }`}
          style={{ maxHeight: "500px" }}
        />
        {mode === "viewer" && (
          <canvas
            ref={canvasRef}
            className="w-full rounded-lg bg-black"
            style={{ maxHeight: "500px" }}
          />
        )}
        {!isStreaming && mode === "streamer" && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-lg text-white">
            <div className="text-center">
              <Camera className="w-12 h-12 mx-auto mb-2 opacity-50" />
              <p>Tap "Start" to begin streaming</p>
              <p className="text-sm text-blue-200 mt-2">
                Allow camera permissions
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default VideoStream;