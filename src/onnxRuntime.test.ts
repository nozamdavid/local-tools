import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { expect, it } from 'vitest';
import { CDN_LOADED_WASM } from '../vite.config';

const transformers = fs.realpathSync('node_modules/@huggingface/transformers');
const runtime = path.resolve(createRequire(path.join(transformers, 'package.json')).resolve('onnxruntime-web'), '../..');

it('omits only WASM that Transformers.js loads from jsDelivr at the installed version', () => {
  const bundle = fs.readFileSync(path.join(transformers, 'dist/transformers.web.js'), 'utf8');
  expect(bundle).toContain('https://cdn.jsdelivr.net/npm/onnxruntime-web@${ONNX_ENV.versions.web}/dist/');

  const { version } = JSON.parse(fs.readFileSync(path.join(runtime, 'package.json'), 'utf8')) as { version: string };
  const { dependencies } = JSON.parse(fs.readFileSync(path.join(transformers, 'package.json'), 'utf8')) as {
    dependencies: Record<string, string>;
  };
  expect(version).toBe(dependencies['onnxruntime-web']);

  const wasm = fs.readdirSync(path.join(runtime, 'dist')).filter((name) => name.endsWith('.wasm'));
  expect(wasm.length).toBeGreaterThan(0);
  expect(wasm.filter((name) => !CDN_LOADED_WASM.test(`assets/${name}`))).toEqual([]);
});
