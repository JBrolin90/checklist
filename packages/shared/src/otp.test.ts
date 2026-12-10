import { describe, expect, it } from 'vitest';
import {
  generateOralOtp,
  hashOtp,
  isValidOtpFormat,
  normalizeOtp,
  OTP_ALPHABET,
  OTP_LENGTH,
  verifyOtp,
} from './otp.js';

describe('oral OTP utilities', () => {
  it('uses an ambiguity-free 32-character alphabet excluding 0, O, 1, I', () => {
    expect(OTP_ALPHABET).toHaveLength(32);
    expect(OTP_ALPHABET).not.toMatch(/[0O1I]/);
  });

  it('generates valid 8-char OTPs from OTP_ALPHABET', () => {
    const generated = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const otp = generateOralOtp();
      expect(otp).toHaveLength(OTP_LENGTH);
      expect(isValidOtpFormat(otp)).toBe(true);
      generated.add(otp);
    }
    expect(generated.size).toBeGreaterThan(95);
  });

  it('rejects out-of-range OTP lengths', () => {
    expect(() => generateOralOtp(0)).toThrow(RangeError);
    expect(() => generateOralOtp(65)).toThrow(RangeError);
    expect(() => generateOralOtp(4.5)).toThrow(RangeError);
  });

  it('normalizes whitespace, hyphens, and case', () => {
    expect(normalizeOtp('abcd-efgh')).toBe('ABCDEFGH');
    expect(normalizeOtp('  ab23 cd45  ')).toBe('AB23CD45');
    expect(isValidOtpFormat('ab23-cd45')).toBe(true);
    expect(isValidOtpFormat('AB0O1I23')).toBe(false);
    expect(isValidOtpFormat('SHORT')).toBe(false);
  });

  it('hashes with SHA-256 and verifies using timing-safe comparison', () => {
    const otp = generateOralOtp();
    const hash = hashOtp(otp);

    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(verifyOtp(otp, hash)).toBe(true);
    expect(verifyOtp(`${otp.slice(0, 4)}-${otp.slice(4)}`.toLowerCase(), hash)).toBe(true);
    expect(verifyOtp('ZZZZZZZZ', hash)).toBe(false);
    expect(verifyOtp(otp, 'not-a-valid-hex-hash')).toBe(false);
    expect(verifyOtp(otp, hash.slice(0, 32))).toBe(false);
  });
});
