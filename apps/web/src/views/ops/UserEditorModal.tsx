import { useEffect, useMemo, useState } from 'react';
import {
  SUPPORTED_LOCALES,
  type EmployeeRecordDto,
  type SupportedLocale,
  type UserRole,
} from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { libraryApi } from '../../api/library-endpoints.js';
import type { CustomerDto, UserDto } from '../../api/types.js';
import { CollapsibleSection } from '../../components/CollapsibleSection.js';
import { RoleSelector } from '../../components/RoleSelector.js';
import { RoleBadge } from '../../components/StatusBadge.js';
import { useAuth } from '../../context/AuthContext.js';
import { useLocale } from '../../context/LocaleContext.js';
import { UserPasswordSection } from './UserPasswordSection.js';

export interface UserEditorModalProps {
  user: UserDto;
  allUsers: UserDto[];
  customers: CustomerDto[];
  employees: EmployeeRecordDto[];
  allowSysAdmin: boolean;
  canDelete: boolean;
  onSaved: () => Promise<void>;
  onDelete?: (userId: string) => Promise<void>;
  onError: (msg: string) => void;
  onClose: () => void;
}

export function UserEditorModal({
  user,
  allUsers,
  customers,
  employees,
  allowSysAdmin,
  canDelete,
  onSaved,
  onDelete,
  onError,
  onClose,
}: UserEditorModalProps) {
  const { user: currentUser, refreshUser } = useAuth();
  const { t } = useLocale();
  const isSelf = user.id === currentUser?.id;

  const initialRoles = user.roles?.length ? user.roles : [user.role];
  const [displayName, setDisplayName] = useState(user.displayName);
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLocale | ''>(
    (user.preferredLanguage as SupportedLocale | null) ?? '',
  );
  const [isActive, setIsActive] = useState(user.isActive);
  const [editRoles, setEditRoles] = useState<UserRole[]>(initialRoles);
  const [editCustomerId, setEditCustomerId] = useState(user.customerId ?? '');
  const [editEmployeeId, setEditEmployeeId] = useState(user.employeeId ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDisplayName(user.displayName);
    setPreferredLanguage((user.preferredLanguage as SupportedLocale | null) ?? '');
    setIsActive(user.isActive);
    setEditRoles(user.roles?.length ? user.roles : [user.role]);
    setEditCustomerId(user.customerId ?? '');
    setEditEmployeeId(user.employeeId ?? '');
    setConfirmDelete(false);
    setSavedNotice(false);
  }, [user.id]);

  const takenEmployeeIds = useMemo(
    () => new Set(allUsers.filter((u) => u.id !== user.id && u.employeeId).map((u) => u.employeeId!)),
    [allUsers, user.id],
  );
  const availableEmployees = useMemo(
    () => employees.filter((e) => !takenEmployeeIds.has(e.id) || e.id === user.employeeId),
    [employees, takenEmployeeIds, user.employeeId],
  );

  const selectedEmployee = employees.find((e) => e.id === editEmployeeId) ?? null;
  const selectedCustomer = customers.find((c) => c.id === editCustomerId) ?? null;

  const handleEmployeeChange = (nextId: string) => {
    setEditEmployeeId(nextId);
    setEditRoles((prev) => {
      if (nextId && !prev.includes('employee')) return [...prev, 'employee'];
      return prev;
    });
  };

  const handleCustomerChange = (nextId: string) => {
    setEditCustomerId(nextId);
    setEditRoles((prev) => {
      if (nextId && !prev.includes('customer')) return [...prev, 'customer'];
      if (!nextId && prev.includes('customer') && prev.length > 1) return prev.filter((r) => r !== 'customer');
      return prev;
    });
  };

  const handleSave = async () => {
    const trimmedName = displayName.trim();
    if (!trimmedName || editRoles.length === 0) return;
    const effectiveRoles = new Set<UserRole>(editRoles);
    if (editEmployeeId) effectiveRoles.add('employee');
    if (editCustomerId) effectiveRoles.add('customer');
    if (!editCustomerId) effectiveRoles.delete('customer');
    const rolesList = Array.from(effectiveRoles);
    if (rolesList.length === 0) {
      onError(t('users.selectAtLeastOneRole'));
      return;
    }

    setSaving(true);
    setSavedNotice(false);
    try {
      await api.updateUser(user.id, {
        displayName: trimmedName,
        preferredLanguage: preferredLanguage || null,
        isActive,
      });
      await api.updateUserRoles(user.id, {
        roles: rolesList,
        customerId: editCustomerId || null,
      });
      await libraryApi.updateUserLinks(user.id, {
        customerId: editCustomerId || null,
        employeeId: editEmployeeId || null,
      });
      setEditRoles(rolesList);
      await onSaved();
      if (isSelf) await refreshUser();
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="cl-modal-backdrop" onClick={onClose}>
      <div
        className="cl-card cl-modal-card cl-stack"
        style={{ maxWidth: 720, width: '100%', maxHeight: '92vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cl-row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
          <div className="cl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0 }}>{t('users.editorTitle')}</h2>
            <span className="cl-mono cl-muted">{user.username}</span>
            <span className={`cl-badge ${user.activatedAt ? 'cl-badge-accent' : ''}`}>
              {t(user.activatedAt ? 'invite.activated' : 'invite.pendingActivation')}
            </span>
            {savedNotice && <span className="cl-badge cl-badge-accent">{t('site.savedBadge')}</span>}
          </div>
          <button type="button" className="cl-btn cl-btn-sm" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>

        <CollapsibleSection title={t('users.accountSection')} defaultOpen>
          <div className="cl-grid-2">
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('auth.username')}</span>
              <input className="cl-input cl-mono" value={user.username} readOnly disabled />
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('employee.displayName')}</span>
              <input className="cl-input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('invite.preferredLanguage')}</span>
              <select className="cl-select" value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value as SupportedLocale | '')}>
                <option value="">—</option>
                {SUPPORTED_LOCALES.map((loc) => <option key={loc} value={loc}>{loc.toUpperCase()}</option>)}
              </select>
            </label>
            <label className="cl-row" style={{ gap: 6, alignSelf: 'end', paddingBottom: 8 }}>
              <input type="checkbox" checked={isActive} disabled={isSelf} onChange={(e) => setIsActive(e.target.checked)} />
              <span>{t('status.active')}</span>
            </label>
          </div>
          <RoleSelector selectedRoles={editRoles} onChange={setEditRoles} allowSysAdmin={allowSysAdmin} />
        </CollapsibleSection>

        <CollapsibleSection title={t('users.connectedInstances')} defaultOpen>
          <ul className="cl-list">
            <li className="cl-list-item cl-stack" style={{ gap: 6 }}>
              <div className="cl-row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
                <RoleBadge role="employee" />
                <span className="cl-muted">{selectedEmployee ? selectedEmployee.displayName : t('users.notConnected')}</span>
              </div>
              <select className="cl-select" aria-label={t('users.linkedEmployee')} value={editEmployeeId} onChange={(e) => handleEmployeeChange(e.target.value)}>
                <option value="">{t('users.noLink')}</option>
                {availableEmployees.map((emp) => <option key={emp.id} value={emp.id}>{emp.displayName}</option>)}
              </select>
            </li>
            <li className="cl-list-item cl-stack" style={{ gap: 6 }}>
              <div className="cl-row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
                <RoleBadge role="customer" />
                <span className="cl-muted">{selectedCustomer ? selectedCustomer.name : t('users.notConnected')}</span>
              </div>
              <select className="cl-select" aria-label={t('users.linkedCustomer')} value={editCustomerId} onChange={(e) => handleCustomerChange(e.target.value)}>
                <option value="">{t('users.noLink')}</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </li>
            {editRoles.includes('ops_lead') && (
              <li className="cl-list-item cl-row-between"><RoleBadge role="ops_lead" /><span className="cl-muted">{t('users.systemRoleActive')}</span></li>
            )}
            {editRoles.includes('sys_admin') && (
              <li className="cl-list-item cl-row-between"><RoleBadge role="sys_admin" /><span className="cl-muted">{t('users.systemRoleActive')}</span></li>
            )}
          </ul>
          <div className="cl-row" style={{ justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="cl-btn cl-btn-primary cl-btn-sm" disabled={saving || !displayName.trim() || editRoles.length === 0} onClick={() => void handleSave()}>
              {t('common.save')}
            </button>
          </div>
        </CollapsibleSection>

        <CollapsibleSection title={t('users.passwordSection')} defaultOpen>
          <UserPasswordSection user={user} onUpdated={onSaved} onError={onError} />
        </CollapsibleSection>

        {canDelete && onDelete && !isSelf && (
          <div className="cl-row" style={{ justifyContent: 'flex-end', gap: 8 }}>
            {confirmDelete ? (
              <>
                <span className="cl-muted">{t('users.confirmDelete', { username: user.username })}</span>
                <button type="button" className="cl-btn cl-btn-sm cl-btn-danger" disabled={saving} onClick={() => { void onDelete(user.id); onClose(); }}>
                  {t('common.confirm')}
                </button>
                <button type="button" className="cl-btn cl-btn-sm" disabled={saving} onClick={() => setConfirmDelete(false)}>
                  {t('common.cancel')}
                </button>
              </>
            ) : (
              <button type="button" className="cl-btn cl-btn-sm cl-btn-danger" disabled={saving} onClick={() => setConfirmDelete(true)}>
                {t('common.delete')}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
