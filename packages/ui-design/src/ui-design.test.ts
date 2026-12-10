import { describe, expect, it } from 'vitest';
import {
  buildBaseStylesheet,
  buildCssVariables,
  colors,
  getCustomerStatusBadge,
  getJobStatusBadge,
  getMobilePlatformTokens,
  getRoleBadge,
  touchTargets,
  type CustomerStatus,
  type JobStatus,
  type UserRole,
} from './index.js';

function hexToRelativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c: number): number =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(hexA: string, hexB: string): number {
  const lumA = hexToRelativeLuminance(hexA);
  const lumB = hexToRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('@checklist/ui-design — web CSS variables & stylesheet', () => {
  it('generates expected --cl-color-*, --cl-space-*, --cl-radius-*, --cl-font-* variables', () => {
    const vars = buildCssVariables();

    expect(vars['--cl-color-surface-canvas']).toBe(colors.surface.canvas);
    expect(vars['--cl-color-accent-primary']).toBe(colors.accent.primary);
    expect(vars['--cl-color-status-awaiting-signoff-fg']).toBe(colors.status.awaiting_signoff.fg);
    expect(vars['--cl-color-role-ops-lead-fg']).toBe(colors.role.ops_lead.fg);
    expect(vars['--cl-space-4']).toBe('16px');
    expect(vars['--cl-radius-md']).toBe('10px');
    expect(vars['--cl-font-size-md']).toBe('16px');
    expect(vars['--cl-font-weight-semibold']).toBe('600');
    expect(vars['--cl-touch-min']).toBe('44px');
  });

  it('builds a valid base stylesheet containing :root variables and focus-visible rules', () => {
    const css = buildBaseStylesheet();

    expect(css).toContain(':root {');
    expect(css).toContain('--cl-color-accent-primary:');
    expect(css).toContain('--cl-space-4: 16px;');
    expect(css).toContain(':focus-visible');
    expect(css).toContain('.cl-card');
    expect(css).toContain('.cl-badge');
  });
});

describe('@checklist/ui-design — mobile platform tokens & touch-target invariants', () => {
  it('enforces accessible touch targets (>= 44pt iOS, >= 48dp Android, >= 44px Web)', () => {
    const ios = getMobilePlatformTokens('ios');
    const android = getMobilePlatformTokens('android');

    expect(touchTargets.webMin).toBeGreaterThanOrEqual(44);
    expect(ios.minTouchTarget).toBeGreaterThanOrEqual(44);
    expect(android.minTouchTarget).toBeGreaterThanOrEqual(48);
    expect(ios.checklistRowMinHeight).toBeGreaterThanOrEqual(44);
    expect(android.checklistRowMinHeight).toBeGreaterThanOrEqual(48);
  });

  it('provides native iOS vs Android chrome differences', () => {
    const ios = getMobilePlatformTokens('ios');
    const android = getMobilePlatformTokens('android');

    expect(ios.headerTitleAlign).toBe('center');
    expect(android.headerTitleAlign).toBe('left');
    expect(ios.headerHeight).toBe(44);
    expect(android.headerHeight).toBe(56);
    expect(ios.card.elevation).toBe(0);
    expect(ios.card.shadowOpacity).toBeGreaterThan(0);
    expect(android.card.elevation).toBeGreaterThan(0);
    expect(android.card.shadowOpacity).toBe(0);
  });
});

describe('@checklist/ui-design — status badges & WCAG AA contrast', () => {
  const jobStatuses: readonly JobStatus[] = [
    'scheduled',
    'in_progress',
    'awaiting_signoff',
    'completed',
    'cancelled',
  ];

  const customerStatuses: readonly CustomerStatus[] = [
    'active',
    'inactivity_warned',
    'inactive',
    'purged',
  ];

  const roles: readonly UserRole[] = ['employee', 'customer', 'ops_lead', 'sys_admin'];

  it('covers all job statuses with WCAG AA contrast (>= 4.5:1)', () => {
    for (const status of jobStatuses) {
      const badge = getJobStatusBadge(status);
      expect(badge.key).toBe(status);
      expect(badge.fg).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(badge.bg).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(badge.border).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(contrastRatio(badge.fg, badge.bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('covers all customer statuses with WCAG AA contrast (>= 4.5:1)', () => {
    for (const status of customerStatuses) {
      const badge = getCustomerStatusBadge(status);
      expect(badge.key).toBe(status);
      expect(contrastRatio(badge.fg, badge.bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('covers all user roles with WCAG AA contrast (>= 4.5:1)', () => {
    for (const role of roles) {
      const badge = getRoleBadge(role);
      expect(badge.key).toBe(role);
      expect(contrastRatio(badge.fg, badge.bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('meets WCAG AA contrast for primary text hierarchy and primary button accent', () => {
    expect(contrastRatio(colors.text.primary, colors.surface.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.text.secondary, colors.surface.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.text.muted, colors.surface.canvas)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.text.inverse, colors.accent.primary)).toBeGreaterThanOrEqual(4.5);
  });
});
