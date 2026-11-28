import { expect, it, vi } from 'vitest';
import { readAudioDuration } from './timeline';

it('rejects audio reads with the abort reason and still cleans up', async () => {
  const audio = new EventTarget() as EventTarget & {
    onloadedmetadata: (() => void) | null;
    onerror: (() => void) | null;
    preload: string;
    src: string;
    removeAttribute: (name: string) => void;
    load: () => void;
  };
  audio.onloadedmetadata = null;
  audio.onerror = null;
  audio.preload = '';
  audio.src = '';
  audio.removeAttribute = vi.fn();
  audio.load = vi.fn();
  const revokeObjectURL = vi.fn();
  vi.stubGlobal('window', { setTimeout, clearTimeout });
  vi.stubGlobal('document', { createElement: () => audio });
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:audio', revokeObjectURL });

  try {
    const controller = new AbortController();
    const reason = new Error('replacement requested');
    const result = readAudioDuration(new File([], 'audio.mp3'), controller.signal);
    controller.abort(reason);

    await expect(result).rejects.toBe(reason);
    expect(audio.removeAttribute).toHaveBeenCalledWith('src');
    expect(audio.load).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:audio');
  } finally {
    vi.unstubAllGlobals();
  }
});
