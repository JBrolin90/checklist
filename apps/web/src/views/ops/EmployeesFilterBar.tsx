import { useLocale } from '../../context/LocaleContext.js';

export type StatusFilter = 'active' | 'all' | 'inactive';
export type LastJobFilter = 'any' | '30d' | '90d' | '180d' | 'older_or_none';
export type EmployeeSortField = 'name' | 'lastJobDate' | 'hoursPerMonth';
export type SortDir = 'asc' | 'desc';

export interface EmployeesFilterBarProps {
  search: string;
  onSearchChange: (val: string) => void;
  statusFilter: StatusFilter;
  onStatusFilterChange: (val: StatusFilter) => void;
  lastJobFilter: LastJobFilter;
  onLastJobFilterChange: (val: LastJobFilter) => void;
  minHours: string;
  onMinHoursChange: (val: string) => void;
  sortField: EmployeeSortField;
  onToggleSort: (field: EmployeeSortField) => void;
  sortDir: SortDir;
  onToggleSortDir: () => void;
  isFiltered: boolean;
  onReset: () => void;
}

export function EmployeesFilterBar({
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  lastJobFilter,
  onLastJobFilterChange,
  minHours,
  onMinHoursChange,
  sortField,
  onToggleSort,
  sortDir,
  onToggleSortDir,
  isFiltered,
  onReset,
}: EmployeesFilterBarProps) {
  const { t } = useLocale();
  return (
    <div className="cl-card cl-row" style={{ flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
      <input
        className="cl-input"
        style={{ minWidth: 220, flex: '1 1 220px' }}
        placeholder={t('employee.searchPlaceholder')}
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
      />
      <select
        className="cl-select"
        style={{ width: 'auto' }}
        aria-label={t('employee.statusFilter')}
        value={statusFilter}
        onChange={(e) => onStatusFilterChange(e.target.value as StatusFilter)}
      >
        <option value="active">{t('employee.statusActiveOnly')}</option>
        <option value="all">{t('employee.statusAll')}</option>
        <option value="inactive">{t('employee.statusInactiveOnly')}</option>
      </select>
      <select
        className="cl-select"
        style={{ width: 'auto' }}
        aria-label={t('employee.lastJobFilter')}
        value={lastJobFilter}
        onChange={(e) => onLastJobFilterChange(e.target.value as LastJobFilter)}
      >
        <option value="any">{t('employee.lastJobAny')}</option>
        <option value="30d">{t('employee.lastJob30d')}</option>
        <option value="90d">{t('employee.lastJob90d')}</option>
        <option value="180d">{t('employee.lastJob180d')}</option>
        <option value="older_or_none">{t('employee.lastJobOlder')}</option>
      </select>
      <input
        type="number"
        min={0}
        step="1"
        className="cl-input"
        style={{ width: 110 }}
        placeholder={t('employee.minHours')}
        aria-label={t('employee.minHoursLabel')}
        value={minHours}
        onChange={(e) => onMinHoursChange(e.target.value)}
      />
      <select
        className="cl-select"
        style={{ width: 'auto' }}
        aria-label={t('employee.sortBy')}
        value={sortField}
        onChange={(e) => onToggleSort(e.target.value as EmployeeSortField)}
      >
        <option value="lastJobDate">{t('employee.sortLastJob')}</option>
        <option value="name">{t('employee.sortName')}</option>
        <option value="hoursPerMonth">{t('employee.sortHours')}</option>
      </select>
      <button
        type="button"
        className="cl-btn cl-btn-sm"
        title={t('employee.sortToggleTitle')}
        onClick={onToggleSortDir}
      >
        {sortDir === 'asc' ? t('employee.sortAsc') : t('employee.sortDesc')}
      </button>
      {isFiltered && (
        <button type="button" className="cl-btn cl-btn-sm" onClick={onReset}>
          {t('employee.resetFilters')}
        </button>
      )}
    </div>
  );
}
