import * as ort from "onnxruntime-web";

export interface Detection {
  x: number;
  y: number;
  width: number;
  height: number;
  confidence: number;
  class: string;
}

export class ObjectDetector {
  private session: ort.InferenceSession | null = null;
  private initialized = false;
  constructor(private mode: "wasm" | "server") {}

  private readonly classNames = [
    "person","bicycle","car","motorcycle","airplane","bus","train","truck",
    "boat","traffic light","fire hydrant","stop sign","parking meter","bench",
    "bird","cat","dog","horse","sheep","cow"
  ];

  async initialize(): Promise<void> {
    if (this.initialized) return;
    if (this.mode === "wasm") {
      ort.env.wasm.wasmPaths =
        "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.16.3/dist/";
      ort.env.wasm.simd = true;
      ort.env.wasm.numThreads = 1;
      // Mock session (replace with real model load for production)
      this.session = ({} as unknown) as ort.InferenceSession;
    }
    this.initialized = true;
    console.log(`Object detector initialized in ${this.mode} mode`);
  }

  async detect(video: HTMLVideoElement): Promise<Detection[]> {
    if (!this.initialized) throw new Error("Detector not initialized");
    if (this.mode === "server") return this.detectServer(video);
    return this.detectWasm(video);
  }

  private async detectWasm(video: HTMLVideoElement): Promise<Detection[]> {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return [];
    const W = 320,
      H = 240;
    canvas.width = W;
    canvas.height = H;
    ctx.drawImage(video, 0, 0, W, H);
    // Pretend inference -> mock detections
    return this.generateMockDetections();
  }

  private async detectServer(video: HTMLVideoElement): Promise<Detection[]> {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return [];
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0);
    const blob: Blob = await new Promise((res, rej) =>
      canvas.toBlob((b) => (b ? res(b) : rej("blob fail")), "image/jpeg", 0.8)
    );
    try {
      const fd = new FormData();
      fd.append("image", blob);
      const r = await fetch("/api/detect", { method: "POST", body: fd });
      if (!r.ok) throw new Error(`Server error ${r.status}`);
      return (await r.json()) as Detection[];
    } catch {
      return this.generateMockDetections();
    }
  }

  private generateMockDetections(): Detection[] {
    const out: Detection[] = [];
    const n = Math.floor(Math.random() * 3) + 1;
    for (let i = 0; i < n; i++) {
      out.push({
        x: Math.random() * 0.6 + 0.1,
        y: Math.random() * 0.6 + 0.1,
        width: Math.random() * 0.2 + 0.1,
        height: Math.random() * 0.25 + 0.1,
        confidence: Math.random() * 0.3 + 0.7,
        class: this.classNames[Math.floor(Math.random() * this.classNames.length)],
      });
    }
    return out;
  }

  cleanup() {
    this.session = null;
    this.initialized = false;
  }
}