import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { CircleAlert, X } from 'lucide-react';
import { dismissNotice, useNotice } from '../lib/notices';
import { useI18n } from '../lib/i18n';
import { Button } from './Controls';

/** The last failed action. It stays until dismissed, replaced or left behind by navigation. */
export function Notice() {
  const { pathname } = useLocation();
  useEffect(() => dismissNotice, [pathname]);
  return <NoticeRegion />;
}

/** A modal workspace covers the app notice, so it renders its own region. */
export function NoticeRegion() {
  const { t } = useI18n();
  const notice = useNotice();

  return (
    <div className="notice-region" role="alert">
      {notice && (
        <div className={`alert alert-${notice.tone} notice`}>
          <CircleAlert aria-hidden="true" />
          <div>{notice.message}</div>
          <Button variant="ghost" size="sm" icon={<X />} aria-label={t('Dismiss')} onClick={dismissNotice} />
        </div>
      )}
    </div>
  );
}
