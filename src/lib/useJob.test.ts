import { beforeEach, describe, expect, it, vi } from 'vitest';
import { stopOnCancel, useJob } from './useJob';

const hooks = vi.hoisted(() => ({
  setters: [] as ReturnType<typeof vi.fn>[],
  cleanup: undefined as (() => void) | undefined,
}));

vi.mock('react', () => ({
  useState: (initial: unknown) => {
    const setter = vi.fn();
    hooks.setters.push(setter);
    return [initial, setter];
  },
  useRef: (initial: unknown) => ({ current: initial }),
  useCallback: (callback: unknown) => callback,
  useEffect: (effect: () => () => void) => {
    hooks.cleanup = effect();
  },
}));

beforeEach(() => {
  hooks.setters = [];
  hooks.cleanup = undefined;
});

function deferredBlob() {
  let resolve!: (blob: Blob) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<Blob>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('useJob cancellation', () => {
  it.each([
    ['cancel', (job: ReturnType<typeof useJob>) => job.cancel()],
    ['reset', (job: ReturnType<typeof useJob>) => job.reset()],
    ['unmount', () => hooks.cleanup?.()],
    ['a newer run', (job: ReturnType<typeof useJob>) => void job.run(async () => new Blob())],
  ])('aborts the running job on %s without reporting an error', async (_label, stop) => {
    const job = useJob();
    let signal!: AbortSignal;
    const running = job.run((_progress, jobSignal) => {
      signal = jobSignal;
      return new Promise((_resolve, reject) => jobSignal.addEventListener('abort', () => reject(jobSignal.reason)));
    });
    expect(signal.aborted).toBe(false);
    stop(job);
    await running;
    expect(signal.aborted).toBe(true);
    expect(hooks.setters[0]).not.toHaveBeenCalledWith('error');
  });

  it('turns progress reports into stopping points', () => {
    const controller = new AbortController();
    const report = vi.fn();
    const setProgress = stopOnCancel(report, controller.signal);
    setProgress(0.5);
    controller.abort();
    expect(() => setProgress(0.6)).toThrow(expect.objectContaining({ name: 'AbortError' }));
    expect(report).toHaveBeenCalledTimes(1);
  });
});

describe('useJob asynchronous results', () => {
  it('ignores progress and completion from a reset job', async () => {
    const job = useJob();
    const pending = deferredBlob();
    let reportProgress!: (ratio: number) => void;
    const running = job.run((progress) => {
      reportProgress = progress;
      return pending.promise;
    });
    job.reset();
    hooks.setters.forEach((setter) => setter.mockClear());
    reportProgress(0.8);
    pending.resolve(new Blob(['old pages']));
    await running;
    hooks.setters.forEach((setter) => expect(setter).not.toHaveBeenCalled());
  });

  it('keeps a newer result when the previous run fails later', async () => {
    const job = useJob();
    const old = deferredBlob();
    const running = job.run(() => old.promise);
    const current = new Blob(['current pages']);
    await job.run(async () => current);
    expect(hooks.setters[3]).toHaveBeenLastCalledWith(current);
    hooks.setters.forEach((setter) => setter.mockClear());
    old.reject(new Error('Old job failed'));
    await running;
    hooks.setters.forEach((setter) => expect(setter).not.toHaveBeenCalled());
  });

  it('ignores completion after unmount', async () => {
    const job = useJob();
    const pending = deferredBlob();
    const running = job.run(() => pending.promise);
    hooks.cleanup?.();
    hooks.setters.forEach((setter) => setter.mockClear());
    pending.resolve(new Blob());
    await running;
    hooks.setters.forEach((setter) => expect(setter).not.toHaveBeenCalled());
  });

  it('keeps progress at completion when a queued progress event arrives later', async () => {
    const job = useJob();
    let reportProgress!: (ratio: number) => void;
    await job.run(async (progress) => {
      reportProgress = progress;
      return new Blob();
    });

    reportProgress(0.5);
    expect(hooks.setters[1]).toHaveBeenLastCalledWith(1);
  });
});
