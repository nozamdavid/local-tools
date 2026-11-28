import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const match = id.match(/\/src\/locales\/([^/]+)\.ts$/);
          if (!match) return undefined;

          const name = match[1];
          if (['image', 'image-presets', 'interactive-image', 'photo-workspace'].includes(name)) return 'locale-image';
          if (['pdf', 'interactive-pdf'].includes(name)) return 'locale-pdf';
          if (['media', 'interactive-media', 'video-editor', 'timelapse'].includes(name)) return 'locale-video';
          if (['file', 'interactive-icon', 'metadata'].includes(name)) return 'locale-file';
          if (['three-d', 'viewer'].includes(name)) return 'locale-3d';
          return 'locale-shared';
        },
      },
    },
  },
  server: {
    // Allow access through Tailscale Serve (https://<host>.ts.net).
    allowedHosts: ['.ts.net'],
  },
  optimizeDeps: {
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
  },
});
