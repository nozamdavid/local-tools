import React, { useEffect, useRef } from 'react';
import { useFocusFallback } from './useFocusFallback';

interface ResultRegionProps {
  className: string;
  label: string;
  children: React.ReactNode;
}

/** A labelled region that takes focus when it replaces the form, so the finished result is announced. */
export function ResultRegion({ className, label, children }: ResultRegionProps) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusFallback(ref);

  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className={className} ref={ref} tabIndex={-1} role="region" aria-label={label}>
      {children}
    </div>
  );
}
