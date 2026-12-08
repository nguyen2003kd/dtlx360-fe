import { useSyncExternalStore } from 'react';
let sequence = 0;
const active = new Set<number>();
const listeners = new Set<() => void>();
function publish() {
  listeners.forEach((fn) => fn());
}
export function beginActionProgress() {
  const id = ++sequence;
  active.add(id);
  publish();
  return id;
}
export function endActionProgress(id: number | undefined) {
  if (id !== undefined && active.delete(id)) publish();
}
export function getActiveActionCount() {
  return active.size;
}
export function subscribeActionProgress(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function useActionProgress() {
  return useSyncExternalStore(subscribeActionProgress, getActiveActionCount, () => 0);
}
