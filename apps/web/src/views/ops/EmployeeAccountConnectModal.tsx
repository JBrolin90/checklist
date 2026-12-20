import type { EmployeeRecordDto, UserDto } from '@checklist/shared';
import { useLocale } from '../../context/LocaleContext.js';
import { InviteAccountSection } from './InviteAccountSection.js';

export interface EmployeeAccountConnectModalProps {
  employee: EmployeeRecordDto;
  users: UserDto[];
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
  onClose: () => void;
}

export function EmployeeAccountConnectModal({
  employee,
  users,
  onChanged,
  onError,
  onClose,
}: EmployeeAccountConnectModalProps) {
  const { t } = useLocale();

  return (
    <div className="cl-modal-backdrop" onClick={onClose}>
      <div
        className="cl-card cl-modal-card cl-stack"
        style={{ maxWidth: 640, width: '100%', maxHeight: '90vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cl-row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0 }}>
            {t('jobs.connectAccountTitle', { name: employee.displayName })}
          </h2>
          <button type="button" className="cl-btn cl-btn-sm" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>

        <InviteAccountSection
          mode="employee"
          entityId={employee.id}
          defaultDisplayName={employee.displayName}
          defaultGivenName={employee.givenName}
          defaultFamilyName={employee.familyName}
          defaultEmail={employee.email}
          defaultPhone={employee.phone}
          users={users}
          linkedUserIds={employee.linkedUserIds}
          onChanged={onChanged}
          onError={onError}
        />
      </div>
    </div>
  );
}
