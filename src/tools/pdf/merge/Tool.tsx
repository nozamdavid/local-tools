import { useEffect, useRef, useState } from 'react';
import { ToolPage } from '../../../components/ToolPage';
import { FileDrop } from '../../../components/FileDrop';
import { ProgressBar } from '../../../components/ProgressBar';
import { Button } from '../../../components/Controls';
import { getToolMeta } from '../../registry';
import { formatBytes } from '../../../lib/format';
import { stopOnCancel, useJob } from '../../../lib/useJob';
import { useI18n } from '../../../lib/i18n';
import { PasswordDialog } from '../../image/_pdf/PasswordDialog';
import { PdfPreview } from '../../image/_pdf/PdfPreview';
import { loadPdfDocument, renderPdfThumbnail } from '../../image/_pdf/pdfRenderer';
import { copyPagesToPdf, expandRange, openPdf, pdfToBlob, PasswordRequiredError, IncorrectPasswordError } from '../_pages/pdfPages';
import styles from './Tool.module.css';
import { describeError } from '../../../lib/errors';

interface Entry {
  id: number;
  file: File;
  pageCount?: number;
  thumb?: string;
  error?: string;
  password?: string;
  passwordReason?: 1 | 2;
  passwordPrompt?: number;
}

let nextId = 1;

