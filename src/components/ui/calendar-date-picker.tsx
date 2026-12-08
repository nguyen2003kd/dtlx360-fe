import { useState, type InputHTMLAttributes } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Input } from './input';
import { Button } from './button';
import { monthCells } from './calendar-utils';
export function CalendarDatePicker({
  value,
  onValueChange,
  disabled,
  min,
  max,
  ...props
}: Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'onChange' | 'defaultValue' | 'min' | 'max'
> & { value: string; onValueChange: (v: string) => void; min?: string; max?: string }) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const dateLabel = props['aria-label'] ?? 'Ngày';
  const shift = (n: number) => {
    const d = new Date(month.year, month.month + n, 1);
    setMonth({ year: d.getFullYear(), month: d.getMonth() });
  };
  const updateOpen = (next: boolean) => {
    if (next) {
      const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(value);
      const d = new Date();
      setMonth(
        match
          ? { year: Number(match[1]), month: Number(match[2]) - 1 }
          : { year: d.getFullYear(), month: d.getMonth() },
      );
    }
    setOpen(next);
  };
  return (
    <Dialog.Root open={open} onOpenChange={updateOpen}>
      <div className="ui-calendar-field">
        <Input
          {...props}
          type="date"
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          disabled={disabled}
          min={min}
          max={max}
        />
        <Dialog.Trigger asChild>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={'Mở lịch: ' + dateLabel}
            disabled={disabled || props.readOnly}
          >
            <CalendarDays size={17} />
          </Button>
        </Dialog.Trigger>
      </div>
      <Dialog.Portal>
        <Dialog.Overlay className="ui-overlay fixed inset-0 z-[90]" />
        <Dialog.Content className="ui-calendar-popup">
          <div className="ui-calendar-header">
            <Dialog.Title className="font-semibold">{dateLabel}</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Đóng lịch">
                <X size={16} />
              </Button>
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">
            Chọn ngày trong tháng hoặc đổi tháng bằng các nút điều hướng.
          </Dialog.Description>
          <div className="ui-calendar-header">
            <Button
              variant="outline"
              size="icon"
              aria-label="Tháng trước"
              onClick={() => shift(-1)}
            >
              <ChevronLeft size={16} />
            </Button>
            <span className="font-medium" aria-live="polite">
              Tháng {month.month + 1}, {month.year}
            </span>
            <Button variant="outline" size="icon" aria-label="Tháng sau" onClick={() => shift(1)}>
              <ChevronRight size={16} />
            </Button>
          </div>
          <div className="ui-calendar-grid">
            {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => (
              <span key={d}>{d}</span>
            ))}
            {monthCells(month.year, month.month).map((date, i) =>
              date ? (
                <button
                  key={date}
                  type="button"
                  aria-label={date.split('-').reverse().join('/')}
                  aria-pressed={date === value}
                  disabled={!!((min && date < min) || (max && date > max))}
                  onClick={() => {
                    onValueChange(date);
                    setOpen(false);
                  }}
                >
                  {Number(date.slice(-2))}
                </button>
              ) : (
                <span key={'blank-' + i} />
              ),
            )}
          </div>
          <div className="mt-3 flex justify-end gap-2">
            {!props.required && (
              <Button
                variant="ghost"
                onClick={() => {
                  onValueChange('');
                  setOpen(false);
                }}
              >
                Bỏ chọn ngày
              </Button>
            )}
            <Dialog.Close asChild>
              <Button variant="outline">Đóng</Button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
