import { StatusBadge } from '@/components/features/admin/common';

import { VEHICLE_STATUS_LABELS } from './vehicle-meta';

export const vehicleStatusBadge = (s?: string) => {
  const meta = (s && VEHICLE_STATUS_LABELS[s]) || { label: s || '—', tone: 'muted' as const };
  return <StatusBadge label={meta.label} tone={meta.tone} />;
};
