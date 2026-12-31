// Reads the sign that a hand makes in each camera picture. It works beside the page, so that
// the slides stay smooth. Pictures are looked at once and never kept.
import { GestureRecognizer } from './vision.mjs';

const at = (name) => new URL(name, import.meta.url).href;
let recognizer;

const ready = GestureRecognizer.createFromOptions(
  { wasmLoaderPath: at('vision_wasm_module_internal.js'), wasmBinaryPath: at('vision_wasm_module_internal.wasm') },
  { baseOptions: { modelAssetPath: at('gesture_recognizer.task'), delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 1 },
).then(
  (made) => {
    recognizer = made;
    postMessage({ type: 'ready' });
  },
  (error) => postMessage({ type: 'failed', message: String(error?.message ?? error) }),
);

onmessage = async ({ data: { picture, time } }) => {
  await ready;
  if (!recognizer) return picture.close();
  const began = performance.now();
  let hand = null;
  try {
    const { gestures, landmarks } = recognizer.recognizeForVideo(picture, time);
    if (landmarks.length > 0) {
      const { categoryName, score } = gestures[0][0];
      const [wrist, knuckle] = [landmarks[0][0], landmarks[0][9]];
      const shape = picture.height / picture.width;
      // Positions and sizes are parts of the picture's width.
      hand = {
        sign: categoryName,
        score,
        x: wrist.x,
        y: wrist.y * shape,
        size: Math.hypot(wrist.x - knuckle.x, (wrist.y - knuckle.y) * shape),
      };
    }
  } finally {
    picture.close();
    postMessage({ type: 'hand', hand, time, took: performance.now() - began });
  }
};
