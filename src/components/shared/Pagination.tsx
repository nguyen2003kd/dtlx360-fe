import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from './Field';
export function Pagination({
  page,
  totalPages,
  perPage,
  onPage,
  onPerPage,
  disabled = false,
}: {
  page: number;
  totalPages: number;
  perPage: number;
  onPage: (page: number) => void;
  onPerPage: (n: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="ops-table-pages">
      <label className="ops-table-size">
        Số dòng{' '}
        <Select
          value={perPage}
          onChange={(e) => onPerPage(Number(e.target.value))}
          aria-label="Số dòng mỗi trang"
          disabled={disabled}
        >
          {[10, 20, 50, 100].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </Select>
      </label>
      <nav className="ui-pagination" aria-label="Phân trang">
        <Button
          variant="outline"
          size="icon"
          aria-label="Trang trước"
          disabled={disabled || page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft size={16} />
        </Button>
        <span className="ui-page-current" aria-live="polite">
          <strong>{totalPages ? page : 0}</strong>
          <span>/ {totalPages}</span>
        </span>
        <Button
          variant="outline"
          size="icon"
          aria-label="Trang sau"
          disabled={disabled || page >= totalPages}
          onClick={() => onPage(page + 1)}
        >
          <ChevronRight size={16} />
        </Button>
      </nav>
    </div>
  );
}
