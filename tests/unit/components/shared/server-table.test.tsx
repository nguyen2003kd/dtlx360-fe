import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ServerTable } from '@/components/shared/ServerTable';

const rows = [{ id: 'one', name: 'Hồ sơ 1' }];
const props = {
  data: rows,
  rowKey: (row: (typeof rows)[number]) => row.id,
  isPending: false,
  isError: false,
  searchInput: '',
  onSearchInput: () => {},
  onToggleSort: () => {},
  page: 1,
  onPage: () => {},
  perPage: 10,
  onPerPage: () => {},
};
const nameColumn = {
  id: 'name',
  header: 'Tên',
  cell: (row: (typeof rows)[number]) => row.name,
};
const actionsColumn = {
  id: 'actions',
  header: 'Thao tác',
  cell: () => <button type="button">Xem hồ sơ</button>,
};

describe('ServerTable contextual action migration', () => {
  it('makes legacy action rows selectable and removes the redundant action column', () => {
    const html = renderToStaticMarkup(<ServerTable {...props} columns={[nameColumn, actionsColumn]} />);
    expect(html).toContain('data-selectable="true"');
    expect(html).toContain('aria-selected="false"');
    expect(html).not.toContain('Xem hồ sơ');
    expect(html).not.toContain('Thao tác');
  });

  it('retains inline actions when a separate contextual callback already exists', () => {
    const html = renderToStaticMarkup(
      <ServerTable {...props} columns={[nameColumn, actionsColumn]} contextActions={() => <button>Chi tiết</button>} />,
    );
    expect(html).toContain('Xem hồ sơ');
    expect(html).not.toContain('Chi tiết');
  });

  it('leaves data-only tables non-selectable', () => {
    const html = renderToStaticMarkup(<ServerTable {...props} columns={[nameColumn]} />);
    expect(html).not.toContain('data-selectable');
  });
});
