import { useState, useRef } from 'react';
import { ToolPage } from '../../components/ToolPage';
import { FileDrop } from '../../components/FileDrop';
import { Button } from '../../components/Controls';
import { ProgressBar } from '../../components/ProgressBar';
import { getToolMeta } from '../registry';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/format';
import { translateMessage, useI18n } from '../../lib/i18n';
import { diagnoseVideoFile, type VideoHealthReport } from '../_file-utility/video';
import styles from './Tool.module.css';
import { describeError } from '../../lib/errors';

export default function VideoHealthTool() {
  const { t } = useI18n();
  const meta = getToolMeta('video-health');
  const title = meta.title !== 'video-health' ? meta.title : t('Video Health Inspector');
  const description =
    meta.description ||
    t('Inspect MP4/MOV, MKV/WebM, and AVI video containers for truncation, missing headers, and corruption without uploading.');

  const requestRef = useRef(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [report, setReport] = useState<VideoHealthReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = async (files: File[]) => {
    if (files.length === 0) return;
    const file = files[0];
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);
    setReport(null);

    try {
      const result = await diagnoseVideoFile(file);
      if (request === requestRef.current) setReport(result);
    } catch (err: unknown) {
      if (request === requestRef.current) setError(describeError(err, 'Failed to inspect video file'));
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  };

  const handleDownloadJson = () => {
    if (!report) return;
    const blob = new Blob([report.diagnosticJson], { type: 'application/json' });
    downloadBlob(blob, `${report.fileName}-health-report.json`);
  };

  const handleDownloadTxt = () => {
    if (!report) return;
    const blob = new Blob([report.diagnosticTxt], { type: 'text/plain;charset=utf-8' });
    downloadBlob(blob, `${report.fileName}-health-report.txt`);
  };

  const getStatusBadge = () => {
    if (!report) return null;
    switch (report.status) {
      case 'healthy':
        return <span className={styles.badgeHealthy}>✓ {t('Container Healthy')}</span>;
      case 'corrupted':
        return <span className={styles.badgeCorrupted}>✗ {t('Corrupted / Truncated')}</span>;
      case 'codec-unsupported':
        return <span className={styles.badgeCodec}>⚠️ {t('Codec Unsupported in Browser')}</span>;
      case 'unknown-format':
      default:
        return <span className={styles.badgeUnknown}>? {t('Unknown Format')}</span>;
    }
  };

  const getStatusCardClass = () => {
    if (!report) return styles.statusCard;
    switch (report.status) {
      case 'healthy':
        return `${styles.statusCard} ${styles.statusHealthy}`;
      case 'corrupted':
        return `${styles.statusCard} ${styles.statusCorrupted}`;
      case 'codec-unsupported':
        return `${styles.statusCard} ${styles.statusCodecUnsupported}`;
      case 'unknown-format':
      default:
        return `${styles.statusCard} ${styles.statusUnknown}`;
    }
  };

  return (
    <ToolPage title={title} description={description} currentId="video-health">
      <div className={styles.container}>
        <FileDrop
          accept="video/*,.mp4,.mov,.m4v,.webm,.mkv,.avi"
          multiple={false}
          label={t('Select or drop a video file to inspect')}
          hint={t('Inspects container box/atom boundaries, headers, and declared sizes locally. No data leaves your machine.')}
          onFiles={handleFiles}
        />

        {loading && (
          <div>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
              {t('Inspecting container structures and testing playability...')}
            </p>
            <ProgressBar value={0.5} />
          </div>
        )}

        {error && (
          <div className={styles.issuesList}>
            <div className={styles.issueItem}>
              <span>❌</span>
              <span>{translateMessage(error)}</span>
            </div>
          </div>
        )}

        {report && (
          <div className={getStatusCardClass()}>
            <div className={styles.statusTitleRow}>
              <div className={styles.statusHeader}>
                <span className={styles.statusIcon}>
                  {report.status === 'healthy' && '🟢'}
                  {report.status === 'corrupted' && '🔴'}
                  {report.status === 'codec-unsupported' && '🟡'}
                  {report.status === 'unknown-format' && '⚪'}
                </span>
                <div>
                  <h2 className={styles.statusTitle}>{translateMessage(report.statusMessage)}</h2>
                  <p className={styles.statusSubtitle}>{report.fileName}</p>
                </div>
              </div>
              <div>{getStatusBadge()}</div>
            </div>

            <div className={styles.gridStats}>
              <div className={styles.statItem}>
                <div className={styles.statLabel}>{t('Container Type')}</div>
                <div className={styles.statVal}>{report.containerType.toUpperCase()}</div>
              </div>
              <div className={styles.statItem}>
                <div className={styles.statLabel}>{t('File Size')}</div>
                <div className={styles.statVal}>{formatBytes(report.fileSize)}</div>
              </div>
              <div className={styles.statItem}>
                <div className={styles.statLabel}>{t('Browser Playable')}</div>
                <div className={styles.statVal}>
                  {report.playableInBrowser ? (
                    <span style={{ color: 'var(--success)' }}>{t('Yes')}</span>
                  ) : (
                    <span style={{ color: 'var(--danger)' }}>{t('No')}</span>
                  )}
                </div>
              </div>
              {report.duration && (
                <div className={styles.statItem}>
                  <div className={styles.statLabel}>{t('Duration')}</div>
                  <div className={styles.statVal}>{report.duration.toFixed(2)}s</div>
                </div>
              )}
              {report.videoWidth && report.videoHeight && (
                <div className={styles.statItem}>
                  <div className={styles.statLabel}>{t('Resolution')}</div>
                  <div className={styles.statVal}>
                    {report.videoWidth} x {report.videoHeight}
                  </div>
                </div>
              )}
            </div>

            {/* Issues Found */}
            {report.issues.length > 0 && (
              <div style={{ marginTop: '0.75rem' }}>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--danger)', margin: '0 0 0.5rem 0' }}>
                  {t('Critical Container Issues ({count})', { count: report.issues.length })}
                </h3>
                <div className={styles.issuesList}>
                  {report.issues.map((issue, idx) => (
                    <div key={idx} className={styles.issueItem}>
                      <span>⚠️</span>
                      <span>{translateMessage(issue)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Warnings */}
            {report.warnings.length > 0 && (
              <div style={{ marginTop: '0.75rem' }}>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--warning)', margin: '0 0 0.5rem 0' }}>
                  {t('Warnings ({count})', { count: report.warnings.length })}
                </h3>
                <div className={styles.issuesList}>
                  {report.warnings.map((warn, idx) => (
                    <div key={idx} className={styles.warningItem}>
                      <span>ℹ️</span>
                      <span>{translateMessage(warn)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Atom / Box Table */}
            {report.atoms.length > 0 && (
              <div style={{ marginTop: '1rem' }}>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 600, margin: '0 0 0.5rem 0' }}>
                  {t('Scanned Atoms / Elements ({count})', { count: report.atoms.length })}
                </h3>
                <div className={styles.tableWrapper}>
                  <table className={styles.atomTable}>
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>{t('Type / Identifier')}</th>
                        <th>{t('Byte Offset')}</th>
                        <th>{t('Size (Bytes)')}</th>
                        <th>{t('Header Size')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.atoms.slice(0, 50).map((atom, idx) => (
                        <tr key={idx}>
                          <td>{idx + 1}</td>
                          <td>
                            <strong>{atom.type}</strong>
                          </td>
                          <td>
                            0x{atom.offset.toString(16).padStart(8, '0')} ({atom.offset})
                          </td>
                          <td>{atom.size.toLocaleString()}</td>
                          <td>{atom.headerSize}B</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {report.atoms.length > 50 && (
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                    {t('Showing first 50 of {count} scanned container boxes. Full list included in diagnostic export.', {
                      count: report.atoms.length,
                    })}
                  </p>
                )}
              </div>
            )}

            {/* Action Buttons */}
            <div className={styles.actionRow}>
              <div>
                <div>JSON</div>
                <Button variant="primary" onClick={handleDownloadJson} aria-label={t('Download Diagnostic (JSON)')}>
                  {t('Download')}
                </Button>
              </div>
              <div>
                <div>TXT</div>
                <Button variant="secondary" onClick={handleDownloadTxt} aria-label={t('Download Report (TXT)')}>
                  {t('Download')}
                </Button>
              </div>
              <Button variant="secondary" onClick={() => setReport(null)}>
                {t('Inspect Another Video')}
              </Button>
            </div>

            {/* Explicit Disclaimer */}
            <div className={styles.disclaimerBanner}>
              <strong>{t('Diagnostic Notice:')}</strong>{' '}
              {t(
                'This tool provides non-destructive structural analysis of video container boundaries and headers. It is diagnostic only; no claims or guarantees of file repair or security verification are made.',
              )}
            </div>
          </div>
        )}
      </div>
    </ToolPage>
  );
}
