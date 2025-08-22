import React, { useState, useEffect } from 'react';
import { Activity, Clock, Zap, Wifi } from 'lucide-react';

interface MetricsDisplayProps {
  connected: boolean;
}

interface Metrics {
  latency: {
    current: number;
    median: number;
    p95: number;
  };
  fps: number;
  bandwidth: {
    upload: number;
    download: number;
  };
}

const MetricsDisplay: React.FC<MetricsDisplayProps> = ({ connected }) => {
  const [metrics, setMetrics] = useState<Metrics>({
    latency: { current: 0, median: 0, p95: 0 },
    fps: 0,
    bandwidth: { upload: 0, download: 0 }
  });

  useEffect(() => {
    if (!connected) return;

    const updateMetrics = () => {
      // Mock metrics - in real implementation, these would come from MetricsCollector
      setMetrics({
        latency: {
          current: Math.random() * 100 + 20,
          median: Math.random() * 80 + 30,
          p95: Math.random() * 150 + 80
        },
        fps: Math.random() * 5 + 10,
        bandwidth: {
          upload: Math.random() * 500 + 200,
          download: Math.random() * 800 + 400
        }
      });
    };

    const interval = setInterval(updateMetrics, 1000);
    updateMetrics();

    return () => clearInterval(interval);
  }, [connected]);

  const formatBytes = (bytes: number) => {
    return `${(bytes / 1000).toFixed(1)} kbps`;
  };

  const formatLatency = (ms: number) => {
    return `${ms.toFixed(1)}ms`;
  };

  return (
    <div className="bg-white/10 backdrop-blur-sm rounded-lg p-6">
      <h3 className="text-lg font-semibold text-white mb-4 flex items-center">
        <Activity className="w-5 h-5 mr-2" />
        Real-time Metrics
      </h3>
      
      {!connected ? (
        <div className="text-center text-blue-200 py-8">
          <Activity className="w-8 h-8 mx-auto mb-2 opacity-50" />
          <p>Connect to see metrics</p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Latency */}
          <div className="bg-white/10 rounded-lg p-4">
            <div className="flex items-center mb-2">
              <Clock className="w-4 h-4 text-blue-300 mr-2" />
              <span className="text-sm font-medium text-blue-200">Latency</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="text-center">
                <div className="text-white font-mono">{formatLatency(metrics.latency.current)}</div>
                <div className="text-blue-300">Current</div>
              </div>
              <div className="text-center">
                <div className="text-white font-mono">{formatLatency(metrics.latency.median)}</div>
                <div className="text-blue-300">Median</div>
              </div>
              <div className="text-center">
                <div className="text-white font-mono">{formatLatency(metrics.latency.p95)}</div>
                <div className="text-blue-300">P95</div>
              </div>
            </div>
          </div>

          {/* FPS */}
          <div className="bg-white/10 rounded-lg p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <Zap className="w-4 h-4 text-green-300 mr-2" />
                <span className="text-sm font-medium text-blue-200">Processing FPS</span>
              </div>
              <span className="text-white font-mono text-lg">
                {metrics.fps.toFixed(1)}
              </span>
            </div>
          </div>

          {/* Bandwidth */}
          <div className="bg-white/10 rounded-lg p-4">
            <div className="flex items-center mb-2">
              <Wifi className="w-4 h-4 text-purple-300 mr-2" />
              <span className="text-sm font-medium text-blue-200">Bandwidth</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="text-center">
                <div className="text-white font-mono">{formatBytes(metrics.bandwidth.upload)}</div>
                <div className="text-blue-300">Upload</div>
              </div>
              <div className="text-center">
                <div className="text-white font-mono">{formatBytes(metrics.bandwidth.download)}</div>
                <div className="text-blue-300">Download</div>
              </div>
            </div>
          </div>

          {/* Performance Indicator */}
          <div className="bg-white/10 rounded-lg p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-blue-200">Performance</span>
              <div className={`px-2 py-1 rounded text-xs font-medium ${
                metrics.fps > 12 
                  ? 'bg-green-500/20 text-green-300'
                  : metrics.fps > 8
                    ? 'bg-yellow-500/20 text-yellow-300'
                    : 'bg-red-500/20 text-red-300'
              }`}>
                {metrics.fps > 12 ? 'Excellent' : metrics.fps > 8 ? 'Good' : 'Poor'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MetricsDisplay;