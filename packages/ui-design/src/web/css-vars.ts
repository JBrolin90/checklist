import { colors } from '../tokens/colors.js';
import { elevation, radii, spacing, touchTargets } from '../tokens/layout.js';
import { fontFamilies, fontWeights, typeScale } from '../tokens/typography.js';

function toKebabCase(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/_/g, '-')
    .toLowerCase();
}

/**
 * Generates a flat map of CSS custom properties (`--cl-*`) from the design tokens
 * for consumption by `apps/web`.
 */
export function buildCssVariables(): Record<string, string> {
  const vars: Record<string, string> = {};

  for (const [key, val] of Object.entries(colors.surface)) {
    vars[`--cl-color-surface-${toKebabCase(key)}`] = val;
  }
  for (const [key, val] of Object.entries(colors.text)) {
    vars[`--cl-color-text-${toKebabCase(key)}`] = val;
  }
  for (const [key, val] of Object.entries(colors.border)) {
    vars[`--cl-color-border-${toKebabCase(key)}`] = val;
  }
  for (const [key, val] of Object.entries(colors.accent)) {
    vars[`--cl-color-accent-${toKebabCase(key)}`] = val;
  }

  for (const [statusKey, tone] of Object.entries(colors.status)) {
    const slug = toKebabCase(statusKey);
    vars[`--cl-color-status-${slug}-fg`] = tone.fg;
    vars[`--cl-color-status-${slug}-bg`] = tone.bg;
    vars[`--cl-color-status-${slug}-border`] = tone.border;
    vars[`--cl-color-status-${slug}-solid`] = tone.solid;
  }

  for (const [roleKey, tone] of Object.entries(colors.role)) {
    const slug = toKebabCase(roleKey);
    vars[`--cl-color-role-${slug}-fg`] = tone.fg;
    vars[`--cl-color-role-${slug}-bg`] = tone.bg;
    vars[`--cl-color-role-${slug}-border`] = tone.border;
    vars[`--cl-color-role-${slug}-solid`] = tone.solid;
  }

  for (const [spaceKey, px] of Object.entries(spacing)) {
    vars[`--cl-space-${spaceKey}`] = `${px}px`;
  }

  for (const [radiusKey, px] of Object.entries(radii)) {
    vars[`--cl-radius-${toKebabCase(radiusKey)}`] = `${px}px`;
  }

  vars['--cl-font-family-sans'] = fontFamilies.web;
  vars['--cl-font-family-mono'] = fontFamilies.mono;

  for (const [sizeKey, entry] of Object.entries(typeScale)) {
    vars[`--cl-font-size-${sizeKey}`] = `${entry.fontSize}px`;
    vars[`--cl-font-line-height-${sizeKey}`] = `${entry.lineHeight}px`;
  }

  for (const [weightKey, weightVal] of Object.entries(fontWeights)) {
    vars[`--cl-font-weight-${weightKey}`] = weightVal;
  }

  for (const [elevKey, elev] of Object.entries(elevation)) {
    vars[`--cl-shadow-${elevKey}`] = elev.webShadow;
  }

  vars['--cl-touch-min'] = `${touchTargets.webMin}px`;

  return vars;
}

/**
 * Generates the complete base CSS stylesheet with `:root` custom properties
 * and calm, accessible base defaults for `apps/web`.
 */
export function buildBaseStylesheet(): string {
  const vars = buildCssVariables();
  const declarations = Object.entries(vars)
    .map(([prop, val]) => `  ${prop}: ${val};`)
    .join('\n');

  return `:root {\n${declarations}\n}

*, *::before, *::after {
  box-sizing: border-box;
}

html, body {
  margin: 0;
  padding: 0;
  background-color: var(--cl-color-surface-canvas);
  color: var(--cl-color-text-primary);
  font-family: var(--cl-font-family-sans);
  font-size: var(--cl-font-size-md);
  line-height: var(--cl-font-line-height-md);
  -webkit-font-smoothing: antialiased;
}

a {
  color: var(--cl-color-text-link);
}

button, input, select, textarea {
  font-family: inherit;
  font-size: inherit;
}

:focus-visible {
  outline: 2px solid var(--cl-color-border-focus);
  outline-offset: 2px;
}

.cl-card {
  background-color: var(--cl-color-surface-surface);
  border: 1px solid var(--cl-color-border-subtle);
  border-radius: var(--cl-radius-md);
  box-shadow: var(--cl-shadow-sm);
  padding: var(--cl-space-4);
}

.cl-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--cl-space-1);
  padding: 2px var(--cl-space-2);
  border-radius: var(--cl-radius-full);
  border: 1px solid transparent;
  font-size: var(--cl-font-size-xs);
  line-height: var(--cl-font-line-height-xs);
  font-weight: var(--cl-font-weight-semibold);
}
`;
}
