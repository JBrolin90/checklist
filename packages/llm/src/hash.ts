import { createHash } from 'node:crypto';

export function normalizeSourceText(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

export function hashSourceText(text: string): string {
  const normalized = normalizeSourceText(text);
  return createHash('sha256').update(normalized, 'utf8').digest('hex');
}
