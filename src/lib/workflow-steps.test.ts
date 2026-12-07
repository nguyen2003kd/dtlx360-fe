import { describe, expect, it } from 'vitest';
import { WORKFLOW_STEP_LABELS, workflowStepLabel } from './workflow-steps';

// [BUG-01] Nhãn 9 bước phải khớp HDSD tr.31 và BE workflow.go
// (StepIntake..StepPassed) — trước đây FE lệch 1 bước (bước 5 hiển
// thị "Đường trường" thay vì "Xét tốt nghiệp").
describe('workflow-steps (HDSD tr.31)', () => {
  it('đủ 9 bước theo thứ tự tài liệu', () => {
    expect(WORKFLOW_STEP_LABELS).toEqual([
      'Tiếp nhận hồ sơ',
      'Báo cáo 1 – chờ khai giảng',
      'Học lý thuyết trực tuyến',
      'Học cabin và DAT',
      'Xét tốt nghiệp',
      'Đăng ký sát hạch',
      'Chờ sát hạch',
      'Thi lại',
      'Đạt – chờ cấp GPLX',
    ]);
  });

  it('format "N · nhãn" cho mọi bước hợp lệ', () => {
    expect(workflowStepLabel(1)).toBe('1 · Tiếp nhận hồ sơ');
    expect(workflowStepLabel(5)).toBe('5 · Xét tốt nghiệp');
    expect(workflowStepLabel(8)).toBe('8 · Thi lại');
    expect(workflowStepLabel(9)).toBe('9 · Đạt – chờ cấp GPLX');
  });

  it('bước ngoài phạm vi / null trả về "—"', () => {
    expect(workflowStepLabel(0)).toBe('—');
    expect(workflowStepLabel(10)).toBe('—');
    expect(workflowStepLabel(null)).toBe('—');
    expect(workflowStepLabel(undefined)).toBe('—');
  });
});
