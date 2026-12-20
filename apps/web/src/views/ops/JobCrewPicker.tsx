import type { EmployeeRecordDto } from '@checklist/shared';
import { useLocale } from '../../context/LocaleContext.js';
import type { CrewCandidate, CrewProposal } from './jobs-dispatch-helpers.js';

export interface JobCrewPickerProps {
  candidates: CrewCandidate[];
  selectedCrew: string[];
  proposedSet: Set<string>;
  proposal: CrewProposal;
  onToggle: (userId: string) => void;
  onConnectAccount?: (employee: EmployeeRecordDto) => void;
}

export function JobCrewPicker({
  candidates,
  selectedCrew,
  proposedSet,
  proposal,
  onToggle,
  onConnectAccount,
}: JobCrewPickerProps) {
  const { t } = useLocale();

  return (
    <div className="cl-stack" style={{ gap: 'var(--cl-space-1)' }}>
      <div className="cl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <span className="cl-muted">{t('opsLead.assignCrew')}</span>
        {proposal.source && proposal.userIds.length > 0 && (
          <span className="cl-badge cl-badge-accent">
            {t(proposal.source === 'schedule' ? 'jobs.proposedFromSchedule' : 'jobs.proposedFromHistory')}
          </span>
        )}
      </div>
      {proposal.uninvitedCleanerName && (
        <div className="cl-banner-info">
          {t('jobs.uninvitedCleanerHint', { name: proposal.uninvitedCleanerName })}
        </div>
      )}
      {candidates.length === 0 ? (
        <div className="cl-muted">{t('jobs.noActiveEmployees')}</div>
      ) : (
        <div className="cl-row" style={{ flexWrap: 'wrap', gap: 6 }}>
          {candidates.map(({ employee, linkedUser }) => {
            if (!linkedUser) {
              return (
                <button
                  key={employee.id}
                  type="button"
                  className="cl-btn cl-btn-sm"
                  style={{ opacity: 0.78, borderStyle: 'dashed' }}
                  title={t('jobs.noAccountClickHint')}
                  aria-label={`${employee.displayName} — ${t('jobs.noAccountClickHint')}`}
                  onClick={() => onConnectAccount?.(employee)}
                >
                  <input type="checkbox" checked={false} disabled readOnly style={{ pointerEvents: 'none' }} />
                  <span>{employee.displayName}</span>
                  <span className="cl-badge">{t('jobs.noAccountBadge')}</span>
                </button>
              );
            }
            return (
              <label key={employee.id} className="cl-btn cl-btn-sm">
                <input
                  type="checkbox"
                  checked={selectedCrew.includes(linkedUser.id)}
                  onChange={() => onToggle(linkedUser.id)}
                />
                <span>{employee.displayName}</span>
                {!linkedUser.activatedAt && (
                  <span className="cl-badge">{t('jobs.pendingActivationShort')}</span>
                )}
                {proposedSet.has(linkedUser.id) && (
                  <span className="cl-badge cl-badge-accent">{t('jobs.proposedBadge')}</span>
                )}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
