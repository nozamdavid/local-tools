import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import ts from 'typescript';
import type { Plugin } from 'vite';

function singleLocaleCatalogs(): Plugin {
  return {
    name: 'single-locale-catalogs',
    enforce: 'pre',
    transform(_code, id) {
      const match = decodeURIComponent(id).match(/\/src\/locales\/[^/?]+\.ts\?[^]*?locale=(es|it|de|pt|fr)(?:&|$)/);
      if (!match) return undefined;

      const locale = match[1] as 'es' | 'it' | 'de' | 'pt' | 'fr';
      const source = fs.readFileSync(id.split('?', 1)[0], 'utf8');
      const output = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
      }).outputText;
      const module = { exports: {} as { messages?: Record<string, Record<string, string>> } };
      new Function('exports', 'module', output)(module.exports, module);
      const messages = module.exports.messages?.[locale] ?? {};
      return { code: `export const messages = ${JSON.stringify({ [locale]: messages })};`, map: null };
    },
  };
}

function omitCdnLoadedWasm(): Plugin {
  return {
    name: 'omit-cdn-loaded-wasm',
    apply: 'build',
    generateBundle(_options, bundle) {
      for (const fileName of Object.keys(bundle)) {
        if (/^assets\/ort-wasm-simd-threaded.*\.wasm$/.test(fileName)) delete bundle[fileName];
      }
    },
  };
}

export default defineConfig({
  plugins: [singleLocaleCatalogs(), react(), omitCdnLoadedWasm()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const decodedId = decodeURIComponent(id);
          const localeMatch = decodedId.match(/\/src\/locales\/[^/?]+\.ts\?[^]*?locale=(es|it|de|pt|fr)(?:&|$)/);
          const match = decodedId.match(/\/src\/locales\/([^/?]+)\.ts(?:\?[^]*)?$/);
          if (!match) return undefined;

          const name = match[1];
          const locale = localeMatch?.[1] ?? 'shared';
          const family = ['image', 'image-presets', 'interactive-image', 'photo-workspace'].includes(name)
            ? 'image'
            : ['pdf', 'interactive-pdf'].includes(name)
              ? 'pdf'
              : ['media', 'interactive-media', 'video-editor', 'timelapse'].includes(name)
                ? 'video'
                : ['file', 'interactive-icon', 'metadata'].includes(name)
                  ? 'file'
                  : ['three-d', 'viewer'].includes(name)
                    ? '3d'
                    : 'shared';
          return `locale-${locale}-${family}`;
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
