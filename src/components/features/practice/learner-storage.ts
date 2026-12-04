import { LICENSES, type License } from './v16j-domain';
export type Profile = { name: string; phone: string; kind: License };
export const LEARNER_PROFILE_KEY = 'dtlx360:v16j:profile';
export function readLocal<T>(key: string, fallback: T): T {
  try {
    const s = localStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : fallback;
  } catch {
    return fallback;
  }
}
export function writeLocal(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
}
export function learnerProgressKey(profile: Profile) {
  return 'dtlx360:v16j:progress:' + (profile.phone || 'guest');
}
export function readLearnerProfile(): Profile {
  const p = readLocal<Profile | null>(LEARNER_PROFILE_KEY, null);
  const guest: Profile = { name: 'Học viên khách', phone: '', kind: 'B' };
  if (
    p &&
    typeof p.name === 'string' &&
    p.name.trim() &&
    typeof p.phone === 'string' &&
    /^0\d{9}$/.test(p.phone) &&
    LICENSES.includes(p.kind)
  )
    return p;
  if (p && p.phone === '' && LICENSES.includes(p.kind)) guest.kind = p.kind;
  const saved = readLocal<License>(learnerProgressKey(guest) + ':kind', guest.kind);
  if (LICENSES.includes(saved)) guest.kind = saved;
  return guest;
}
