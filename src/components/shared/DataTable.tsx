import { useState, useMemo, useEffect, type ReactNode } from 'react';
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { Search, ArrowDown, ArrowUp, ChevronsUpDown, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/shared/Feedback';
import { Pagination } from './Pagination';
import { TableTools, ContextToolbar } from './TableTools';
import { tablePreferenceKey, useTablePreferences } from './table-preferences';
const EMPTY_SORT: SortingState = [];
export function DataTable<T>({
  data,
  columns,
  searchPlaceholder = 'Tìm kiếm...',
  referenceOnly = false,
  preferenceKey,
  getRowId,
  contextActions,
  onRowDoubleClick,
  selectionScope,
  clearSelectionButton = true,
  externalSearch,
  hideSearch = false,
  showToolbarCount = true,
  filterFields,
  toolbarActions,
  onResetFilters,
}: {
  data: T[];
  columns: ColumnDef<T>[];
  searchPlaceholder?: string;
  /** DEV-only static table structure; normal tables retain interactive controls. */
  referenceOnly?: boolean;
  preferenceKey?: string;
  getRowId?: (row: T) => string;
  contextActions?: (row: T) => ReactNode;
  onRowDoubleClick?: (row: T) => void;
  selectionScope?: string;
  clearSelectionButton?: boolean;
  externalSearch?: { value: string; onChange: (value: string) => void };
  hideSearch?: boolean;
  showToolbarCount?: boolean;
  filterFields?: ReactNode;
  toolbarActions?: ReactNode;
  onResetFilters?: () => void;
}) {
  const [filter, setFilter] = useState('');
  const ids = columns.map(
    (c) =>
      c.id ??
      ('accessorKey' in c ? String(c.accessorKey) : typeof c.header === 'string' ? c.header : ''),
  );
  const prefs = useTablePreferences(tablePreferenceKey(preferenceKey, ids), ids, !referenceOnly);
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => {
    setSelected(null);
  }, [selectionScope, externalSearch?.value]);
  const sorting: SortingState = prefs.value.sorting ?? EMPTY_SORT;
  const columnVisibility = useMemo(
    () => Object.fromEntries(prefs.value.hidden.map((id) => [id, false])),
    [prefs.value.hidden],
  );
  const table = useReactTable({
    data,
    columns,
    state: {
      globalFilter: filter,
      sorting,
      columnVisibility,
    },
    getRowId,
    initialState: { pagination: { pageIndex: 0, pageSize: prefs.value.pageSize ?? 10 } },
    onGlobalFilterChange: setFilter,
    onSortingChange: (next) => {
      setSelected(null);
      prefs.update({ sorting: typeof next === 'function' ? next(sorting) : next });
    },
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });
  const count = table.getFilteredRowModel().rows.length;
  const { pageIndex, pageSize } = table.getState().pagination;
  const selectedRow =
    contextActions && getRowId
      ? table.getRowModel().rows.find((row) => row.id === selected)
      : undefined;
  const selectable = !!contextActions && !!getRowId && !referenceOnly;
  return (
    <div
      className="ops-data-table ui-v4-table"
      data-layout={referenceOnly ? 'table' : prefs.value.layout}
    >
      {!referenceOnly && (
        <div className="ops-table-toolbar">
          {!hideSearch && (
            <div className="ops-table-search">
              <Search size={17} />
              <Input
                aria-label="Tìm kiếm"
                placeholder={searchPlaceholder}
                value={externalSearch?.value ?? filter}
                onChange={(e) => {
                  setSelected(null);
                  if (externalSearch) externalSearch.onChange(e.target.value);
                  else setFilter(e.target.value);
                }}
              />
            </div>
          )}
          <div className="ui-table-toolbar-actions">
            {selectedRow && contextActions && (
              <ContextToolbar onClear={clearSelectionButton ? () => setSelected(null) : undefined}>
                {contextActions(selectedRow.original)}
              </ContextToolbar>
            )}
            <TableTools
              columns={table.getAllLeafColumns().map((c) => ({
                id: c.id,
                label:
                  c.id === 'actions'
                    ? 'Thao tác'
                    : typeof c.columnDef.header === 'string'
                      ? c.columnDef.header
                      : c.id,
              }))}
              displayOnly={hideSearch && !filterFields}
              preferences={prefs.value}
              onChange={prefs.update}
              onReset={() => {
                prefs.reset();
                setFilter('');
                setSelected(null);
                table.setPageSize(10);
                table.setPageIndex(0);
              }}
            >
              {filterFields}
              {onResetFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSelected(null);
                    table.setPageIndex(0);
                    onResetFilters();
                  }}
                >
                  Xóa bộ lọc
                </Button>
              )}
              <label className="ui-sort-choice">
                <span>Sắp xếp</span>
                <select
                  aria-label="Sắp xếp"
                  className="ui-select ui-select-standalone h-[38px] rounded-[8px] border bg-white px-3 text-[13px] font-medium"
                  value={sorting[0] ? sorting[0].id + ':' + (sorting[0].desc ? 'desc' : 'asc') : ''}
                  onChange={(e) => {
                    const v = e.target.value;
                    setSelected(null);
                    prefs.update({
                      sorting: v
                        ? [{ id: v.slice(0, v.lastIndexOf(':')), desc: v.endsWith(':desc') }]
                        : [],
                    });
                    table.setPageIndex(0);
                  }}
                >
                  <option value="">Mặc định</option>
                  {table
                    .getAllLeafColumns()
                    .filter((c) => c.getCanSort())
                    .flatMap((c) =>
                      [false, true].map((desc) => (
                        <option
                          key={c.id + String(desc)}
                          value={c.id + ':' + (desc ? 'desc' : 'asc')}
                        >
                          {typeof c.columnDef.header === 'string' ? c.columnDef.header : c.id} ·{' '}
                          {desc ? 'Giảm dần' : 'Tăng dần'}
                        </option>
                      )),
                    )}
                </select>
              </label>
            </TableTools>
            {toolbarActions}
            {!hideSearch && (externalSearch?.value ?? filter) && (
              <Button
                variant="ghost"
                onClick={() => {
                  setSelected(null);
                  if (externalSearch) externalSearch.onChange('');
                  else setFilter('');
                }}
              >
                <X size={14} />
                Xoá tìm kiếm
              </Button>
            )}
            {showToolbarCount && (
              <span className="ops-table-count">
                {externalSearch || hideSearch ? count : count + ' / ' + data.length} bản ghi
              </span>
            )}
          </div>
        </div>
      )}
      <div
        className="ops-table-scroll"
        data-reference={referenceOnly || undefined}
        role="region"
        aria-label="Bảng dữ liệu, cuộn ngang để xem thêm"
        tabIndex={0}
      >
        <table aria-label="Danh sách bản ghi">
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => (
                  <th
                    key={header.id}
                    aria-sort={
                      referenceOnly
                        ? undefined
                        : header.column.getIsSorted() === 'asc'
                          ? 'ascending'
                          : header.column.getIsSorted() === 'desc'
                            ? 'descending'
                            : header.column.getCanSort()
                              ? 'none'
                              : undefined
                    }
                  >
                    {header.isPlaceholder ? null : !referenceOnly && header.column.getCanSort() ? (
                      <button type="button" onClick={header.column.getToggleSortingHandler()}>
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {header.column.getIsSorted() === 'asc' ? (
                          <ArrowUp size={13} />
                        ) : header.column.getIsSorted() === 'desc' ? (
                          <ArrowDown size={13} />
                        ) : (
                          <ChevronsUpDown size={13} />
                        )}
                      </button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                data-selected={(selectable && row.id === selected) || undefined}
                data-selectable={selectable || undefined}
                tabIndex={selectable ? 0 : undefined}
                aria-selected={selectable ? row.id === selected : undefined}
                onKeyDown={
                  selectable
                    ? (e) => {
                        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          setSelected((v) => (v === row.id ? null : row.id));
                        }
                      }
                    : undefined
                }
                onDoubleClick={
                  selectable && onRowDoubleClick
                    ? (e) => {
                        if (
                          !(e.target as Element).closest(
                            'button,a,input,select,textarea,[role=menuitem]',
                          )
                        ) {
                          setSelected(row.id);
                          onRowDoubleClick(row.original);
                        }
                      }
                    : undefined
                }
                onClick={
                  selectable
                    ? (e) => {
                        if (
                          !(e.target as HTMLElement).closest(
                            'button,a,input,select,textarea,[role=menuitem]',
                          )
                        )
                          setSelected((v) => (v === row.id ? null : row.id));
                      }
                    : undefined
                }
              >
                {row.getVisibleCells().map((cell) => (
                  <td
                    key={cell.id}
                    data-label={
                      typeof cell.column.columnDef.header === 'string'
                        ? cell.column.columnDef.header
                        : cell.column.id
                    }
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!table.getRowModel().rows.length && (
          <EmptyState
            title={
              referenceOnly
                ? 'Chưa có dữ liệu trong Preview'
                : filter
                  ? 'Không tìm thấy kết quả phù hợp'
                  : 'Chưa có bản ghi'
            }
          />
        )}
      </div>
      {!referenceOnly && (
        <div className="ops-table-footer">
          <span>
            {count
              ? String(pageIndex * pageSize + 1) + '–' + Math.min((pageIndex + 1) * pageSize, count)
              : '0'}{' '}
            / {count} bản ghi
          </span>
          <Pagination
            page={pageIndex + 1}
            totalPages={table.getPageCount()}
            perPage={pageSize}
            onPage={(n) => {
              setSelected(null);
              table.setPageIndex(n - 1);
            }}
            onPerPage={(n) => {
              setSelected(null);
              prefs.update({ pageSize: n });
              table.setPageSize(n);
            }}
          />
        </div>
      )}
    </div>
  );
}