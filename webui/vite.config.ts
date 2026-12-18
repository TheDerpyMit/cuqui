import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    // The WebUI only ever runs inside Cuqui's Gecko (Firefox 162), so skip
    // transpiling down to Vite's legacy browser baseline.
    target: 'firefox128',
    // Keep one eager stylesheet instead of per-route async CSS: the preload
    // helper waits on injected stylesheet links, which never settle reliably
    // in Gecko chrome documents and leave lazily-rendered pages suspended.
    cssCodeSplit: false,
  },
});
