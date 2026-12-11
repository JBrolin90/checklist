import { z } from 'zod';
import { SUPPORTED_LOCALES, USER_ROLES } from '../types.js';

export const userRoleSchema = z.enum(USER_ROLES);
export const supportedLocaleSchema = z.enum(SUPPORTED_LOCALES);

export const usernameSchema = z
  .string()
  .trim()
  .min(3)
  .max(64)
  .regex(/^[a-zA-Z0-9._-]+$/, 'Username may contain letters, numbers, dot, underscore, or hyphen');

export const passwordSchema = z.string().min(8).max(128);

export const otpSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]+/g, '').toUpperCase())
  .pipe(
    z
      .string()
      .length(8, 'OTP must be 8 characters')
      .regex(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/, 'OTP contains invalid characters'),
  );

export const inviteUserRequestSchema = z
  .object({
    username: usernameSchema,
    displayName: z.string().trim().min(1).max(120),
    givenName: z.string().trim().min(1).max(100).nullable().optional(),
    familyName: z.string().trim().min(1).max(100).nullable().optional(),
    role: userRoleSchema,
    customerId: z.string().uuid().nullable().optional(),
    preferredLanguage: supportedLocaleSchema.nullable().optional(),
    email: z.string().trim().email().max(255).nullable().optional(),
    phone: z.string().trim().min(4).max(32).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'customer' && !data.customerId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customerId'],
        message: 'customerId is required when inviting a customer user',
      });
    }
  });

export const inviteUserResponseSchema = z.object({
  userId: z.string().uuid(),
  username: z.string(),
  otp: z.string().length(8),
  expiresAt: z.string().datetime(),
});

export const activateAccountRequestSchema = z.object({
  username: usernameSchema,
  otp: otpSchema,
  newPassword: passwordSchema,
  preferredLanguage: supportedLocaleSchema.optional(),
});

export const loginRequestSchema = z.object({
  username: usernameSchema,
  password: z.string().min(1).max(128),
});

export const refreshTokenRequestSchema = z.object({
  refreshToken: z.string().min(16).max(512),
});

export const logoutRequestSchema = z.object({
  refreshToken: z.string().min(16).max(512).optional(),
});

export const updatePreferencesRequestSchema = z.object({
  preferredLanguage: supportedLocaleSchema.nullable(),
});

export const userSummarySchema = z.object({
  id: z.string().uuid(),
  tenantId: z.string().uuid(),
  username: z.string(),
  displayName: z.string(),
  givenName: z.string().nullable().optional(),
  familyName: z.string().nullable().optional(),
  role: userRoleSchema,
  customerId: z.string().uuid().nullable(),
  preferredLanguage: supportedLocaleSchema.nullable(),
  isActive: z.boolean(),
});

export const authTokensResponseSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresInSeconds: z.number().int().positive(),
  user: userSummarySchema,
});

export const sseTicketResponseSchema = z.object({
  ticket: z.string().min(16),
  expiresAt: z.string().datetime(),
});

export type InviteUserRequest = z.infer<typeof inviteUserRequestSchema>;
export type InviteUserResponse = z.infer<typeof inviteUserResponseSchema>;
export type ActivateAccountRequest = z.infer<typeof activateAccountRequestSchema>;
export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type RefreshTokenRequest = z.infer<typeof refreshTokenRequestSchema>;
export type LogoutRequest = z.infer<typeof logoutRequestSchema>;
export type UpdatePreferencesRequest = z.infer<typeof updatePreferencesRequestSchema>;
export type AuthTokensResponse = z.infer<typeof authTokensResponseSchema>;
export type SseTicketResponse = z.infer<typeof sseTicketResponseSchema>;
