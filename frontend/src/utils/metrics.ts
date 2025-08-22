interface FrameMetrics {
  timestamp: number;
  latency: number;
}

export class MetricsCollector {
  private frameMetrics: FrameMetrics[] = [];
  private frameCount = 0;
  private startTime = performance.now();
  private readonly maxStoredFrames = 2000;

  // Network sampling
  private lastSampleTime = 0;
  private lastSent = 0;
  private lastRecv = 0;

  recordFrame(latency: number): void {
    const now = performance.now();
    this.frameMetrics.push({ timestamp: now, latency });
    if (this.frameMetrics.length > this.maxStoredFrames) {
      this.frameMetrics.splice(0, this.frameMetrics.length - this.maxStoredFrames);
    }
    this.frameCount++;
  }

  getCurrentFPS(): number {
    const now = performance.now();
    const windowMs = 1000;
    return this.frameMetrics.filter(f => now - f.timestamp <= windowMs).length;
  }

  private percentile(sorted: number[], p: number): number {
    if (!sorted.length) return 0;
    const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
    return sorted[idx];
  }

  getMetrics() {
    if (this.frameMetrics.length === 0) {
      return {
        latency: { median: 0, p95: 0, average: 0 },
        fps: { current: 0, average: 0 },
        totalFrames: 0,
        duration: 0
      };
    }

    const latencies = [...this.frameMetrics.map(f => f.latency)].sort((a, b) => a - b);
    const duration = (performance.now() - this.startTime) / 1000;
    return {
      latency: {
        median: this.percentile(latencies, 0.5),
        p95: this.percentile(latencies, 0.95),
        average: latencies.reduce((s, v) => s + v, 0) / latencies.length
      },
      fps: {
        current: this.getCurrentFPS(),
        average: this.frameCount / duration
      },
      totalFrames: this.frameCount,
      duration
    };
  }

  getTotalFrames(): number {
    return this.frameCount;
  }

  async getNetworkStats(pc: RTCPeerConnection | null): Promise<{ uplinkKbps: number; downlinkKbps: number }> {
    if (!pc) return { uplinkKbps: 0, downlinkKbps: 0 };
    const stats = await pc.getStats();
    let bytesSent = 0;
    let bytesRecv = 0;
    stats.forEach(r => {
      if (r.type === "outbound-rtp" && r.kind === "video" && r.bytesSent) bytesSent += r.bytesSent;
      if (r.type === "inbound-rtp" && r.kind === "video" && r.bytesReceived) bytesRecv += r.bytesReceived;
    });
    const now = performance.now();
    if (this.lastSampleTime === 0) {
      this.lastSampleTime = now;
      this.lastSent = bytesSent;
      this.lastRecv = bytesRecv;
      return { uplinkKbps: 0, downlinkKbps: 0 };
    }
    const dtSec = (now - this.lastSampleTime) / 1000;
    const uplink = dtSec > 0 ? ((bytesSent - this.lastSent) * 8) / 1000 / dtSec : 0;
    const downlink = dtSec > 0 ? ((bytesRecv - this.lastRecv) * 8) / 1000 / dtSec : 0;
    this.lastSampleTime = now;
    this.lastSent = bytesSent;
    this.lastRecv = bytesRecv;
    return { uplinkKbps: Math.max(0, Math.round(uplink)), downlinkKbps: Math.max(0, Math.round(downlink)) };
  }

  exportMetrics(): string {
    const m = this.getMetrics();
    return JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        summary: {
          median_latency_ms: Math.round(m.latency.median * 100) / 100,
            p95_latency_ms: Math.round(m.latency.p95 * 100) / 100,
          average_fps: Math.round(m.fps.average * 100) / 100,
          current_fps: Math.round(m.fps.current * 100) / 100,
          total_frames: m.totalFrames,
          duration_seconds: Math.round(m.duration * 100) / 100
        },
        raw_data: this.frameMetrics.map(f => ({
          timestamp: f.timestamp,
          latency_ms: Math.round(f.latency * 100) / 100
        }))
      },
      null,
      2
    );
  }

  reset(): void {
    this.frameMetrics = [];
    this.frameCount = 0;
    this.startTime = performance.now();
    this.lastSampleTime = 0;
    this.lastSent = 0;
    this.lastRecv = 0;
  }
}