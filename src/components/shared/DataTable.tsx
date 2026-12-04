import { useState } from 'react';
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
import {
  Search,
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/shared/Feedback';
export function DataTable<T>({
  data,
  columns,
  searchPlaceholder = 'Tìm kiếm...',
}: {
  data: T[];
  columns: ColumnDef<T>[];
  searchPlaceholder?: string;
}) {
  const [filter, setFilter] = useState('');
  const [sorting, setSorting] = useState<SortingState>([]);
  const table = useReactTable({
    data,
    columns,
    state: { globalFilter: filter, sorting },
    onGlobalFilterChange: setFilter,
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });
  const count = table.getFilteredRowModel().rows.length;
  const { pageIndex, pageSize } = table.getState().pagination;
  return (
    <div className="ops-data-table">
      <div className="ops-table-toolbar">
        <div className="ops-table-search">
          <Search size={17} />
          <Input
            aria-label="Tìm kiếm"
            placeholder={searchPlaceholder}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2">
          {filter && (
            <Button variant="ghost" onClick={() => setFilter('')}>
              <X size={14} />
              Xoá tìm kiếm
            </Button>
          )}
          <span className="ops-table-count">
            {count} / {data.length} bản ghi
          </span>
        </div>
      </div>
      <div
        className="ops-table-scroll"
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
                      header.column.getIsSorted() === 'asc'
                        ? 'ascending'
                        : header.column.getIsSorted() === 'desc'
                          ? 'descending'
                          : header.column.getCanSort()
                            ? 'none'
                            : undefined
                    }
                  >
                    {header.isPlaceholder ? null : header.column.getCanSort() ? (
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
              <tr key={row.id}>
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!table.getRowModel().rows.length && (
          <EmptyState title={filter ? 'Không tìm thấy kết quả phù hợp' : 'Chưa có bản ghi'} />
        )}
      </div>
      <div className="ops-table-footer">
        <span>
          {count
            ? String(pageIndex * pageSize + 1) + '–' + Math.min((pageIndex + 1) * pageSize, count)
            : '0'}{' '}
          / {count} bản ghi
        </span>
        <div className="ops-table-pages">
          <label className="ops-table-size">
            Số dòng
            <select
              value={pageSize}
              onChange={(e) => table.setPageSize(Number(e.target.value))}
              aria-label="Số dòng mỗi trang"
            >
              {[10, 20, 50, 100].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <Button
            variant="outline"
            aria-label="Trang trước"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            <ChevronLeft size={16} />
          </Button>
          <span>
            {table.getPageCount() ? pageIndex + 1 : 0}/{table.getPageCount()}
          </span>
          <Button
            variant="outline"
            aria-label="Trang sau"
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
          >
            <ChevronRight size={16} />
          </Button>
        </div>
      </div>
    </div>
  );
}
