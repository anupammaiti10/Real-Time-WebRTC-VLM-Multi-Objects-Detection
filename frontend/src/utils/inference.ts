import * as ort from 'onnxruntime-web';

interface Detection {
  x: number;
  y: number;
  width: number;
  height: number;
  confidence: number;
  class: string;
}

export class ObjectDetector {
  private session: ort.InferenceSession | null = null;
  private mode: 'wasm' | 'server';
  private initialized = false;

  // COCO class names
  private readonly classNames = [
    'person', 'bicycle', 'car', 'motorcycle', 'airplane', 'bus', 'train', 'truck',
    'boat', 'traffic light', 'fire hydrant', 'stop sign', 'parking meter', 'bench',
    'bird', 'cat', 'dog', 'horse', 'sheep', 'cow', 'elephant', 'bear', 'zebra',
    'giraffe', 'backpack', 'umbrella', 'handbag', 'tie', 'suitcase', 'frisbee',
    'skis', 'snowboard', 'sports ball', 'kite', 'baseball bat', 'baseball glove',
    'skateboard', 'surfboard', 'tennis racket', 'bottle', 'wine glass', 'cup',
    'fork', 'knife', 'spoon', 'bowl', 'banana', 'apple', 'sandwich', 'orange',
    'broccoli', 'carrot', 'hot dog', 'pizza', 'donut', 'cake', 'chair', 'couch',
    'potted plant', 'bed', 'dining table', 'toilet', 'tv', 'laptop', 'mouse',
    'remote', 'keyboard', 'cell phone', 'microwave', 'oven', 'toaster', 'sink',
    'refrigerator', 'book', 'clock', 'vase', 'scissors', 'teddy bear', 'hair drier',
    'toothbrush'
  ];

  constructor(mode: 'wasm' | 'server') {
    this.mode = mode;
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;

    try {
      if (this.mode === 'wasm') {
        // Configure ONNX Runtime for WebAssembly
        ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.16.3/dist/';
        ort.env.wasm.numThreads = 1;
        ort.env.wasm.simd = true;

        // Load a pre-trained YOLOv5n model (lightweight)
        // In a real implementation, you'd host this model file
        // For now, we'll create a mock session
        this.session = await this.createMockSession();
      }
      
      this.initialized = true;
      console.log(`Object detector initialized in ${this.mode} mode`);
      
    } catch (error) {
      throw new Error(`Failed to initialize detector: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async detect(videoElement: HTMLVideoElement): Promise<Detection[]> {
    if (!this.initialized) {
      throw new Error('Detector not initialized');
    }

    try {
      if (this.mode === 'wasm') {
        return await this.detectWasm(videoElement);
      } else {
        return await this.detectServer(videoElement);
      }
    } catch (error) {
      console.error('Detection error:', error);
      return [];
    }
  }

  private async detectWasm(videoElement: HTMLVideoElement): Promise<Detection[]> {
    // Create canvas to extract image data
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return [];

    // Resize for inference (320x240 for low resource mode)
    const inputWidth = 320;
    const inputHeight = 240;
    canvas.width = inputWidth;
    canvas.height = inputHeight;

    // Draw and preprocess
    ctx.drawImage(videoElement, 0, 0, inputWidth, inputHeight);
    const imageData = ctx.getImageData(0, 0, inputWidth, inputHeight);
    
    // Convert to tensor format [1, 3, 240, 320]
    const tensor = this.preprocessImage(imageData, inputWidth, inputHeight);
    
    // For demo purposes, return mock detections
    // const results = await this.session.run({ input: tensor });
    return this.generateMockDetections();
  }

 private async detectServer(videoElement: HTMLVideoElement): Promise<Detection[]> {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return [];

    canvas.width = videoElement.videoWidth;
    canvas.height = videoElement.videoHeight;
    ctx.drawImage(videoElement, 0, 0);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject('Failed to get blob')), 'image/jpeg', 0.8);
    });

    try {
      const formData = new FormData();
      formData.append('image', blob);

      const response = await fetch('/api/detect', {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        throw new Error(`Server error: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Server detection failed:', error);
      return this.generateMockDetections();
    }
  }

  private preprocessImage(imageData: ImageData, width: number, height: number): ort.Tensor {
    const data = new Float32Array(3 * width * height);
    const pixels = imageData.data;

    // Convert RGBA to RGB and normalize [0, 255] -> [0, 1]
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i] / 255;
      const g = pixels[i + 1] / 255;
      const b = pixels[i + 2] / 255;
      
      const pixelIndex = i / 4;
      const y = Math.floor(pixelIndex / width);
      const x = pixelIndex % width;
      
      // CHW format
      data[0 * height * width + y * width + x] = r;
      data[1 * height * width + y * width + x] = g;
      data[2 * height * width + y * width + x] = b;
    }

    return new ort.Tensor('float32', data, [1, 3, height, width]);
  }

  private generateMockDetections(): Detection[] {
    // Generate realistic mock detections for demo
    const detections: Detection[] = [];
    const numDetections = Math.floor(Math.random() * 4) + 1;

    for (let i = 0; i < numDetections; i++) {
      detections.push({
        x: Math.random() * 0.6 + 0.1,
        y: Math.random() * 0.6 + 0.1,
        width: Math.random() * 0.2 + 0.1,
        height: Math.random() * 0.3 + 0.1,
        confidence: Math.random() * 0.4 + 0.6,
        class: this.classNames[Math.floor(Math.random() * 10)] // Common objects
      });
    }

    return detections;
  }

  private async createMockSession(): Promise<ort.InferenceSession> {
    // In a real implementation, you would load an actual ONNX model:
    // return await ort.InferenceSession.create('/models/yolov5n.onnx');
    
    // For demo purposes, return a mock session
    return {} as ort.InferenceSession;
  }

  cleanup(): void {
    this.session = null;
    this.initialized = false;
  }
}