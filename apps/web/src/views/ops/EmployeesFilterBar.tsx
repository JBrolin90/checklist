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
  return (
    <div className="cl-card cl-row" style={{ flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
      <input
        className="cl-input"
        style={{ minWidth: 220, flex: '1 1 220px' }}
        placeholder="Search name, email, phone, @user..."
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
      />
      <select
        className="cl-select"
        style={{ width: 'auto' }}
        aria-label="Status filter"
        value={statusFilter}
        onChange={(e) => onStatusFilterChange(e.target.value as StatusFilter)}
      >
        <option value="active">Active only</option>
        <option value="all">All statuses</option>
        <option value="inactive">Inactive only</option>
      </select>
      <select
        className="cl-select"
        style={{ width: 'auto' }}
        aria-label="Last job filter"
        value={lastJobFilter}
        onChange={(e) => onLastJobFilterChange(e.target.value as LastJobFilter)}
      >
        <option value="any">Last job: Any</option>
        <option value="30d">Last 30 days</option>
        <option value="90d">Last 90 days</option>
        <option value="180d">Last 180 days</option>
        <option value="older_or_none">Older / No jobs</option>
      </select>
      <input
        type="number"
        min={0}
        step="1"
        className="cl-input"
        style={{ width: 110 }}
        placeholder="Min h/mo"
        aria-label="Minimum hours per month"
        value={minHours}
        onChange={(e) => onMinHoursChange(e.target.value)}
      />
      <select
        className="cl-select"
        style={{ width: 'auto' }}
        aria-label="Sort by"
        value={sortField}
        onChange={(e) => onToggleSort(e.target.value as EmployeeSortField)}
      >
        <option value="lastJobDate">Sort: Last Job</option>
        <option value="name">Sort: Name</option>
        <option value="hoursPerMonth">Sort: Hours / Month</option>
      </select>
      <button
        type="button"
        className="cl-btn cl-btn-sm"
        title="Toggle sort direction"
        onClick={onToggleSortDir}
      >
        {sortDir === 'asc' ? '↑ Asc' : '↓ Desc'}
      </button>
      {isFiltered && (
        <button type="button" className="cl-btn cl-btn-sm" onClick={onReset}>
          Reset
        </button>
      )}
    </div>
  );
}
