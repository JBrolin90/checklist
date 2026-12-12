import { USER_ROLES, type UserRole } from '@checklist/shared';
import { useLocale } from '../context/LocaleContext.js';

export interface RoleSelectorProps {
  selectedRoles: UserRole[];
  onChange: (nextRoles: UserRole[]) => void;
  allowSysAdmin?: boolean;
  disabled?: boolean;
}

export function RoleSelector({
  selectedRoles,
  onChange,
  allowSysAdmin = false,
  disabled = false,
}: RoleSelectorProps) {
  const { t } = useLocale();
  const options = allowSysAdmin
    ? USER_ROLES
    : USER_ROLES.filter((role) => role !== 'sys_admin');

  const toggleRole = (role: UserRole) => {
    if (disabled) return;
    if (selectedRoles.includes(role)) {
      onChange(selectedRoles.filter((r) => r !== role));
    } else {
      onChange([...selectedRoles, role]);
    }
  };

  return (
    <div className="cl-stack" style={{ gap: 'var(--cl-space-2)' }}>
      <span className="cl-label">{t('users.selectRoles')}</span>
      <div className="cl-role-grid" role="group" aria-label={t('users.selectRoles')}>
        {options.map((role) => {
          const checked = selectedRoles.includes(role);
          return (
            <label
              key={role}
              className={`cl-role-chip${checked ? ' cl-role-chip-active' : ''}`}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={disabled}
                onChange={() => toggleRole(role)}
              />
              <span>{t(`role.${role}`)}</span>
            </label>
          );
        })}
      </div>
      {selectedRoles.length === 0 && (
        <span className="cl-error">{t('users.selectAtLeastOneRole')}</span>
      )}
    </div>
  );
}
