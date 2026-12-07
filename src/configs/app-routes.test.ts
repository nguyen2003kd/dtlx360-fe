import { describe, expect, it } from 'vitest';
import { adminPagePath, adminReturnPath, appRoutes, canPreviewAdmin } from './app-routes';
import { pageTitle, robotsDirective } from '@/lib/seo';

describe('admin route policy', () => {
  it('uses the admin login and canonical overview paths', () => {
    expect(appRoutes.login).toBe('/admin/login');
    expect(adminPagePath()).toBe('/admin');
    expect(adminPagePath('overview')).toBe('/admin');
    expect(adminPagePath('students')).toBe('/admin/students');
  });
  it('allows isolated demo only without API config or via the demo flag', () => {
    expect(canPreviewAdmin(false, false)).toBe(true);
    expect(canPreviewAdmin(false, true)).toBe(true);
    expect(canPreviewAdmin(true, true)).toBe(true);
    expect(canPreviewAdmin(true, false)).toBe(false);
    expect(adminPagePath('overview', true)).toBe('/admin/demo');
    expect(adminPagePath('students', true)).toBe('/admin/demo/students');
    expect(adminReturnPath('/admin/demo')).toBe('/admin');
    expect(adminReturnPath('/admin/change-password')).toBe('/admin');
    expect(robotsDirective('/admin/demo', true)).toBe('noindex, nofollow');
  });
  it('preserves valid admin return paths and query strings', () => {
    expect(adminReturnPath('/admin')).toBe('/admin');
    expect(adminReturnPath('/admin/students?search=test')).toBe('/admin/students?search=test');
  });
  it.each([
    undefined,
    null,
    '/',
    '/login',
    '/admin/login',
    '/admin/login?next=x',
    '//example.com',
    'https://example.com',
    '/admin/../login',
    '/admin/%2e%2e',
    '/admin\\evil',
    '/admin/LOGIN',
  ])('rejects unsafe return path %s', (value) => {
    expect(adminReturnPath(value)).toBe('/admin');
  });
  it('excludes the admin login from public indexing', () => {
    expect(pageTitle('/admin/login')).toContain('Đăng nhập');
    expect(robotsDirective('/admin/login', true)).toBe('noindex, nofollow');
  });
});
