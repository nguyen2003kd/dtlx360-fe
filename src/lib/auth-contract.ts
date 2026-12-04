import { z } from 'zod';
import type { AuthSession, AuthTokens, AuthUser } from '@/types/auth';

const tokenPair = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  token_type: z.literal('Bearer'),
  expires_in: z.number().int().positive(),
});

const userSchema = z.object({
  id: z.string().min(1),
  username: z.string(),
  full_name: z.string(),
  role: z.string(),
  linked_entity_id: z.string().nullish(),
  extra_permissions: z.array(z.string()).optional(),
  must_change_pwd: z.boolean(),
  is_active: z.boolean().optional(),
});

const loginResponse = z.object({ data: z.object({ tokens: tokenPair, user: userSchema }) });
const currentUserResponse = z.object({ data: userSchema.extend({ is_active: z.literal(true) }) });

function mapTokens(tokens: z.infer<typeof tokenPair>): AuthTokens {
  return {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: Date.now() + tokens.expires_in * 1000,
  };
}

function mapUser(user: z.infer<typeof userSchema>): AuthUser {
  return {
    id: user.id,
    name: user.full_name,
    username: user.username,
    role: user.role,
    linkedEntityId: user.linked_entity_id,
    extraPermissions: user.extra_permissions ?? [],
  };
}

export function parseRefreshResponse(response: unknown): AuthTokens {
  return mapTokens(z.object({ data: tokenPair }).parse(response).data);
}

export function parseLoginResponse(response: unknown): AuthSession {
  const { tokens, user } = loginResponse.parse(response).data;
  if (user.is_active === false) throw new Error('Tài khoản đã bị khóa.');
  return { ...mapTokens(tokens), mustChangePassword: user.must_change_pwd, user: mapUser(user) };
}

export interface CurrentUserProfile {
  user: AuthUser;
  mustChangePassword: boolean;
}

export function parseCurrentUserResponse(response: unknown): CurrentUserProfile {
  const user = currentUserResponse.parse(response).data;
  return { user: mapUser(user), mustChangePassword: user.must_change_pwd };
}
