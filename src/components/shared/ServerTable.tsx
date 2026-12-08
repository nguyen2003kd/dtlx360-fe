import type { ReactNode } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Search,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EmptyState, Loading } from '@/components/shared/Feedback';
import { getErrorMessage } from '@/utils/error';
import type { PageMeta } from '@/api/models';
import type { SortOrder } from '@/hooks/use-server-list';

export interface ServerColumn<T> {
  id: string;
  header: ReactNode;
  /** Server sort whitelist key — enables the sort toggle button. */
  sortKey?: string;
  cell: (row: T) => ReactNode;
}

interface Props<T> {
  data: T[] | undefined;
  meta?: PageMeta;
  columns: ServerColumn<T>[];
  rowKey: (row: T) => string;
  isPending: boolean;
  isError: boolean;
  error?: unknown;
  onRetry?: () => void;
  // Toolbar
  searchInput: string;
  onSearchInput: (v: string) => void;
  searchPlaceholder?: string;
  hideSearch?: boolean;
  toolbar?: ReactNode;
  // Sorting
  sort?: string;
  order?: SortOrder;
  onToggleSort: (key: string) => void;
  // Pagination
  page: number;
  onPage: (n: number) => void;
  perPage: number;
  onPerPage: (n: number) => void;
}

/**
 * Server-driven counterpart of `DataTable` — identical markup/classes
 * (`ops-data-table`...) but pagination/sort/search are owned by the
 * backend via `PageMeta` + whitelist sort keys.
 */
export function ServerTable<T>({
  data,
  meta,
  columns,
  rowKey,
  isPending,
  isError,
  error,
  onRetry,
  searchInput,
  onSearchInput,
  searchPlaceholder = 'Tìm kiếm...',
  hideSearch = false,
  toolbar,
  sort,
  order,
  onToggleSort,
  page,
  onPage,
  perPage,
  onPerPage,
}: Props<T>) {
  const total = meta?.total ?? 0;
  const totalPages = meta?.total_pages ?? 1;
  const rows = data ?? [];
  return (
    <div className="ops-data-table">
      <div className="ops-table-toolbar">
        {!hideSearch && (
          <div className="ops-table-search">
            <Search size={17} />
            <Input
              aria-label="Tìm kiếm"
              placeholder={searchPlaceholder}
              value={searchInput}
              onChange={(e) => onSearchInput(e.target.value)}
            />
          </div>
        )}
        <div className="ops-table-toolbar-controls">
          {toolbar}
          {!hideSearch && searchInput && (
            <Button variant="ghost" onClick={() => onSearchInput('')}>
              <X size={14} />
              Xoá tìm kiếm
            </Button>
          )}
          <span className="ops-table-count">{total} bản ghi</span>
        </div>
      </div>
      <div className="ops-table-scroll">
        <table>
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col.id}>
                  {col.sortKey ? (
                    <button onClick={() => onToggleSort(col.sortKey!)}>
                      {col.header}
                      {sort === col.sortKey && order === 'asc' ? (
                        <ArrowUp size={13} />
                      ) : sort === col.sortKey && order === 'desc' ? (
                        <ArrowDown size={13} />
                      ) : (
                        <ChevronsUpDown size={13} />
                      )}
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!isPending &&
              !isError &&
              rows.map((row) => (
                <tr key={rowKey(row)}>
                  {columns.map((col) => (
                    <td key={col.id}>{col.cell(row)}</td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
        {isPending && <Loading label="Đang tải dữ liệu..." />}
        {isError && (
          <div role="alert" className="flex flex-col items-center gap-3 p-8 text-sm">
            <p className="text-destructive">{getErrorMessage(error)}</p>
            {onRetry && (
              <Button variant="outline" onClick={onRetry}>
                Thử lại
              </Button>
            )}
          </div>
        )}
        {!isPending && !isError && !rows.length && (
          <EmptyState title={searchInput ? 'Không tìm thấy kết quả phù hợp' : 'Chưa có bản ghi'} />
        )}
      </div>
      <div className="ops-table-footer">
        <span>
          {rows.length && meta
            ? `${(page - 1) * perPage + 1}–${(page - 1) * perPage + rows.length}`
            : '0'}{' '}
          / {total} bản ghi
        </span>
        <div className="ops-table-pages">
          <label className="ops-table-size">
            Số dòng
            <select
              value={perPage}
              onChange={(e) => onPerPage(Number(e.target.value))}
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
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
          >
            <ChevronLeft size={16} />
          </Button>
          <span>
            {page}/{totalPages}
          </span>
          <Button
            variant="outline"
            aria-label="Trang sau"
            disabled={page >= totalPages}
            onClick={() => onPage(page + 1)}
          >
            <ChevronRight size={16} />
          </Button>
        </div>
      </div>
    </div>
  );
}
