import { StatusBadge } from '@/components/features/admin/common';

import { INSTRUCTOR_STATUS_LABELS } from './instructor-meta';

export const instructorStatusBadge = (s?: string) => {
  const meta = (s && INSTRUCTOR_STATUS_LABELS[s]) || { label: s || '—', tone: 'muted' as const };
  return <StatusBadge label={meta.label} tone={meta.tone} />;
};
