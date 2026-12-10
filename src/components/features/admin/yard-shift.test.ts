import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// [BUG-04] Ca tập sân chỉ có SANG/CHIEU — BE yardShiftHour + OpenAPI
// enum đều không có "TOI". Option "Tối" từng gửi giá trị không hợp
// lệ → 400. Source-scan giữ regression: không được đưa ca Tối lại.
const src = readFileSync(resolve(__dirname, 'portals/teacher/TeacherYardSection.tsx'), 'utf-8');

describe('BUG-04: ca tập sân chỉ SANG/CHIEU', () => {
  it('không còn option gửi giá trị TOI', () => {
    expect(src).not.toContain('value="TOI"');
  });

  it('vẫn giữ đúng 2 ca hợp lệ', () => {
    expect(src).toContain('value="SANG"');
    expect(src).toContain('value="CHIEU"');
  });
});
