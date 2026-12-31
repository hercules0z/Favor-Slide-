// Development version: changes to the code show at once. It does not work offline.
import { createServer } from 'vite';
import { startConverter } from './converter.mjs';
import { isAppRunning, openInChrome } from './open.mjs';

const APP = 'http://localhost:5173/';

if (await isAppRunning(APP)) {
  console.log(`\nAlready running. Opening ${APP} in Chrome.\n`);
} else {
  void startConverter(5174);
  const server = await createServer({ server: { port: 5173, strictPort: true } });
  await server.listen();
  console.log(`\nDevelopment version is running at ${APP}. Press Ctrl+C to stop.\n`);
}
openInChrome(APP);
