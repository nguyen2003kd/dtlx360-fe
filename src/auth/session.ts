import type { TokenPair, User } from '@/api/models';

/**
 * Session persistence. The backend contract returns bearer tokens in
 * the response body (no HttpOnly cookie support documented), so the
 * session is kept in localStorage — shared across tabs on purpose:
 * the `storage` event synchronises logout/login between tabs and the
 * refresh lock prevents parallel token rotation (reuse detection
 * would revoke the whole session).
 */
export const SESSION_STORAGE_KEY = 'dtlx360.auth';

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  /** Epoch ms when the access token should be refreshed. */
  expiresAt: number;
  user?: User;
}

const EXPIRY_SKEW_MS = 30_000;

export function getStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (!parsed?.accessToken || !parsed.refreshToken) return null;
    return {
      accessToken: parsed.accessToken,
      refreshToken: parsed.refreshToken,
      expiresAt: typeof parsed.expiresAt === 'number' ? parsed.expiresAt : 0,
      user: parsed.user,
    };
  } catch {
    return null;
  }
}

export function saveTokens(pair: TokenPair, user?: User): StoredSession | null {
  if (!pair.access_token || !pair.refresh_token) return null;
  const previous = getStoredSession();
  const session: StoredSession = {
    accessToken: pair.access_token,
    refreshToken: pair.refresh_token,
    expiresAt: Date.now() + (pair.expires_in ?? 0) * 1000,
    user: user ?? previous?.user,
  };
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  return session;
}

export function saveUser(user: User) {
  const session = getStoredSession();
  if (!session) return;
  session.user = user;
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}

export function clearStoredSession() {
  localStorage.removeItem(SESSION_STORAGE_KEY);
}

/** true when the access token is expired or within the skew window. */
export function accessTokenExpiring(session: StoredSession, skewMs = EXPIRY_SKEW_MS): boolean {
  return Date.now() >= session.expiresAt - skewMs;
}
