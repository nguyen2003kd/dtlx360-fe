import { describe, expect, it } from 'vitest';
import {
  parseLoginResponse,
  parseRefreshResponse,
  parseCurrentUserResponse,
} from '@/lib/auth-contract';

const tokens = {
  access_token: 'access',
  refresh_token: 'refresh',
  token_type: 'Bearer',
  expires_in: 900,
};

describe('backend auth contract', () => {
  it('maps token rotation and first-password flag', () => {
    const session = parseLoginResponse({
      data: {
        tokens,
        user: {
          id: 'user-1',
          username: 'admin',
          full_name: 'Administrator',
          role: 'SYSTEM_ADMIN',
          must_change_pwd: true,
        },
      },
    });
    expect(session).toMatchObject({
      accessToken: 'access',
      refreshToken: 'refresh',
      mustChangePassword: true,
      user: { id: 'user-1', name: 'Administrator', role: 'SYSTEM_ADMIN' },
    });
    expect(session.expiresAt).toBeGreaterThan(Date.now());
    expect(parseRefreshResponse({ data: tokens })).toMatchObject({
      accessToken: 'access',
      refreshToken: 'refresh',
    });
  });
  it('rejects incomplete or invalid token envelopes', () => {
    expect(() => parseRefreshResponse({ data: { ...tokens, refresh_token: '' } })).toThrow();
    expect(() => parseRefreshResponse({ data: { ...tokens, expires_in: -1 } })).toThrow();
  });
});

describe('current user contract', () => {
  const user = {
    id: 'user-1',
    username: 'admin',
    full_name: 'Administrator',
    role: 'SYSTEM_ADMIN',
    must_change_pwd: false,
    is_active: true,
    extra_permissions: ['student:read'],
  };

  it('maps the live account profile without creating a new token session', () => {
    expect(parseCurrentUserResponse({ data: user })).toEqual({
      user: {
        id: 'user-1',
        username: 'admin',
        name: 'Administrator',
        role: 'SYSTEM_ADMIN',
        linkedEntityId: undefined,
        extraPermissions: ['student:read'],
      },
      mustChangePassword: false,
    });
  });

  it('rejects inactive accounts or malformed response envelopes', () => {
    expect(() => parseCurrentUserResponse({ data: { ...user, is_active: false } })).toThrow();
    expect(() => parseCurrentUserResponse({ data: {} })).toThrow();
  });
});
