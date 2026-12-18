
type FrameMessage = { type: "frame"; bitmap: ImageBitmap; at: number };
let depthPipeline: any = null;
let pipelinePromise: Promise<any> | null = null;

async function getPipeline() {
  if (depthPipeline) return depthPipeline;
  if (!pipelinePromise) {
    pipelinePromise = (async () => {
      const moduleUrl = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2";
      const { pipeline } = await import(/* @vite-ignore */ moduleUrl);
      const model = "onnx-community/depth-anything-v2-small";
      const hasWebGPU = typeof navigator !== "undefined" && "gpu" in navigator;
      if (hasWebGPU) {
        try {
          depthPipeline = await pipeline("depth-estimation", model, { device: "webgpu", dtype: "q8" });
          return depthPipeline;
        } catch (error) {
          console.warn("LIVEBOX depth model falling back to WASM:", error);
        }
      }
      depthPipeline = await pipeline("depth-estimation", model, { device: "wasm", dtype: "q8" });
      return depthPipeline;
    })();
  }
  return pipelinePromise;
}

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<FrameMessage>) => void) | null;
  postMessage: (message: unknown, transfer?: Transferable[]) => void;
};

scope.onmessage = async (event) => {
  const message = event.data;
  if (!message || message.type !== "frame") return;
  const { bitmap, at } = message;
  try {
    const width = 320, height = 240;
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("Depth canvas is unavailable");
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.76 });
    const estimator = await getPipeline();
    const result = await estimator(blob);
    const tensor = result.predicted_depth;
    const dims: number[] = tensor.dims;
    const sourceHeight = dims[dims.length - 2];
    const sourceWidth = dims[dims.length - 1];
    const source: Float32Array = tensor.data;
    const outWidth = 64, outHeight = 48;
    const values = new Float32Array(outWidth * outHeight);
    for (let y = 0; y < outHeight; y++) {
      const sy = Math.min(sourceHeight - 1, Math.floor((y + 0.5) * sourceHeight / outHeight));
      for (let x = 0; x < outWidth; x++) {
        const sx = Math.min(sourceWidth - 1, Math.floor((x + 0.5) * sourceWidth / outWidth));
        values[y * outWidth + x] = source[sy * sourceWidth + sx];
      }
    }
    const sorted = Array.from(values).sort((a, b) => a - b);
    const low = sorted[Math.floor(sorted.length * 0.08)] ?? 0;
    const high = sorted[Math.floor(sorted.length * 0.92)] ?? 1;
    const span = Math.max(1e-5, high - low);
    for (let i = 0; i < values.length; i++) {
      values[i] = Math.max(0, Math.min(1, (values[i] - low) / span));
    }
    scope.postMessage({ type: "depth", buffer: values.buffer, width: outWidth, height: outHeight, at }, [values.buffer]);
  } catch (error) {
    try { bitmap.close(); } catch { /* already closed */ }
    scope.postMessage({ type: "error", message: error instanceof Error ? error.message : String(error) });
  }
};
