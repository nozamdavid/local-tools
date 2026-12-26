import React, { useEffect, useId, useRef, useState } from 'react';
import { Button, Input } from '../../../components/Controls';
import { useFocusFallback } from '../../../components/useFocusFallback';
import { useI18n } from '../../../lib/i18n';
import styles from './PasswordDialog.module.css';

export interface PasswordDialogProps {
  reason?: number; // 1 = NEED_PASSWORD, 2 = INCORRECT_PASSWORD
  onSubmit: (password: string) => void;
  onCancel: () => void;
}

export function PasswordDialog({ reason, onSubmit, onCancel }: PasswordDialogProps) {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const dialogRef = useRef<HTMLDialogElement>(null);
  useFocusFallback(dialogRef);
  const titleId = useId();
  const reasonId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    // Closing before React removes the element lets the browser give focus back.
    return () => dialog.close();
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password) onSubmit(password);
  };

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={reasonId}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id={titleId} className={styles.title}>
        {t('Password-protected PDF')}
      </h2>
      <p id={reasonId} className={styles.reason} role={reason === 2 ? 'alert' : undefined}>
        {reason === 2 ? t('Incorrect password. Please try again.') : t('This PDF requires a password to open. Enter the password below.')}
      </p>
      <form onSubmit={handleSubmit}>
        <Input
          type="password"
          autoComplete="off"
          aria-label={t('Enter password')}
          aria-invalid={reason === 2}
          placeholder={t('Enter password')}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoFocus
        />
        <div className={styles.actions}>
          <Button type="button" variant="secondary" onClick={onCancel}>
            {t('Cancel')}
          </Button>
          <Button type="submit" variant="primary" disabled={!password}>
            {t('Unlock PDF')}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
