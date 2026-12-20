import type { SyncChangesReportDto, SyncGroupChangesDto } from '../api/types.js';
import { CollapsibleSection } from '../components/CollapsibleSection.js';
import { useLocale } from '../context/LocaleContext.js';

export interface SyncChangesListProps {
  changes: SyncChangesReportDto;
  dryRun: boolean;
}

interface GroupEntry {
  key: keyof SyncChangesReportDto;
  title: string;
  group: SyncGroupChangesDto;
}

export function SyncChangesList({ changes, dryRun }: SyncChangesListProps) {
  const { t } = useLocale();

  const groups: GroupEntry[] = [
    { key: 'jobTypes', title: t('library.jobTypes'), group: changes.jobTypes },
    { key: 'customers', title: t('nav.customers'), group: changes.customers },
    { key: 'sites', title: t('nav.premises'), group: changes.sites },
    { key: 'employees', title: t('nav.employees'), group: changes.employees },
  ];

  const totalChanged = groups.reduce(
    (sum, g) => sum + g.group.created.length + g.group.updated.length,
    0,
  );

  return (
    <div className="cl-stack" style={{ gap: 8 }}>
      <h3 style={{ margin: 0 }}>
        {t(dryRun ? 'admin.syncPlannedChanges' : 'admin.syncAppliedChanges')}
      </h3>

      {totalChanged === 0 && (
        <div className="cl-banner-info">{t('admin.syncNoChanges')}</div>
      )}

      {groups.map(({ key, title, group }) => {
        const changeCount = group.created.length + group.updated.length;
        const stats = t('admin.syncGroupStats', {
          created: group.created.length,
          updated: group.updated.length,
          unchanged: group.unchangedCount,
        });
        return (
          <CollapsibleSection
            key={key}
            title={`${title} — ${stats}`}
            defaultOpen={changeCount > 0}
          >
            {changeCount === 0 ? (
              <div className="cl-muted">
                {t('admin.syncUnchangedCount', { count: group.unchangedCount })}
              </div>
            ) : (
              <ul className="cl-list" style={{ maxHeight: 260, overflowY: 'auto' }}>
                {group.created.map((item) => (
                  <li key={`c-${item.externalId}`} className="cl-list-item cl-row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <div className="cl-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                      <span className="cl-badge cl-badge-accent">+ {t('admin.syncActionNew')}</span>
                      <strong>{item.name}</strong>
                    </div>
                    <span className="cl-mono cl-muted">#{item.externalId}</span>
                  </li>
                ))}
                {group.updated.map((item) => (
                  <li key={`u-${item.externalId}`} className="cl-list-item cl-stack" style={{ gap: 4 }}>
                    <div className="cl-row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
                      <div className="cl-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        <span className="cl-badge">{t('admin.syncActionUpdated')}</span>
                        <strong>{item.name}</strong>
                      </div>
                      <span className="cl-mono cl-muted">#{item.externalId}</span>
                    </div>
                    {(item.fields?.length ?? 0) > 0 && (
                      <div className="cl-stack" style={{ gap: 2, paddingLeft: 4 }}>
                        {item.fields!.map((f) => (
                          <div key={f.field} className="cl-muted" style={{ fontSize: 'var(--cl-font-size-xs)' }}>
                            <strong className="cl-mono">{f.field}:</strong>{' '}
                            <span className="cl-mono">{f.from ?? '—'}</span> →{' '}
                            <span className="cl-mono">{f.to ?? '—'}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CollapsibleSection>
        );
      })}
    </div>
  );
}
