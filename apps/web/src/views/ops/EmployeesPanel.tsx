import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { EmployeeRecordDto, UserDto } from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { libraryApi } from '../../api/library-endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';

export function EmployeesPanel() {
  const { t } = useLocale();
  const [employees, setEmployees] = useState<EmployeeRecordDto[]>([]);
  const [users, setUsers] = useState<UserDto[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [eRes, uRes] = await Promise.all([
        libraryApi.listEmployeeRecords(),
        api.listUsers(),
      ]);
      setEmployees(eRes.employees);
      setUsers(uRes.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await libraryApi.createEmployeeRecord({
        displayName: displayName.trim(),
        email: email.trim() || null,
        phone: phone.trim() || null,
      });
      setDisplayName('');
      setEmail('');
      setPhone('');
      setShowCreate(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const toggleActive = async (emp: EmployeeRecordDto) => {
    setError(null);
    try {
      await libraryApi.updateEmployeeRecord(emp.id, { isActive: !emp.isActive });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const linkUser = async (empId: string, userId: string) => {
    setError(null);
    try {
      if (userId) {
        await libraryApi.updateUserLinks(userId, { employeeId: empId });
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const userById = new Map(users.map((u) => [u.id, u]));

  return (
    <div className="cl-stack">
      <div className="cl-row-between">
        <h2 style={{ margin: 0 }}>{t('employee.directory')}</h2>
        <button type="button" className="cl-btn cl-btn-primary" onClick={() => setShowCreate(true)}>
          + {t('employee.newRecord')}
        </button>
      </div>

      {error && <div className="cl-error">{error}</div>}

      {showCreate && (
        <div className="cl-modal-backdrop" onClick={() => setShowCreate(false)}>
          <form
            className="cl-card cl-modal-card cl-stack"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleCreate(e)}
          >
            <h3 style={{ margin: 0 }}>{t('employee.newRecord')}</h3>
            <input className="cl-input" placeholder="Display Name" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            <input className="cl-input" type="email" placeholder="Email (opt.)" value={email} onChange={(e) => setEmail(e.target.value)} />
            <input className="cl-input" placeholder="Phone (opt.)" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <div className="cl-row">
              <button type="submit" className="cl-btn cl-btn-primary">{t('common.save')}</button>
              <button type="button" className="cl-btn" onClick={() => setShowCreate(false)}>{t('common.cancel')}</button>
            </div>
          </form>
        </div>
      )}

      <div className="cl-card cl-stack">
        {employees.length === 0 ? (
          <p className="cl-muted" style={{ margin: 0 }}>{t('common.empty')}</p>
        ) : (
          <ul className="cl-list">
            {employees.map((emp) => {
              const linkedNames = (emp.linkedUserIds ?? [])
                .map((uid) => userById.get(uid)?.username)
                .filter(Boolean);
              return (
                <li key={emp.id} className="cl-list-item cl-row-between">
                  <div className="cl-stack" style={{ gap: 2 }}>
                    <div className="cl-row">
                      <strong>{emp.displayName}</strong>
                      <span className={`cl-badge ${emp.isActive ? 'cl-badge-accent' : ''}`}>
                        {emp.isActive ? t('status.active') : t('status.inactive')}
                      </span>
                      {emp.externalSource && <span className="cl-badge">{emp.externalSource}</span>}
                    </div>
                    <span className="cl-muted">
                      {[emp.email, emp.phone].filter(Boolean).join(' · ') || '—'}
                      {linkedNames.length > 0 ? ` · @${linkedNames.join(', @')}` : ''}
                    </span>
                  </div>
                  <div className="cl-row">
                    <select
                      className="cl-select"
                      style={{ width: 'auto' }}
                      aria-label={t('users.linkedEmployee')}
                      defaultValue=""
                      onChange={(e) => {
                        const val = e.target.value;
                        e.target.value = '';
                        void linkUser(emp.id, val);
                      }}
                    >
                      <option value="">+ Link User</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          @{u.username} ({u.displayName})
                        </option>
                      ))}
                    </select>
                    <button type="button" className="cl-btn cl-btn-sm" onClick={() => void toggleActive(emp)}>
                      {emp.isActive ? t('common.delete') : t('status.active')}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
