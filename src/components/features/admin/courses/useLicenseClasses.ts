import { useMemo } from 'react';
import { useGetSetting } from '@/api/endpoints/settings/settings';

export function useLicenseClasses(): string[] {
  const programs = useGetSetting('training.programs');
  return useMemo(() => {
    const value = programs.data?.data?.value;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
    return Object.keys(value as Record<string, unknown>).sort();
  }, [programs.data]);
}
