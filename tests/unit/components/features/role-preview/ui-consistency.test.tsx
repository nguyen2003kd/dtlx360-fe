import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import {
  organizeAdminNavigation,
  normalizeNavigationText,
} from '@/components/layout/navigation-presentation';
import { PipelineOverview } from '@/components/features/admin/PipelineOverview';
import {
  PREVIEW_ROLES,
  previewGroups,
  roleDefinition,
} from '@/components/features/role-preview/role-preview-model';
import RolePreviewScreen from '@/components/features/role-preview/RolePreviewScreen';
import { adminNavigationIcons } from '@/components/layout/admin-navigation';
import { DataTable } from '@/components/shared/DataTable';
import { MetricCard } from '@/components/features/admin/MetricCard';
import { PortalBanner, PortalMetric } from '@/components/features/admin/PortalPresentation';

describe('admin design system regression', () => {
  it('regroups only existing permitted links; no route is added or lost', () => {
    for (const role of PREVIEW_ROLES) {
      const items = previewGroups(role).flatMap((g) =>
        g.pages.map((p) => ({
          id: p.id,
          label: p.label,
          to: '/admin/' + p.id,
          icon: adminNavigationIcons[p.id],
        })),
      );
      const grouped = organizeAdminNavigation([{ title: 'Chức năng', items }]).flatMap(
        (g) => g.items,
      );
      expect(grouped).toHaveLength(items.length);
      expect(new Set(grouped)).toEqual(new Set(items));
    }
    expect(normalizeNavigationText('Đào tạo – HỌC VIÊN')).toBe('dao tao – hoc vien');
  });
  it('renders real pipeline counts but never invents preview progress', () => {
    const unknown = renderToStaticMarkup(<PipelineOverview title="Đào tạo" labels={['A', 'B']} />);
    expect(unknown).not.toContain('role="progressbar"');
    const actual = renderToStaticMarkup(
      <PipelineOverview title="Đào tạo" labels={['A', 'B']} counts={{ '1': 4, '2': 0 }} />,
    );
    expect(actual).toContain('aria-valuenow="4"');
    expect(actual).toContain('aria-valuenow="0"');
  });
  it.each(PREVIEW_ROLES)(
    'renders the HTML screen catalog for %s with a common presentation',
    (role) => {
      const pages = previewGroups(role).flatMap((group) => group.pages);
      expect(pages.length).toBeGreaterThan(0);
      for (const page of pages) {
        expect(adminNavigationIcons[page.id]).toBeDefined();
        const markup = renderToStaticMarkup(
          <StaticRouter location="/">
            <RolePreviewScreen role={role} page={page} />
          </StaticRouter>,
        );
        expect(markup).toContain('ops-page-heading');
        expect(markup).toContain('ops-preview-note');
        expect(markup).toContain(page.label);
        expect(markup.match(/<h1(?:\s|>)/g)).toHaveLength(1);
        expect(markup).not.toContain('Không có màn hình xem thử này');
        if (markup.includes('data-demo-table="true"')) {
          expect(markup).toContain('data-selectable="true"');
          expect(markup).not.toContain('ui-row-select');
        }
        if (!roleDefinition(role).currentRole) expect(markup).toContain('data-blocked="true"');
      }
    },
  );
  it('uses one search and filter toolbar for chairman ledger, with selectable rows and no redundant action column', () => {
    const page = previewGroups('BOARD_CHAIRMAN')
      .flatMap((g) => g.pages)
      .find((p) => p.id === 'transactions')!;
    const html = renderToStaticMarkup(
      <StaticRouter location="/">
        <RolePreviewScreen role="BOARD_CHAIRMAN" page={page} />
      </StaticRouter>,
    );
    expect(html.match(/aria-label="Tìm kiếm"/g)).toHaveLength(1);
    expect(html.match(/aria-label="Bộ lọc và hiển thị"/g)).toHaveLength(1);
    expect(html).not.toContain('ops-module-toolbar');
    expect(html).not.toContain('ui-row-select');
    expect(html).not.toContain('Xem chi tiết mẫu');
    expect(html).toContain('data-selectable="true"');
    expect(html).toContain('aria-selected="false"');
    expect(html).not.toContain('ui-preview-view');
    expect(html).not.toContain('ui-context-toolbar');
    expect(html).not.toContain('<h2>Sổ thu chi</h2>');
    expect(html).not.toContain('>Dữ liệu mẫu</span>');
    expect(html).not.toContain('class="ops-table-count"');
    expect(html).toContain('class="ops-table-footer"');
  });
  it('preserves search and pagination on live tables while references are read only', () => {
    const columns = [{ accessorKey: 'name', header: 'Tên' }];
    const rows = [{ name: 'Test row' }];
    const real = renderToStaticMarkup(<DataTable data={rows} columns={columns} />);
    expect(real).toContain('Tìm kiếm');
    expect(real).toContain('Trang sau');
    expect(real).toContain('Test row');
    const reference = renderToStaticMarkup(<DataTable data={[]} columns={columns} referenceOnly />);
    expect(reference).toContain('Chưa có dữ liệu trong Preview');
    expect(reference).not.toContain('aria-sort');
    expect(reference).not.toContain('Trang sau');
    expect(reference).not.toContain('Tìm kiếm');
  });
  it('renders unknown metric data without inventing a zero or progress', () => {
    const html = renderToStaticMarkup(<MetricCard label="Điểm lưu lượng" value="—" />);
    expect(html).toContain('ops-metric-value">—');
    expect(renderToStaticMarkup(<PortalMetric label="Cabin" value="— / —" />)).not.toContain(
      'role="progressbar"',
    );
  });
  it('preserves the accessible heading level in the mobile portal', () => {
    expect(renderToStaticMarkup(<PortalBanner title="Học viên" subtitle="Hôm nay" />)).toContain(
      '<h1>Học viên</h1>',
    );
    expect(
      renderToStaticMarkup(<PortalBanner title="Học viên" subtitle="Hôm nay" headingLevel="h2" />),
    ).toContain('<h2>Học viên</h2>');
  });
});
