import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { UserRole } from '@checklist/shared';
import type { Clock } from '../../types.js';

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_DAYS = 30;
export const SSE_TICKET_TTL_SECONDS = 60;

export interface AccessTokenClaims {
  sub: string;
  tenantId: string;
  role: UserRole;
  roles?: UserRole[];
  username: string;
  customerId: string | null;
  iat: number;
  exp: number;
}

interface StoredSseTicket {
  userId: string;
  tenantId: string;
  expiresAtMs: number;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export class TokenService {
  private readonly jwtSecret: string;
  private readonly refreshSecret: string;
  private readonly clock: Clock;
  private readonly sseTickets = new Map<string, StoredSseTicket>();

  constructor(jwtSecret: string, refreshSecret: string, clock: Clock) {
    this.jwtSecret = jwtSecret;
    this.refreshSecret = refreshSecret;
    this.clock = clock;
  }

  signAccessToken(payload: {
    userId: string;
    tenantId: string;
    role: UserRole;
    roles?: UserRole[];
    username: string;
    customerId: string | null;
  }): string {
    const nowSec = Math.floor(this.clock.now().getTime() / 1000);
    const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const claims: AccessTokenClaims = {
      sub: payload.userId,
      tenantId: payload.tenantId,
      role: payload.role,
      roles: payload.roles && payload.roles.length > 0 ? payload.roles : [payload.role],
      username: payload.username,
      customerId: payload.customerId,
      iat: nowSec,
      exp: nowSec + ACCESS_TOKEN_TTL_SECONDS,
    };
    const body = base64UrlEncode(JSON.stringify(claims));
    const signingInput = `${header}.${body}`;
    const sig = createHmac('sha256', this.jwtSecret).update(signingInput).digest('base64url');
    return `${signingInput}.${sig}`;
  }

  verifyAccessToken(token: string): AccessTokenClaims | null {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    if (!header || !body || !sig) return null;

    const expectedSig = createHmac('sha256', this.jwtSecret)
      .update(`${header}.${body}`)
      .digest('base64url');
    const sigBuf = Buffer.from(sig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }

    try {
      const parsed = JSON.parse(base64UrlDecode(body)) as Partial<AccessTokenClaims>;
      if (!parsed.sub || !parsed.tenantId || !parsed.role || !parsed.username || !parsed.exp) {
        return null;
      }
      const nowSec = Math.floor(this.clock.now().getTime() / 1000);
      if (parsed.exp <= nowSec) {
        return null;
      }
      return {
        sub: parsed.sub,
        tenantId: parsed.tenantId,
        role: parsed.role,
        roles: Array.isArray(parsed.roles) && parsed.roles.length > 0 ? parsed.roles : [parsed.role],
        username: parsed.username,
        customerId: parsed.customerId ?? null,
        iat: parsed.iat ?? 0,
        exp: parsed.exp,
      };
    } catch {
      return null;
    }
  }

  generateRefreshToken(): { token: string; hash: string; expiresAt: Date } {
    const token = randomBytes(32).toString('base64url');
    const hash = this.hashRefreshToken(token);
    const expiresAt = new Date(
      this.clock.now().getTime() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
    );
    return { token, hash, expiresAt };
  }

  hashRefreshToken(token: string): string {
    return createHmac('sha256', this.refreshSecret)
      .update(token, 'utf8')
      .digest('hex');
  }

  issueSseTicket(tenantId: string, userId: string): { ticket: string; expiresAt: string } {
    this.pruneExpiredTickets();
    const ticket = randomBytes(24).toString('base64url');
    const expiresAtMs = this.clock.now().getTime() + SSE_TICKET_TTL_SECONDS * 1000;
    this.sseTickets.set(this.hashTicket(ticket), { userId, tenantId, expiresAtMs });
    return { ticket, expiresAt: new Date(expiresAtMs).toISOString() };
  }

  consumeSseTicket(ticket: string): { tenantId: string; userId: string } | null {
    this.pruneExpiredTickets();
    const key = this.hashTicket(ticket);
    const stored = this.sseTickets.get(key);
    if (!stored) return null;
    this.sseTickets.delete(key);
    if (stored.expiresAtMs <= this.clock.now().getTime()) {
      return null;
    }
    return { tenantId: stored.tenantId, userId: stored.userId };
  }

  private hashTicket(ticket: string): string {
    return createHash('sha256').update(ticket, 'utf8').digest('hex');
  }

  private pruneExpiredTickets(): void {
    const nowMs = this.clock.now().getTime();
    for (const [k, v] of this.sseTickets.entries()) {
      if (v.expiresAtMs <= nowMs) {
        this.sseTickets.delete(k);
      }
    }
  }
}
