import { useSyncExternalStore } from 'react';
import { describeError } from './errors';

interface NoticeState {
  message: string;
  tone: 'danger' | 'warning';
}

let current: NoticeState | null = null;
const listeners = new Set<() => void>();

function publish(notice: NoticeState | null) {
  if (notice === current) return;
  current = notice;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Shows translated text in the app-wide notice. Use it for actions, such as copying, that have no error area of their own. */
export function showNotice(message: string, tone: NoticeState['tone'] = 'danger') {
  publish({ message, tone });
}

/** Shows a caught error in the app-wide notice. */
export function notifyError(error: unknown, fallback?: string) {
  console.error(error);
  showNotice(describeError(error, fallback));
}

export function dismissNotice() {
  publish(null);
}

export function useNotice() {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}
