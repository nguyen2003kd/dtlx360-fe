import { useMemo } from 'react';
import { useGetSetting } from '@/api/endpoints/settings/settings';

export function useFeeCatalog() {
  const q = useGetSetting('fees.schedule');
  return useMemo(() => {
    const value = q.data?.data?.value;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
    return Object.entries(value as Record<string, { name?: string; amount?: number }>)
      .map(([code, v]) => ({ code, name: v?.name ?? code, amount: v?.amount ?? 0 }))
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [q.data]);
}
