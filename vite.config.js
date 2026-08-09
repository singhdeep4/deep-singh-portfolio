import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    headers: {
      // Set to unsafe-none so browser doesn't restrict Cross-Origin window references for Firebase Auth Popup
      'Cross-Origin-Opener-Policy': 'unsafe-none',
      'Cross-Origin-Embedder-Policy': 'unsafe-none',
    },
  },
});
