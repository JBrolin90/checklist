import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { testHemsConnection, type HemsSqlConfig } from '@checklist/hems-sync';
import { updateHemsConnectionSettingsSchema } from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { badRequest, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';

const testOverrideSchema = z
  .object({
    host: z.string().trim().min(1).max(255).optional(),
    port: z.number().int().min(1).max(65535).optional(),
    database: z.string().trim().min(1).max(128).optional(),
    user: z.string().trim().min(1).max(128).optional(),
    password: z.string().max(256).optional(),
    trustServerCertificate: z.boolean().optional(),
  })
  .optional();

function deriveKey(seed: string): Buffer {
  return crypto.createHash('sha256').update(seed).digest();
}

export function encryptSecret(plaintext: string, seed: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveKey(seed), iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`;
}

export function decryptSecret(encoded: string, seed: string): string {
  const [ivB64, tagB64, dataB64] = encoded.split(':');
  if (!ivB64 || !tagB64 || !dataB64) throw new Error('Invalid encrypted secret format');
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    deriveKey(seed),
    Buffer.from(ivB64, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}

export interface MaskedHemsSettings {
  host: string;
  port: number;
  database: string;
  user: string;
  hasPassword: boolean;
  trustServerCertificate: boolean;
  source: 'db' | 'env' | 'none';
}

export async function resolveTenantHemsConfig(
  ctx: ApiContext,
  tenantId: string,
): Promise<{ config: HemsSqlConfig | null; source: 'db' | 'env' | 'none'; masked: MaskedHemsSettings }> {
  const tenant = await ctx.repos.auth.findTenantById(tenantId);
  const envCfg = ctx.config.hemsSql;

  if (tenant?.hemsSqlHost) {
    const dbPassword = tenant.hemsSqlPasswordEnc
      ? decryptSecret(tenant.hemsSqlPasswordEnc, ctx.config.jwtSecret)
      : (envCfg?.password ?? '');
    const host = tenant.hemsSqlHost;
    const port = tenant.hemsSqlPort ?? 1433;
    const database = tenant.hemsSqlDatabase ?? 'HEMS_Econ';
    const user = tenant.hemsSqlUser ?? '';
    const trustServerCertificate = tenant.hemsSqlTrustCert ?? true;
    const config: HemsSqlConfig | null =
      host && user && dbPassword
        ? { host, port, database, user, password: dbPassword, trustServerCertificate }
        : null;
    return {
      config,
      source: 'db',
      masked: {
        host,
        port,
        database,
        user,
        hasPassword: Boolean(dbPassword),
        trustServerCertificate,
        source: 'db',
      },
    };
  }

  if (envCfg) {
    return {
      config: envCfg,
      source: 'env',
      masked: {
        host: envCfg.host,
        port: envCfg.port,
        database: envCfg.database,
        user: envCfg.user,
        hasPassword: Boolean(envCfg.password),
        trustServerCertificate: envCfg.trustServerCertificate,
        source: 'env',
      },
    };
  }

  return {
    config: null,
    source: 'none',
    masked: {
      host: '',
      port: 1433,
      database: 'HEMS_Econ',
      user: '',
      hasPassword: false,
      trustServerCertificate: true,
      source: 'none',
    },
  };
}

export async function registerAdminHemsRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.get(
    '/api/v1/admin/settings/hems',
    { preHandler: requireRole('sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const resolved = await resolveTenantHemsConfig(ctx, actor.tenantId);
      return { settings: resolved.masked };
    },
  );

  app.put(
    '/api/v1/admin/settings/hems',
    { preHandler: requireRole('sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(updateHemsConnectionSettingsSchema, request.body);
      const tenant = await ctx.repos.auth.findTenantById(actor.tenantId);
      let passwordEnc = tenant?.hemsSqlPasswordEnc ?? null;

      if (body.password && body.password.length > 0) {
        passwordEnc = encryptSecret(body.password, ctx.config.jwtSecret);
      } else if (!passwordEnc && ctx.config.hemsSql?.password) {
        passwordEnc = encryptSecret(ctx.config.hemsSql.password, ctx.config.jwtSecret);
      }

      if (!passwordEnc) {
        throw badRequest('SQL password is required when no existing password is configured');
      }

      await ctx.repos.auth.updateTenantHemsConfig(actor.tenantId, {
        hemsSqlHost: body.host,
        hemsSqlPort: body.port,
        hemsSqlDatabase: body.database,
        hemsSqlUser: body.user,
        hemsSqlPasswordEnc: passwordEnc,
        hemsSqlTrustCert: body.trustServerCertificate,
      });

      const resolved = await resolveTenantHemsConfig(ctx, actor.tenantId);
      return { settings: resolved.masked };
    },
  );

  app.post(
    '/api/v1/admin/settings/hems/test',
    { preHandler: requireRole('sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const override = parseOrThrow(testOverrideSchema, request.body ?? undefined);
      const resolved = await resolveTenantHemsConfig(ctx, actor.tenantId);
      const base = resolved.config;

      const effective: HemsSqlConfig = {
        host: override?.host ?? base?.host ?? '',
        port: override?.port ?? base?.port ?? 1433,
        database: override?.database ?? base?.database ?? 'HEMS_Econ',
        user: override?.user ?? base?.user ?? '',
        password: override?.password && override.password.length > 0 ? override.password : (base?.password ?? ''),
        trustServerCertificate: override?.trustServerCertificate ?? base?.trustServerCertificate ?? true,
      };

      if (!effective.host || !effective.user || !effective.password) {
        return { ok: false, error: 'Host, username, and password are required to test the connection.' };
      }

      return testHemsConnection(effective);
    },
  );
}
