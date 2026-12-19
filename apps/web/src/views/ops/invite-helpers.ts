function transliteratePart(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[åä]/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/[éèêë]/g, 'e')
    .replace(/[áàâã]/g, 'a')
    .replace(/[íìîï]/g, 'i')
    .replace(/[óòôõ]/g, 'o')
    .replace(/[úùûü]/g, 'u')
    .replace(/ñ/g, 'n')
    .replace(/[^a-z0-9._-]+/g, '.')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+|\.+$/g, '');
}

export function suggestUsername(
  given?: string | null,
  family?: string | null,
  displayName?: string | null,
): string {
  const g = given ? transliteratePart(given) : '';
  const f = family ? transliteratePart(family) : '';
  let candidate = g && f ? `${g}.${f}` : transliteratePart(displayName ?? '');
  if (!candidate) candidate = 'user';
  if (candidate.length < 3) candidate = `${candidate}.01`;
  return candidate.slice(0, 64);
}
