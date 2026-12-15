import { afterEach, describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { AdmissionsLanding } from '@/components/features/practice/AdmissionsLanding';
import { PublicSiteShell } from '@/components/features/practice/PublicSiteShell';
import { useAuthStore } from '@/stores/auth';
import { defaultHomePathForRole } from '@/auth/permissions';

const renderShell = (phone = '') =>
  renderToStaticMarkup(
    <MemoryRouter>
      <PublicSiteShell
        activeMode="home"
        profile={{ name: 'Học viên mẫu', phone, kind: 'B' }}
        onEnterProfile={() => {}}
        onLogoutProfile={() => {}}
        onNavigateMode={() => {}}
      >
        <div>Nội dung công khai</div>
      </PublicSiteShell>
    </MemoryRouter>,
  );

afterEach(() => useAuthStore.getState().setUnauthenticated());

describe('public site account state', () => {
  it('offers system login to guests', () => {
    useAuthStore.getState().setUnauthenticated();
    expect(renderShell()).toContain('Đăng nhập hệ thống');
    expect(renderShell()).not.toContain('aria-label="Tài khoản"');
  });

  it('recognizes authenticated users without a local learner profile', () => {
    useAuthStore.getState().setAuthenticated({ role: 'SYSTEM_ADMIN', full_name: 'Tài khoản mẫu' });
    const html = renderShell();
    expect(html).toContain('aria-label="Tài khoản"');
    expect(html).not.toContain('Đăng nhập');
    expect(html).toContain('href="' + defaultHomePathForRole('SYSTEM_ADMIN') + '"');
  });

  it('links students to their permitted workspace rather than the admin home', () => {
    useAuthStore.getState().setAuthenticated({ role: 'STUDENT' });
    expect(renderShell()).toContain('href="' + defaultHomePathForRole('STUDENT') + '"');
  });

  it('preserves mandatory password change', () => {
    useAuthStore.getState().setAuthenticated({ role: 'SYSTEM_ADMIN', must_change_pwd: true });
    expect(renderShell()).toContain('href="/change-password"');
  });

  it('keeps system login available even when a legacy learner profile exists', () => {
    useAuthStore.getState().setUnauthenticated();
    const html = renderShell('0900000000');
    expect(html).not.toContain('Đổi học viên');
    expect(html).toContain('Đăng nhập hệ thống');
  });

  it('does not flash a login link while restoring a session', () => {
    useAuthStore.setState({ status: 'initializing', user: null });
    const html = renderShell();
    expect(html).toContain('Đang kiểm tra');
    expect(html).not.toContain('Đăng nhập');
  });
});

describe('public header navigation', () => {
  it('shows only home and admissions in public navigation', () => {
    const html = renderShell();
    const header = html.match(/<header\b[^>]*>[\s\S]*?<\/header>/)?.[0] ?? '';
    expect(header).toContain('Trang chủ');
    expect(header).toContain('Tuyển sinh');
    for (const label of ['Lý thuyết', 'Thi thử', 'Thực hành', 'Hạng GPLX', 'Tài liệu']) {
      expect(header).not.toContain(label);
    }
    expect(html).not.toContain('Mở bộ câu hỏi');
    expect(html).not.toContain('Ngân hàng câu hỏi');
    expect(html).toContain('Tra cứu hồ sơ');
  });
});

it('renders an admissions-only landing without learning entry points', () => {
  const html = renderToStaticMarkup(<MemoryRouter><AdmissionsLanding /></MemoryRouter>);
  expect(html).toContain('href="/tuyen-sinh"');
  expect(html).toContain('href="/tuyen-sinh/tra-cuu"');
  for (const label of ['Tiếp tục học', 'Thi thử GPLX', 'Chọn hạng bằng của bạn', 'Ngân hàng câu hỏi', 'Khám phá thực hành', 'Tìm hiểu 15 hạng GPLX', 'Tài liệu hỗ trợ học viên', 'Xem tiến độ học tập']) {
    expect(html).not.toContain(label);
  }
});