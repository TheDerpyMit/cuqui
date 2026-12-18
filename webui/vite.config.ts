import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    // The WebUI only ever runs inside Cuqui's Gecko (Firefox 162), so skip
    // transpiling down to Vite's legacy browser baseline.
    target: 'firefox128',
  },
});
