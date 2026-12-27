import { describe, expect, it } from 'vitest';
import { pointInElement } from './regionPoint';

describe('pointInElement', () => {
  // A 1200×800 preview canvas that the page shows at 780×520.
  const rect = { left: 100, top: 50, width: 780, height: 520 };

  it('reaches every edge of a scaled preview', () => {
    expect(pointInElement({ clientX: 100, clientY: 50 }, rect)).toEqual({ x: 0, y: 0 });
    expect(pointInElement({ clientX: 880, clientY: 570 }, rect)).toEqual({ x: 1, y: 1 });
    expect(pointInElement({ clientX: 490, clientY: 310 }, rect)).toEqual({ x: 0.5, y: 0.5 });
  });

  it('stays inside the image when the pointer leaves it', () => {
    expect(pointInElement({ clientX: 0, clientY: 2000 }, rect)).toEqual({ x: 0, y: 1 });
  });
});
