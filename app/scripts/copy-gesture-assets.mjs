// Hand signs use MediaPipe, which reports to Google how it is used. Nothing may leave this
// laptop, so our copy does not send those reports. The licence, Apache 2.0, allows the change.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const from = new URL('../node_modules/@mediapipe/tasks-vision/', import.meta.url);
const to = new URL('../public/gestures/', import.meta.url);
const REPORTS = 'https://odml.pa.googleapis.com/v1/log';
const SEND = 'flush(t,e){if(this.error)';

export function withoutReports(code) {
  if (code.split(SEND).length !== 2 || code.split(REPORTS).length !== 2) {
    throw new Error('MediaPipe has changed. Find out how it sends its reports before using this version.');
  }
  const quiet = code.replace(SEND, 'flush(t,e){this.j=[];t?.();return;if(this.error)').replace(REPORTS, '');
  return `/* MediaPipe Tasks Vision, Apache License 2.0. Changed for Favor Slides: it sends no reports. */\n${quiet}`;
}

await mkdir(to, { recursive: true });
const code = await readFile(new URL('vision_bundle.mjs', from), 'utf8');
await writeFile(new URL('vision.mjs', to), withoutReports(code).replace(/\n\/\/# sourceMappingURL=.*/, ''));
for (const file of ['vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm']) {
  await copyFile(new URL(`wasm/${file}`, from), new URL(file, to));
}
