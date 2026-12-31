import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // Relative paths, so the build works from any folder on a static host.
  base: './',
  // The PowerPoint converter that scripts/dev.mjs starts.
  server: { proxy: { '/api': 'http://127.0.0.1:5174' } },
  build: {
    chunkSizeWarningLimit: 7000,
    rolldownOptions: { input: ['index.html', 'phone.html'] },
  },
  test: { include: ['tests/**/*.test.ts'] },
});
