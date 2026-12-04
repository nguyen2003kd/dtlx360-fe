import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LEARNER_PROFILE_KEY,
  learnerProgressKey,
  readLearnerProfile,
  readLocal,
  writeLocal,
  type Profile,
} from '@/components/features/practice/learner-storage';
describe('guest-first learner profiles', () => {
  beforeEach(() => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
    });
  });
  afterEach(() => vi.unstubAllGlobals());
  it('defaults to a guest without requiring a stored profile', () => {
    const p = readLearnerProfile();
    expect(p).toEqual({ name: 'Học viên khách', phone: '', kind: 'B' });
    expect(learnerProgressKey(p)).toBe('dtlx360:v16j:progress:guest');
  });
  it('restores guest progress and license separately from named profiles', () => {
    const guest = readLearnerProfile(),
      key = learnerProgressKey(guest);
    writeLocal(key + ':answers', { 1: 2 });
    writeLocal(key + ':saved', [1]);
    writeLocal(key + ':kind', 'C1');
    const named: Profile = { name: 'Test learner', phone: '0900000000', kind: 'B' };
    writeLocal(LEARNER_PROFILE_KEY, named);
    expect(readLearnerProfile()).toEqual(named);
    expect(readLocal(learnerProgressKey(named) + ':answers', {})).toEqual({});
    writeLocal(learnerProgressKey(named) + ':answers', { 2: 1 });
    writeLocal(LEARNER_PROFILE_KEY, null);
    expect(readLearnerProfile().kind).toBe('C1');
    expect(readLocal(key + ':answers', {})).toEqual({ 1: 2 });
    expect(readLocal(key + ':saved', [])).toEqual([1]);
    expect(readLocal(learnerProgressKey(named) + ':answers', {})).toEqual({ 2: 1 });
  });
  it('falls back to guest for a malformed or stale profile', () => {
    writeLocal(LEARNER_PROFILE_KEY, { name: 'Invalid', phone: 'abc', kind: 'B' });
    expect(readLearnerProfile().phone).toBe('');
    localStorage.setItem(LEARNER_PROFILE_KEY, '{bad');
    expect(readLearnerProfile().phone).toBe('');
  });
  it('works without browser storage', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(readLearnerProfile().phone).toBe('');
    expect(() => writeLocal('x', {})).not.toThrow();
  });
});
