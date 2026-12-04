import { beforeEach, describe, expect, it, vi } from 'vitest';

const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('axios', () => ({ default: { post } }));

const storage = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => storage.get(k) ?? null,
  setItem: (k: string, v: unknown) => void storage.set(k, String(v)),
  removeItem: (k: string) => void storage.delete(k),
});

import { refreshSession } from './refresh';
import { clearStoredSession, saveTokens, getStoredSession } from './session';

const rotated = (n: number) => ({
  data: { data: { access_token: `a${n}`, refresh_token: `r${n}`, expires_in: 900 } },
});

describe('single-flight refresh', () => {
  beforeEach(() => {
    post.mockReset();
    clearStoredSession();
    saveTokens({ access_token: 'a0', refresh_token: 'r0', expires_in: -1 });
  });

  it('rejects without a stored session', async () => {
    clearStoredSession();
    await expect(refreshSession()).rejects.toMatchObject({ status: 401 });
    expect(post).not.toHaveBeenCalled();
  });

  it('dedupes concurrent refresh calls into one request', async () => {
    let release!: (v: unknown) => void;
    post.mockImplementationOnce(
      () => new Promise((resolve) => (release = () => resolve(rotated(1)))),
    );
    const [p1, p2, p3] = [refreshSession(), refreshSession(), refreshSession()];
    release(rotated(1));
    const [s1, s2, s3] = await Promise.all([p1, p2, p3]);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/auth/refresh'),
      { refresh_token: 'r0' },
      expect.objectContaining({ timeout: expect.any(Number) }),
    );
    for (const s of [s1, s2, s3]) expect(s.accessToken).toBe('a1');
    expect(getStoredSession()?.refreshToken).toBe('r1');
  });

  it('rotates again on the next expiry window', async () => {
    post.mockResolvedValue(rotated(1));
    await refreshSession();
    const next = await refreshSession();
    expect(post).toHaveBeenCalledTimes(2);
    expect(post).toHaveBeenLastCalledWith(
      expect.any(String),
      { refresh_token: 'r1' },
      expect.any(Object),
    );
    expect(next.refreshToken).toBe('r1');
  });

  it('adopts tokens rotated by another tab instead of reusing', async () => {
    // Another tab rotated r0 -> r9 while this tab was mid-flight.
    post.mockImplementation(async () => {
      saveTokens({ access_token: 'a9', refresh_token: 'r9', expires_in: 900 });
      return rotated(1);
    });
    const session = await refreshSession();
    expect(post).toHaveBeenCalledTimes(1);
    expect(session.refreshToken).toBe('r9');
  });

  it('never resurrects a session cleared by logout during refresh', async () => {
    // Logout wipes storage while the refresh request is still in
    // flight — a late response must not write tokens back.
    post.mockImplementation(async () => {
      clearStoredSession();
      return rotated(1);
    });
    await expect(refreshSession()).rejects.toMatchObject({ status: 401 });
    expect(getStoredSession()).toBeNull();
  });
});
