/* Speech to text in the browser (Whisper, via Transformers.js) — Practice with Sharaf
 * Runs as a module Web Worker, so the page stays responsive while it works.
 * The model is downloaded once (from Hugging Face) and kept by the browser; the sound never leaves the computer.
 *
 * in:  { audio: Float32Array (16 kHz mono), language: 'english' | 'spanish' }
 * out: { type: 'load', file, progress }      while the model downloads (progress 0–100)
 *      { type: 'run' }                       the model is ready and is writing
 *      { type: 'done', chunks: [{ timestamp: [start, end], text }] }
 *      { type: 'error', message }
 */
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.3.3';

env.allowLocalModels = false; // models come from Hugging Face, and the browser keeps them

const MODEL = 'onnx-community/whisper-base'; // multilingual, about 80 MB
let asr = null;

async function load() {
  if (asr) return asr;
  asr = await pipeline('automatic-speech-recognition', MODEL, {
    dtype: 'q8',
    device: 'wasm',
    progress_callback: (p) => {
      if (p.status === 'progress') self.postMessage({ type: 'load', file: p.file, progress: p.progress || 0, loaded: p.loaded || 0, total: p.total || 0 });
    }
  });
  return asr;
}

self.onmessage = async (e) => {
  const { audio, language } = e.data || {};
  try {
    const run = await load();
    self.postMessage({ type: 'run' });
    const out = await run(audio, { language, task: 'transcribe', return_timestamps: true, chunk_length_s: 30, stride_length_s: 5 });
    self.postMessage({ type: 'done', chunks: (out && out.chunks) || [], text: (out && out.text) || '' });
  } catch (err) {
    self.postMessage({ type: 'error', message: String((err && err.message) || err) });
  }
};
