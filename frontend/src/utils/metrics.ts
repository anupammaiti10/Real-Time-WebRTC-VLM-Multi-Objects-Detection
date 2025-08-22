interface FrameMetrics {
  timestamp: number;
  latency: number;
}

export class MetricsCollector {
  private frameMetrics: FrameMetrics[] = [];
  private lastFrameTime = 0;
  private frameCount = 0;
  private startTime = performance.now();
  private readonly maxStoredFrames = 1000;

  recordFrame(latency: number): void {
    const now = performance.now();

    this.frameMetrics.push({
      timestamp: now,
      latency,
    });

    // Keep only recent frames
    if (this.frameMetrics.length > this.maxStoredFrames) {
      this.frameMetrics = this.frameMetrics.slice(-this.maxStoredFrames);
    }

    this.frameCount++;
    this.lastFrameTime = now;
  }

  getCurrentFPS(): number {
    const now = performance.now();
    const timeWindow = 1000; // 1 second
    const recentFrames = this.frameMetrics.filter(
      (frame) => now - frame.timestamp <= timeWindow
    );

    return recentFrames.length;
  }

  getMetrics(): {
    latency: {
      median: number;
      p95: number;
      average: number;
    };
    fps: {
      current: number;
      average: number;
    };
    totalFrames: number;
    duration: number;
  } {
    if (this.frameMetrics.length === 0) {
      return {
        latency: { median: 0, p95: 0, average: 0 },
        fps: { current: 0, average: 0 },
        totalFrames: 0,
        duration: 0,
      };
    }

    const latencies = this.frameMetrics
      .map((f) => f.latency)
      .sort((a, b) => a - b);
    const medianIndex = Math.floor(latencies.length / 2);
    const p95Index = Math.floor(latencies.length * 0.95);

    const duration = (performance.now() - this.startTime) / 1000;
    const averageFPS = this.frameCount / duration;

    return {
      latency: {
        median: latencies[medianIndex] || 0,
        p95: latencies[p95Index] || 0,
        average:
          latencies.reduce((sum, l) => sum + l, 0) / latencies.length || 0,
      },
      fps: {
        current: this.getCurrentFPS(),
        average: averageFPS,
      },
      totalFrames: this.frameCount,
      duration,
    };
  }

  // Expose total frames for external debug / conditional logging
  getTotalFrames(): number {
    return this.frameCount;
  }
  // ...existing code...
  async getNetworkStats(
    peerConnection: RTCPeerConnection | null
  ): Promise<{ uplinkKbps: number; downlinkKbps: number }> {
    let uplink = 0,
      downlink = 0;
    if (!peerConnection) return { uplinkKbps: 0, downlinkKbps: 0 };
    const stats = await peerConnection.getStats();
    stats.forEach((report) => {
      if (
        report.type === "outbound-rtp" &&
        report.kind === "video" &&
        report.bytesSent
      ) {
        uplink += report.bytesSent;
      }
      if (
        report.type === "inbound-rtp" &&
        report.kind === "video" &&
        report.bytesReceived
      ) {
        downlink += report.bytesReceived;
      }
    });
    // Convert bytes/sec to kbps (assuming 30s run)
    return {
      uplinkKbps: Math.round((uplink * 8) / 1000 / 30),
      downlinkKbps: Math.round((downlink * 8) / 1000 / 30),
    };
  }
  // ...existing code...
  exportMetrics(): string {
    const metrics = this.getMetrics();
    const exportData = {
      timestamp: new Date().toISOString(),
      summary: {
        median_latency_ms: Math.round(metrics.latency.median * 100) / 100,
        p95_latency_ms: Math.round(metrics.latency.p95 * 100) / 100,
        average_fps: Math.round(metrics.fps.average * 100) / 100,
        current_fps: Math.round(metrics.fps.current * 100) / 100,
        total_frames: metrics.totalFrames,
        duration_seconds: Math.round(metrics.duration * 100) / 100,
      },
      raw_data: this.frameMetrics.map((frame) => ({
        timestamp: frame.timestamp,
        latency_ms: Math.round(frame.latency * 100) / 100,
      })),
    };

    return JSON.stringify(exportData, null, 2);
  }

  reset(): void {
    this.frameMetrics = [];
    this.frameCount = 0;
    this.startTime = performance.now();
  }
}
