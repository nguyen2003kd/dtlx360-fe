import { ListStudentsAlert } from '@/api/models';
import { workflowStepLabel } from '@/lib/workflow-steps';

export const ALERT_GROUPS: Array<[ListStudentsAlert, string]> = [
  [ListStudentsAlert.health_check_expired, 'Khám SK hết hạn'],
  [ListStudentsAlert.dossier_incomplete, 'Hồ sơ chưa đủ'],
  [ListStudentsAlert.c08_violations, 'Vi phạm C08'],
  [ListStudentsAlert.ekyc_unverified, 'Chưa xác thực định danh'],
  [ListStudentsAlert.progress_below_standard, 'Tiến độ thấp'],
  [ListStudentsAlert.cccd_address_changed, 'CCCD đổi địa chỉ'],
];

export function stepLabel(step?: number) {
  return workflowStepLabel(step);
}

// ---------- Student form (create/edit — hồ sơ gốc) ----------