export default function MergePdfTool() {
  const { t } = useI18n();
  const meta = getToolMeta('pdf-merge');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [mergedPages, setMergedPages] = useState(0);
  const inspections = useRef(new Map<number, AbortController>());
  const nextPrompt = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const job = useJob();
  const pendingPassword = entries
    .filter((entry) => entry.passwordPrompt !== undefined)
    .sort((a, b) => a.passwordPrompt! - b.passwordPrompt!)[0];

  useEffect(() => {
    const active = inspections.current;
    return () => {
      for (const request of active.values()) request.abort();
      active.clear();
    };
  }, []);

  const patch = (id: number, change: Partial<Entry>) => setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...change } : e)));

  const inspect = async (entry: Entry, password?: string) => {
    inspections.current.get(entry.id)?.abort();
    const request = new AbortController();
    inspections.current.set(entry.id, request);
    const { signal } = request;
    try {
      const { pageCount, bytes } = await openPdf(entry.file, password);
      if (signal.aborted) return;
      patch(entry.id, { pageCount, password, error: undefined, passwordReason: undefined, passwordPrompt: undefined });
      try {
        const doc = await loadPdfDocument(new Blob([bytes as BlobPart], { type: 'application/pdf' }), { signal });
        try {
          const thumb = await renderPdfThumbnail(doc, 1, 120, signal);
          if (!signal.aborted) patch(entry.id, { thumb });
        } finally {
          if (!doc.loadingTask.destroyed) await doc.loadingTask.destroy();
        }
      } catch {
        // a missing preview does not block merging
      }
    } catch (err) {
      if (signal.aborted) return;
      if (err instanceof PasswordRequiredError || err instanceof IncorrectPasswordError) {
        const bad = err instanceof IncorrectPasswordError;
        patch(entry.id, {
          passwordPrompt: entry.passwordPrompt ?? nextPrompt.current++,
          passwordReason: bad ? 2 : 1,
          error: bad ? t('Incorrect password') : t('Password required'),
        });
      } else {
        patch(entry.id, {
          passwordPrompt: undefined,
          passwordReason: undefined,
          error: describeError(err, 'Failed to read the PDF.'),
        });
      }
    } finally {
      if (inspections.current.get(entry.id) === request) inspections.current.delete(entry.id);
    }
  };

  const addFiles = (files: File[]) => {
    const added = files.map<Entry>((file) => ({ id: nextId++, file }));
    if (added.length === 0) return;
    setEntries((prev) => [...prev, ...added]);
    job.reset();
    added.forEach((entry) => void inspect(entry));
  };

  const move = (from: number, to: number) => {
    if (to < 0 || to >= entries.length || from === to) return;
    setEntries((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(from, 1);
      copy.splice(to, 0, item);
      return copy;
    });
  };

  const remove = (id: number) => {
    inspections.current.get(id)?.abort();
    setEntries((prev) => prev.filter((e) => e.id !== id));
  };

  const reset = () => {
    for (const request of inspections.current.values()) request.abort();
    setEntries([]);
    job.reset();
  };

  const running = job.status === 'running';
  const ready = entries.filter((e) => e.pageCount !== undefined && !e.error);
  const hasError = entries.some((e) => e.error);
  const loadingCount = entries.filter((e) => e.pageCount === undefined && !e.error).length;
  const totalPages = ready.reduce((sum, e) => sum + (e.pageCount ?? 0), 0);
  const totalSize = entries.reduce((sum, e) => sum + e.file.size, 0);

  const run = () => {
    job.run(async (progress, signal) => {
      const setProgress = stopOnCancel(progress, signal);
      const { PDFDocument } = await import('pdf-lib');
      const out = await PDFDocument.create();
      for (let i = 0; i < entries.length; i++) {
        setProgress(i / entries.length);
        const { doc, pageCount } = await openPdf(entries[i].file, entries[i].password);
        await copyPagesToPdf(doc, expandRange([1, pageCount]), out);
      }
      setMergedPages(out.getPageCount());
      setProgress(0.95);
      return pdfToBlob(out);
    });
  };

  return (
    <ToolPage title={meta.title} description={meta.description} currentId="pdf-merge">
      {pendingPassword && (
        <PasswordDialog
          key={pendingPassword.id}
          reason={pendingPassword.passwordReason}
          onSubmit={(password) => void inspect(pendingPassword, password)}
          onCancel={() => {
            inspections.current.get(pendingPassword.id)?.abort();
            patch(pendingPassword.id, { passwordPrompt: undefined });
          }}
        />
      )}

      {entries.length === 0 ? (
        <FileDrop
          accept="application/pdf,.pdf"
          multiple
          label={t('Choose PDF files or drag them here')}
          hint={t('Add two or more PDFs, then set their order. Nothing is uploaded.')}
          onFiles={addFiles}
        />
      ) : job.status === 'done' && job.result ? (
        <PdfPreview blob={job.result} filename="merged.pdf" pageCount={mergedPages} originalSize={totalSize} onReset={reset} />
      ) : (
        <div>
          {job.error && <div className="error-banner">{t(job.error)}</div>}

          <div className={styles.header}>
            <div className="meta-chips">
              <span className="meta-chip">
                {t('Files:')} <strong>{entries.length}</strong>
              </span>
              <span className="meta-chip">
                {t('Pages:')} <strong>{totalPages}</strong>
              </span>
              <span className="meta-chip">
                {t('Total size:')} <strong>{formatBytes(totalSize)}</strong>
              </span>
            </div>
            <div className={styles.headerActions}>
              <input
                ref={inputRef}
                type="file"
                accept="application/pdf,.pdf"
                multiple
                style={{ display: 'none' }}
                onChange={(e) => {
                  if (e.target.files) addFiles(Array.from(e.target.files));
                  e.target.value = '';
                }}
              />
              <Button variant="secondary" disabled={running} onClick={() => inputRef.current?.click()}>
                {t('Add more PDFs')}
              </Button>
              <Button variant="secondary" onClick={reset}>
                {t('Clear all')}
              </Button>
            </div>
          </div>

          <p className="field-hint">{t('Drag files or use the arrows to set the order. The first file comes first.')}</p>

          <ol className={styles.list}>
            {entries.map((entry, index) => (
              <li
                key={entry.id}
                className={`${styles.row} ${dragFrom === index ? styles.rowDragging : ''}`}
                draggable={!running}
                onDragStart={() => setDragFrom(index)}
                onDragEnd={() => setDragFrom(null)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragFrom !== null && !running) move(dragFrom, index);
                  setDragFrom(null);
                }}
              >
                <span className={styles.index}>{index + 1}</span>
                <div className={styles.thumb}>{entry.thumb ? <img src={entry.thumb} alt="" draggable={false} /> : <span>📄</span>}</div>
                <div className={styles.info}>
                  <div className={styles.name} title={entry.file.name}>
                    {entry.file.name}
                  </div>
                  <div className={styles.meta}>
                    {formatBytes(entry.file.size)}
                    {entry.pageCount !== undefined &&
                      ` · ${t('{count} {unit}', { count: entry.pageCount, unit: entry.pageCount === 1 ? t('page') : t('pages') })}`}
                    {entry.pageCount === undefined && !entry.error && ` · ${t('reading…')}`}
                  </div>
                  {entry.error && (
                    <div className={styles.rowError}>
                      {entry.error}
                      {entry.passwordReason && (
                        <button
                          type="button"
                          onClick={() => patch(entry.id, { passwordPrompt: nextPrompt.current++, passwordReason: 1 })}
                          style={{
                            marginLeft: '0.6rem',
                            padding: '0.15rem 0.5rem',
                            fontSize: '0.75rem',
                            cursor: 'pointer',
                            borderRadius: '4px',
                            border: '1px solid currentColor',
                            background: 'transparent',
                            color: 'inherit',
                          }}
                        >
                          {t('Unlock')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <div className={styles.controls}>
                  <button
                    type="button"
                    className={styles.iconBtn}
                    disabled={running || index === 0}
                    onClick={() => move(index, index - 1)}
                    aria-label={t('Move {file} up', { file: entry.file.name })}
                    title={t('Move up')}
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    className={styles.iconBtn}
                    disabled={running || index === entries.length - 1}
                    onClick={() => move(index, index + 1)}
                    aria-label={t('Move {file} down', { file: entry.file.name })}
                    title={t('Move down')}
                  >
                    ▼
                  </button>
                  <button
                    type="button"
                    className={`${styles.iconBtn} ${styles.removeBtn}`}
                    disabled={running}
                    onClick={() => remove(entry.id)}
                    aria-label={t('Remove {file}', { file: entry.file.name })}
                    title={t('Remove')}
                  >
                    ✕
                  </button>
                </div>
              </li>
            ))}
          </ol>

          {job.status === 'running' ? (
            <ProgressBar value={job.progress} onCancel={job.cancel} label={t('Merging PDFs…')} />
          ) : (
            <div className="action-buttons" style={{ marginTop: '1.5rem' }}>
              <Button variant="secondary" onClick={reset}>
                {t('Choose different files')}
              </Button>
              <Button variant="primary" onClick={run} disabled={ready.length < 2 || hasError || loadingCount > 0}>
                {t('Merge {count} PDFs', { count: entries.length })}
              </Button>
            </div>
          )}
          {hasError && <p className={styles.rowError}>{t('Remove or unlock the files marked with an error to continue.')}</p>}
        </div>
      )}
    </ToolPage>
  );
}
