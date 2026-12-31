// Reads the sign that a hand makes in each camera picture. It works beside the page, so that
// the slides stay smooth. Pictures are looked at once and never kept.
import { readShape } from './shape.js';
import { GestureRecognizer } from './vision.mjs';

const at = (name) => new URL(name, import.meta.url).href;
let recognizer;
const small = new OffscreenCanvas(16, 12).getContext('2d', { willReadFrequently: true });

const ready = GestureRecognizer.createFromOptions(
  { wasmLoaderPath: at('vision_wasm_module_internal.js'), wasmBinaryPath: at('vision_wasm_module_internal.wasm') },
  { baseOptions: { modelAssetPath: at('gesture_recognizer.task'), delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: 0.3, minHandPresenceConfidence: 0.3 },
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
  let light = 255;
  try {
    light = lightOf(picture);
    const { gestures, landmarks } = recognizer.recognizeForVideo(picture, time);
    if (landmarks.length > 0) {
      const { categoryName, score } = gestures[0][0];
      const [wrist, knuckle] = [landmarks[0][0], landmarks[0][9]];
      const shape = picture.height / picture.width;
      // Positions and sizes are parts of the picture's width.
      const isSure = categoryName !== 'None' && score >= 0.5;
      const seen = isSure ? null : readShape(landmarks[0].map(({ x, y }) => ({ x, y: y * shape })));
      hand = {
        sign: seen ?? categoryName,
        score: seen ? 1 : score,
        x: wrist.x,
        y: wrist.y * shape,
        size: Math.hypot(wrist.x - knuckle.x, (wrist.y - knuckle.y) * shape),
      };
    }
  } finally {
    picture.close();
    postMessage({ type: 'hand', hand, light, time, took: performance.now() - began });
  }
};

/** From 0, black, to 255, white. */
function lightOf(picture) {
  small.drawImage(picture, 0, 0, 16, 12);
  const { data } = small.getImageData(0, 0, 16, 12);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
  return sum / (data.length / 4) / 3;
}
