import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { DecodedImage } from './DecodedImage';

it('draws the decoded pixels instead of loading the revoked URL again', () => {
  const image = { src: 'blob:revoked', naturalWidth: 4, naturalHeight: 2 } as HTMLImageElement;
  const markup = renderToStaticMarkup(createElement(DecodedImage, { image, alt: 'Original' }));
  expect(markup).toBe('<canvas role="img" aria-label="Original"></canvas>');
});

it('is used wherever a decoded image is shown', () => {
  const files = fs.readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.tsx'));
  const reused = files.filter((file) => {
    const source = fs.readFileSync(path.join('src', file), 'utf8');
    return /\b(?:decodeImage|loadImage)\b/.test(source) && /\bsrc=\{\w+\.src\}/.test(source);
  });
  expect(reused).toEqual([]);
});
