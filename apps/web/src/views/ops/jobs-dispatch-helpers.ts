import {
  pickClosestScheduleForSite,
  type CustomerDto,
  type EmployeeRecordDto,
  type SiteDispatchHintDto,
  type SiteDto,
  type SiteScheduleDto,
  type UserDto,
} from '@checklist/shared';

export interface RankedSiteOption {
  site: SiteDto;
  customerName: string;
  nextSchedule: SiteScheduleDto | null;
  nextDate: string | null;
  defaultStartTime: string | null;
}

export interface CrewProposal {
  userIds: string[];
  source: 'schedule' | 'history' | null;
  uninvitedCleanerName: string | null;
}

export function rankSitesByClosestSchedule(
  sites: SiteDto[],
  customers: CustomerDto[],
  schedules: SiteScheduleDto[],
  todayIso: string,
): RankedSiteOption[] {
  const custById = new Map(customers.map((c) => [c.id, c]));
  const rulesBySite = new Map<string, SiteScheduleDto[]>();
  for (const r of schedules) {
    if (!r.isActive) continue;
    const arr = rulesBySite.get(r.siteId) ?? [];
    arr.push(r);
    rulesBySite.set(r.siteId, arr);
  }

  const ranked: RankedSiteOption[] = sites
    .filter((s) => s.customerId !== null && s.isActive !== false)
    .map((site) => {
      const cust = site.customerId ? custById.get(site.customerId) : undefined;
      const closest = pickClosestScheduleForSite(rulesBySite.get(site.id) ?? [], todayIso);
      return {
        site,
        customerName: cust?.name ?? '',
        nextSchedule: closest?.rule ?? null,
        nextDate: closest?.nextDate ?? null,
        defaultStartTime: closest?.rule.defaultStartTime ?? null,
      };
    });

  ranked.sort((a, b) => {
    if (a.nextDate && b.nextDate) {
      const cmp = a.nextDate.localeCompare(b.nextDate);
      if (cmp !== 0) return cmp;
      const tCmp = (a.defaultStartTime ?? '99:99').localeCompare(b.defaultStartTime ?? '99:99');
      if (tCmp !== 0) return tCmp;
    } else if (a.nextDate) {
      return -1;
    } else if (b.nextDate) {
      return 1;
    }
    return a.site.name.localeCompare(b.site.name, 'sv');
  });

  return ranked;
}

export function proposeCrewForSite(
  closestRule: SiteScheduleDto | null,
  hint: SiteDispatchHintDto | undefined,
  activeEmployeeUsers: UserDto[],
  employeeRecords: EmployeeRecordDto[],
): CrewProposal {
  const activeUserIds = new Set(activeEmployeeUsers.map((u) => u.id));
  const empRecordById = new Map(employeeRecords.map((e) => [e.id, e]));

  // Priority 1: active schedule defaultEmployeeId
  if (closestRule?.defaultEmployeeId) {
    const matched = activeEmployeeUsers.filter(
      (u) => u.employeeId === closestRule.defaultEmployeeId,
    );
    if (matched.length > 0) {
      return { userIds: matched.map((u) => u.id), source: 'schedule', uninvitedCleanerName: null };
    }
    const rec = empRecordById.get(closestRule.defaultEmployeeId);
    const name = closestRule.defaultEmployeeName ?? rec?.displayName ?? null;
    if (name) {
      return { userIds: [], source: 'schedule', uninvitedCleanerName: name };
    }
  }

  // Priority 2: live job assignments from last visit at this site
  if (hint && hint.lastEmployeeUserIds.length > 0) {
    const valid = hint.lastEmployeeUserIds.filter((id) => activeUserIds.has(id));
    if (valid.length > 0) {
      return { userIds: valid, source: 'history', uninvitedCleanerName: null };
    }
  }

  // Priority 3: HEMS_Econ employee_customer_links last cleaner
  if (hint?.lastEmployeeRecordId) {
    const matched = activeEmployeeUsers.filter(
      (u) => u.employeeId === hint.lastEmployeeRecordId,
    );
    if (matched.length > 0) {
      return { userIds: matched.map((u) => u.id), source: 'history', uninvitedCleanerName: null };
    }
    if (hint.lastEmployeeName) {
      return { userIds: [], source: 'history', uninvitedCleanerName: hint.lastEmployeeName };
    }
  }

  return { userIds: [], source: null, uninvitedCleanerName: null };
}
