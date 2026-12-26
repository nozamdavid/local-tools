import { X } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { formatNumber } from '../lib/format';
import { Button } from './Controls';

export interface ProgressBarProps {
  value: number; // 0 to 1
  label?: string;
  valueText?: string;
  /** Unknown duration: shows a moving bar instead of a percentage */
  indeterminate?: boolean;
  /** Shows a Cancel button that stops the work. */
  onCancel?: () => void;
}

export function ProgressBar({ value, label, valueText, indeterminate = false, onCancel }: ProgressBarProps) {
  const { t } = useI18n();
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const percent = Math.round(clamped * 100);
  const text = t(label || 'Processing…');
  const progressText = valueText ?? `${formatNumber(percent)}%`;

  return (
    <div className="progress-bar-container">
      <div className="progress-header">
        {/* Only the label is a live region: it announces each new stage once, while the percentage stays out of the speech queue. */}
        <span role="status">
          <span className="spinner" aria-hidden="true" />
          {text}
        </span>
        {!indeterminate && (
          <span className="progress-percent" aria-hidden="true">
            {progressText}
          </span>
        )}
      </div>
      <div
        className="progress-track"
        role="progressbar"
        aria-label={text}
        aria-valuenow={indeterminate ? undefined : percent}
        aria-valuetext={indeterminate ? t('In progress') : progressText}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className={`progress-fill ${indeterminate ? 'progress-fill-indeterminate' : ''}`} style={{ width: `${percent}%` }} />
      </div>
      {onCancel && (
        <div className="progress-actions">
          <Button variant="secondary" size="sm" icon={<X />} onClick={onCancel}>
            {t('Cancel')}
          </Button>
        </div>
      )}
    </div>
  );
}
