import { useState, useCallback, useRef, useEffect } from 'react';
import { describeError } from './errors';

export type JobStatus = 'idle' | 'running' | 'done' | 'error';

export interface UseJobReturn {
  status: JobStatus;
  progress: number;
  error?: string;
  result?: Blob;
  /** The signal aborts when the job is cancelled, reset, replaced or its page closes. */
  run: (fn: (setProgress: (ratio: number) => void, signal: AbortSignal) => Promise<Blob>) => Promise<void>;
  /** Stops the running job and returns to the state before it started. */
  cancel: () => void;
  reset: () => void;
}

/** Makes each progress report a stopping point, for work that has no abort option of its own. */
export function stopOnCancel(setProgress: (ratio: number) => void, signal: AbortSignal): (ratio: number) => void {
  return (ratio) => {
    signal.throwIfAborted();
    setProgress(ratio);
  };
}

export function useJob(): UseJobReturn {
  const [status, setStatus] = useState<JobStatus>('idle');
  const [progress, setProgressState] = useState<number>(0);
  const [error, setError] = useState<string | undefined>(undefined);
  const [result, setResult] = useState<Blob | undefined>(undefined);
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      generation.current++;
      controller.current?.abort();
    },
    [],
  );

  const setProgress = useCallback((ratio: number) => {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
    setProgressState(clamped);
  }, []);

  const reset = useCallback(() => {
    generation.current++;
    controller.current?.abort();
    setStatus('idle');
    setProgressState(0);
    setError(undefined);
    setResult(undefined);
  }, []);

  const run = useCallback(
    async (fn: (setProgress: (ratio: number) => void, signal: AbortSignal) => Promise<Blob>) => {
      const current = ++generation.current;
      controller.current?.abort();
      const { signal } = (controller.current = new AbortController());
      setStatus('running');
      setProgressState(0);
      setError(undefined);
      setResult(undefined);

      let settled = false;
      try {
        const blob = await fn((ratio) => {
          if (!settled && current === generation.current) setProgress(ratio);
        }, signal);
        if (current !== generation.current) return;
        setResult(blob);
        setProgressState(1);
        setStatus('done');
      } catch (err: unknown) {
        if (current !== generation.current) return;
        const msg = describeError(err);
        setError(msg);
        setStatus('error');
      } finally {
        settled = true;
      }
    },
    [setProgress],
  );

  return {
    status,
    progress,
    error,
    result,
    run,
    cancel: reset,
    reset,
  };
}
