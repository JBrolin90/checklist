/**
 * Browser-safe stub for `node:crypto` so Vite/Rollup can tree-shake
 * server-only helpers re-exported from `@checklist/shared` (e.g. `otp.js`).
 */
export function randomBytes(size: number): Uint8Array {
  const bytes = new Uint8Array(size);
  globalThis.crypto?.getRandomValues(bytes);
  return bytes;
}

export function createHash(): never {
  throw new Error('node:crypto createHash is not available in the browser');
}

export function timingSafeEqual(): never {
  throw new Error('node:crypto timingSafeEqual is not available in the browser');
}
