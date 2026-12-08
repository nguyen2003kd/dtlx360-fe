import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Button } from '@/components/ui/button';
import { Input, Field, Select } from '@/components/shared/Field';
import {
  Badge,
  Checkbox,
  Switch,
  DatePicker,
  PersonCell,
  Tabs,
  Dropdown,
  SearchSelect,
} from '@/components/ui/premium-controls';
import { Pagination } from '@/components/shared/Pagination';
import { ServerTable } from '@/components/shared/ServerTable';
import { adminPagePath, adminReturnPath } from '@/configs/app-routes';

describe('premium component contract', () => {
  it('keeps native button semantics and renders loading as disabled', () => {
    const html = renderToStaticMarkup(
      <Button type="submit" loading>
        Đang lưu
      </Button>,
    );
    expect(html).toContain('type="submit"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('disabled=""');
    expect(renderToStaticMarkup(<Button variant="soft">Xác nhận</Button>)).toContain(
      'data-ui-button="soft"',
    );
  });
  it('connects validation text and input without changing the value', () => {
    const html = renderToStaticMarkup(
      <Field label="Email" required error="Sai định dạng">
        <Input name="email" defaultValue="abc" />
      </Field>,
    );
    expect(html).toContain('name="email"');
    expect(html).toContain('value="abc"');
    expect(html).toContain('aria-invalid="true"');
    const id = html.match(/aria-describedby="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain('id="' + id + '"');
  });
  it('preserves form semantics for select, date and toggles', () => {
    const html = renderToStaticMarkup(
      <>
        <Select name="license" defaultValue="B">
          <option value="B">B</option>
        </Select>
        <DatePicker name="start" defaultValue="2026-12-07" />
        <Checkbox label="Quyền" name="permission" defaultChecked />
        <Switch label="Hoạt động" name="active" defaultChecked />
      </>,
    );
    expect(html).toContain('name="license"');
    expect(html).toContain('selected=""');
    expect(html).toContain('type="date"');
    expect(html).toContain('role="switch"');
    expect(html).toContain('name="active"');
    expect(html.match(/checked=""/g)).toHaveLength(2);
  });
  it('shows selected, disabled and status states explicitly', () => {
    const html = renderToStaticMarkup(
      <>
        <Tabs
          label="Hồ sơ"
          value="a"
          items={[
            { value: 'a', label: 'Tất cả' },
            { value: 'b', label: 'Đang học' },
          ]}
          onChange={() => {}}
        />
        <Badge tone="warning">Chờ duyệt</Badge>
        <PersonCell name="Nguyễn Văn An" detail="HV-001" />
        <Dropdown items={[{ label: 'Xoá', disabled: true, danger: true, onSelect: () => {} }]} />
        <SearchSelect
          label="Hạng"
          value="B"
          choices={[{ value: 'B', label: 'Hạng B' }]}
          onChange={() => {}}
        />
      </>,
    );
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('data-tone="warning"');
    expect(html).toContain('HV-001');
    expect(html).toContain('data-danger="true"');
    expect(html).toContain('disabled=""');
    expect(html).toContain('Hạng B');
  });
  it('disables pagination at first and last page', () => {
    const html = renderToStaticMarkup(
      <Pagination page={1} totalPages={1} perPage={10} onPage={() => {}} onPerPage={() => {}} />,
    );
    expect(html).toContain('Trang trước');
    expect(html).toContain('Trang sau');
    expect(html.match(/disabled=""/g)).toHaveLength(2);
  });
  it('renders skeleton rows without fictitious business records', () => {
    const html = renderToStaticMarkup(
      <ServerTable
        data={undefined}
        columns={[{ id: 'name', header: 'Học viên', cell: (row: { name: string }) => row.name }]}
        rowKey={(row) => row.name}
        isPending
        isError={false}
        searchInput=""
        onSearchInput={() => {}}
        onToggleSort={() => {}}
        page={1}
        onPage={() => {}}
        perPage={10}
        onPerPage={() => {}}
      />,
    );
    expect(html).toContain('aria-busy="true"');
    expect(html.match(/ui-skeleton/g)).toHaveLength(5);
    expect(html).not.toContain('Chưa có bản ghi');
  });
  it('reserves DEV showcase from business route and post-login redirect helpers', () => {
    expect(adminPagePath('component-showcase')).toBe('/admin');
    expect(adminReturnPath('/admin/component-showcase')).toBe('/admin');
    expect(adminReturnPath('/admin/component-showcase?test=1')).toBe('/admin');
  });
});
