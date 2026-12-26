import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // A cached module keeps its old import.meta.glob list, so new locale catalogs would go unseen.
    fsModuleCache: false,
    include: ['src/**/*.test.ts'],
    exclude: ['dist/**', 'node_modules/**'],
  },
});
