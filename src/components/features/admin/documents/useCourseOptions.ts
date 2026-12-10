import { useMemo } from 'react';
import { useListCourses } from '@/api/endpoints/courses/courses';

export function useCourseOptions(enabled: boolean) {
  const q = useListCourses({ per_page: 100, sort: 'code' }, { query: { enabled } });
  return useMemo(
    () => (q.data?.data ?? []).map((c) => ({ id: c.id!, label: `${c.code} — ${c.name ?? ''}` })),
    [q.data],
  );
}
