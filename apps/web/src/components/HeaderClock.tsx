import { useEffect, useState } from 'react';
import type { SupportedLocale } from '@checklist/shared';
import { useLocale } from '../context/LocaleContext.js';

function resolveIntlLocale(locale: SupportedLocale): string {
  if (locale === 'sv') return 'sv-SE';
  if (locale === 'es') return 'es-ES';
  return 'en-GB';
}

export function HeaderClock() {
  const { locale, t } = useLocale();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const intlLoc = resolveIntlLocale(locale);
  const datePart = new Intl.DateTimeFormat(intlLoc, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(now);
  const timePart = new Intl.DateTimeFormat(intlLoc, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(now);

  const release = typeof __APP_RELEASE__ !== 'undefined' ? __APP_RELEASE__ : 'v0.1.0';
  const build = typeof __APP_BUILD__ !== 'undefined' ? __APP_BUILD__ : 'dev';

  return (
    <div
      className="cl-stack"
      style={{ gap: 2, alignItems: 'center', textAlign: 'center', lineHeight: 1.2 }}
    >
      <time
        dateTime={now.toISOString()}
        className="cl-mono"
        style={{ fontWeight: 600, whiteSpace: 'nowrap' }}
      >
        {datePart} · {timePart}
      </time>
      <span
        className="cl-mono cl-muted"
        style={{ fontSize: 'var(--cl-text-xs, 11px)', whiteSpace: 'nowrap' }}
      >
        {t('header.buildInfo', { release, build })}
      </span>
    </div>
  );
}
