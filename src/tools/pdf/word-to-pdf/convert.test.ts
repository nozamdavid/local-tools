import { afterEach, describe, expect, it, vi } from 'vitest';
import { addFittedPage } from '../_render/render';
import { rasterize } from '../../_office/renderStage';
import { DEFAULT_PAGE_SETUP } from '../_render/render';
import { wordToPdf } from './convert';

const PAGES = 6;
const live = new Set<object>();
let mostLive = 0;

function fakeCanvas() {
  const size = { width: 0, height: 0 };
  const canvas = {
    getContext: () => ({ fillRect: () => undefined, drawImage: () => undefined }),
    get width() {
      return size.width;
    },
    set width(value: number) {
      size.width = value;
      if (value > 0) live.add(canvas);
      else live.delete(canvas);
      mostLive = Math.max(mostLive, live.size);
    },
    height: 0,
  };
  return canvas as unknown as HTMLCanvasElement;
}

vi.mock('docx-preview', () => ({ renderAsync: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../../_office/prepareDocx', () => ({ prepareDocxBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(0)), DOCX_RENDER_OPTIONS: {} }));
vi.mock('../../_office/renderStage', () => ({
  sanitizeRenderedDom: vi.fn(),
  createStage: () => ({
    stage: { querySelectorAll: (selector: string) => (selector === 'section' ? [{ offsetWidth: 800, scrollHeight: 1000 * PAGES }] : []) },
    dispose: () => undefined,
  }),
  rasterize: vi.fn(async (_section: HTMLElement, width: number) => {
    const canvas = fakeCanvas();
    canvas.width = width * 2;
    return canvas;
  }),
}));
vi.mock('../_render/render', async (original) => ({
  ...(await original<typeof import('../_render/render')>()),
  planSlices: () => Array.from({ length: PAGES }, (_, index) => ({ y: index * 1000, h: 1000 })),
  addFittedPage: vi.fn(async (_pdf: unknown, canvas: HTMLCanvasElement) => {
    canvas.width = 0;
  }),
}));

vi.stubGlobal('getComputedStyle', () => ({ minHeight: '1000px', paddingTop: '0px', paddingBottom: '0px' }));
vi.stubGlobal('document', { createElement: fakeCanvas });

const file = new File([new Uint8Array([0x50, 0x4b, 3, 4])], 'long.docx');

afterEach(() => {
  live.clear();
  mostLive = 0;
  vi.clearAllMocks();
});

describe('wordToPdf with a section of several pages', () => {
  it('releases each page before drawing the next one', async () => {
    const ratios: number[] = [];
    const { pages } = await wordToPdf(file, { ...DEFAULT_PAGE_SETUP, size: 'match' }, (ratio) => ratios.push(ratio));
    expect(pages).toBe(PAGES);
    expect(addFittedPage).toHaveBeenCalledTimes(PAGES);
    // One page canvas and the slice copied onto it.
    expect(mostLive).toBe(2);
    expect(live.size).toBe(0);
    expect(ratios.length).toBeGreaterThan(PAGES);
    expect([...ratios].sort((a, b) => a - b)).toEqual(ratios);
  });

  it('stops between pages when progress reports a cancel', async () => {
    const cancelled = new Error('cancelled');
    const run = wordToPdf(file, DEFAULT_PAGE_SETUP, () => {
      if (vi.mocked(addFittedPage).mock.calls.length === 2) throw cancelled;
    });
    await expect(run).rejects.toBe(cancelled);
    expect(rasterize).toHaveBeenCalledTimes(2);
  });
});
