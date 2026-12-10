/**
 * Cohesive, calm cleaning & field-operations color palette.
 * All foreground/background pairs are designed to meet WCAG AA contrast (>= 4.5:1 for normal text).
 */

export interface TonePalette {
  readonly fg: string;
  readonly bg: string;
  readonly border: string;
  readonly solid: string;
}

export type SemanticStatusKey =
  | 'pending'
  | 'completed'
  | 'in_progress'
  | 'awaiting_signoff'
  | 'cancelled'
  | 'warning'
  | 'danger';

export type RoleAccentKey = 'employee' | 'customer' | 'ops_lead' | 'sys_admin';

export const surfaceColors = {
  canvas: '#F7F9FA',
  surface: '#FFFFFF',
  surfaceSubtle: '#F0F4F6',
  surfaceElevated: '#FFFFFF',
  overlay: 'rgba(15, 23, 42, 0.45)',
} as const;

export const textColors = {
  primary: '#0F172A',
  secondary: '#334155',
  muted: '#526071',
  inverse: '#FFFFFF',
  link: '#0F766E',
} as const;

export const borderColors = {
  subtle: '#E2E8F0',
  default: '#CBD5E1',
  strong: '#94A3B8',
  focus: '#0D9488',
} as const;

export const accentColors = {
  primary: '#0F766E',
  primaryHover: '#115E59',
  primaryActive: '#134E4A',
  primarySoft: '#CCFBF1',
  primaryMuted: '#F0FDFA',
  secondary: '#334155',
  secondaryHover: '#1E293B',
  secondarySoft: '#E2E8F0',
} as const;

export const statusColors: Readonly<Record<SemanticStatusKey, TonePalette>> = {
  pending: {
    fg: '#1E40AF',
    bg: '#EFF6FF',
    border: '#BFDBFE',
    solid: '#1D4ED8',
  },
  in_progress: {
    fg: '#0F766E',
    bg: '#F0FDFA',
    border: '#99F6E4',
    solid: '#0F766E',
  },
  awaiting_signoff: {
    fg: '#92400E',
    bg: '#FFFBEB',
    border: '#FDE68A',
    solid: '#B45309',
  },
  completed: {
    fg: '#166534',
    bg: '#F0FDF4',
    border: '#BBF7D0',
    solid: '#15803D',
  },
  cancelled: {
    fg: '#475569',
    bg: '#F1F5F9',
    border: '#CBD5E1',
    solid: '#475569',
  },
  warning: {
    fg: '#9A3412',
    bg: '#FFF7ED',
    border: '#FED7AA',
    solid: '#C2410C',
  },
  danger: {
    fg: '#991B1B',
    bg: '#FEF2F2',
    border: '#FECACA',
    solid: '#B91C1C',
  },
} as const;

export const roleColors: Readonly<Record<RoleAccentKey, TonePalette>> = {
  employee: {
    fg: '#0F766E',
    bg: '#F0FDFA',
    border: '#99F6E4',
    solid: '#0F766E',
  },
  customer: {
    fg: '#1E40AF',
    bg: '#EFF6FF',
    border: '#BFDBFE',
    solid: '#1D4ED8',
  },
  ops_lead: {
    fg: '#5B21B6',
    bg: '#F5F3FF',
    border: '#DDD6FE',
    solid: '#6D28D9',
  },
  sys_admin: {
    fg: '#1E293B',
    bg: '#F1F5F9',
    border: '#CBD5E1',
    solid: '#334155',
  },
} as const;

export const colors = {
  surface: surfaceColors,
  text: textColors,
  border: borderColors,
  accent: accentColors,
  status: statusColors,
  role: roleColors,
} as const;

export type ColorTokens = typeof colors;
