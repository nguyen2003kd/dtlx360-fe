import { useState, useEffect, useMemo } from 'react';
export type TableLayout = 'auto' | 'table' | 'cards';
export interface TablePreferences {
  hidden: string[];
  layout: TableLayout;
  pageSize?: number;
  sorting?: { id: string; desc: boolean }[];
}
export const defaultTablePreferences: TablePreferences = { hidden: [], layout: 'auto' };
export function sanitizeTablePreferences(value: unknown, ids: readonly string[]): TablePreferences {
  const raw = (value && typeof value === 'object' ? value : {}) as Partial<TablePreferences>;
  const hidden = Array.isArray(raw.hidden)
    ? [
        ...new Set(
          raw.hidden.filter((x) => typeof x === 'string' && ids.includes(x) && x !== 'actions'),
        ),
      ]
    : [];
  return {
    hidden: ids.every((id) => hidden.includes(id)) ? [] : hidden,
    layout: raw.layout === 'table' || raw.layout === 'cards' ? raw.layout : 'auto',
    pageSize: [10, 20, 50, 100].includes(raw.pageSize ?? 0) ? raw.pageSize : undefined,
    sorting: Array.isArray(raw.sorting)
      ? raw.sorting
          .filter((item) => item && ids.includes(item.id) && typeof item.desc === 'boolean')
          .map((item) => ({ id: item.id, desc: item.desc }))
          .slice(0, 5)
      : undefined,
  };
}
// Only visual preferences; never persist row values, search text, filters containing PII, or selection.
function readTablePreferences(
  key: string,
  ids: readonly string[],
  enabled: boolean,
): TablePreferences {
  try {
    return enabled
      ? sanitizeTablePreferences(JSON.parse(localStorage.getItem(key) ?? 'null'), ids)
      : defaultTablePreferences;
  } catch {
    return defaultTablePreferences;
  }
}
export function useTablePreferences(key: string, ids: readonly string[], enabled = true) {
  const storageKey = 'dtlx360:table:v4:' + key;
  const signature = JSON.stringify(ids);
  const validIds = useMemo(() => JSON.parse(signature) as string[], [signature]);
  const read = () => readTablePreferences(storageKey, validIds, enabled);
  const [state, setState] = useState(() => ({ key: storageKey, value: read() }));
  const value = useMemo(
    () =>
      state.key === storageKey
        ? sanitizeTablePreferences(state.value, validIds)
        : readTablePreferences(storageKey, validIds, enabled),
    [state, storageKey, validIds, enabled],
  );
  useEffect(() => {
    if (!enabled || state.key !== storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(state.value));
    } catch {
      /* unavailable storage */
    }
  }, [enabled, state, storageKey]);
  const update = (patch: Partial<TablePreferences>) =>
    setState({ key: storageKey, value: sanitizeTablePreferences({ ...value, ...patch }, ids) });
  return {
    value,
    update,
    reset: () => setState({ key: storageKey, value: defaultTablePreferences }),
  };
}
export function tablePreferenceKey(explicit: string | undefined, ids: readonly string[]) {
  return (
    explicit ??
    (typeof window === 'undefined' ? 'ssr' : window.location.pathname) + ':' + ids.join('|')
  );
}
