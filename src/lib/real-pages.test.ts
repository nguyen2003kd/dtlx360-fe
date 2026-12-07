import { describe, expect, it } from 'vitest';
import { realPages, REAL_PAGE_IDS } from './real-pages';

// [BUG-02] Demo Mode tuyệt đối không gọi API thật — tập trang "real"
// phải rỗng khi demoMode=true, kể cả khi trình duyệt đang có phiên
// đăng nhập hợp lệ.
describe('realPages (demo isolation)', () => {
  it('demoMode=true → không trang nào được chạm API', () => {
    expect(realPages(true).size).toBe(0);
  });

  it('phiên thật → đủ danh sách trang API', () => {
    const pages = realPages(false);
    expect(pages.size).toBe(REAL_PAGE_IDS.length);
    for (const id of ['finance', 'documents', 'regulations', 'my-learning']) {
      expect(pages.has(id)).toBe(true);
    }
  });

  it('không có id trùng trong danh sách', () => {
    expect(new Set(REAL_PAGE_IDS).size).toBe(REAL_PAGE_IDS.length);
  });
});
