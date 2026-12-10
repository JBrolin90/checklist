import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Ambiguity-free 32-character alphabet for oral OTP delivery.
 * Excludes visually/phonetically ambiguous characters: 0, O, 1, I.
 */
export const OTP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' as const;
export const OTP_LENGTH = 8;

const OTP_CHAR_SET = new Set(OTP_ALPHABET.split(''));

/**
 * Generates a cryptographically strong, ambiguity-free oral OTP.
 * Alphabet length is 32 (2^5), so masking with 0x1f has zero modulo bias.
 */
export function generateOralOtp(length = OTP_LENGTH): string {
  if (!Number.isInteger(length) || length < 1 || length > 64) {
    throw new RangeError('OTP length must be an integer between 1 and 64');
  }
  const bytes = randomBytes(length);
  let otp = '';
  for (let i = 0; i < length; i++) {
    const byte = bytes[i];
    if (byte === undefined) {
      throw new Error('Unexpected missing random byte');
    }
    otp += OTP_ALPHABET[byte & 31] ?? '';
  }
  return otp;
}

/**
 * Strips whitespace/hyphens and uppercases user-entered OTP strings.
 */
export function normalizeOtp(input: string): string {
  return input.replace(/[\s-]+/g, '').toUpperCase();
}

/**
 * Validates that an OTP (after normalization) has the expected length
 * and uses only characters from `OTP_ALPHABET`.
 */
export function isValidOtpFormat(input: string, length = OTP_LENGTH): boolean {
  const normalized = normalizeOtp(input);
  if (normalized.length !== length) {
    return false;
  }
  for (const ch of normalized) {
    if (!OTP_CHAR_SET.has(ch)) {
      return false;
    }
  }
  return true;
}

/**
 * Computes the SHA-256 hex digest of a normalized OTP for at-rest storage.
 */
export function hashOtp(otp: string): string {
  const normalized = normalizeOtp(otp);
  return createHash('sha256').update(normalized, 'utf8').digest('hex');
}

/**
 * Constant-time verification of a candidate OTP against a stored SHA-256 hex hash.
 */
export function verifyOtp(candidateOtp: string, expectedHashHex: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(expectedHashHex)) {
    return false;
  }
  const candidateHashHex = hashOtp(candidateOtp);
  const candidateBuf = Buffer.from(candidateHashHex, 'hex');
  const expectedBuf = Buffer.from(expectedHashHex.toLowerCase(), 'hex');
  if (candidateBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(candidateBuf, expectedBuf);
}
