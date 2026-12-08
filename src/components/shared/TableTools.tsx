import { useId, useRef, useState, useEffect, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { SlidersHorizontal, RotateCcw, LayoutGrid, Table2, Monitor, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { TablePreferences } from './table-preferences';

export function TableTools({
  columns,
  preferences,
  onChange,
  onReset,
  children,
  displayOnly = false,
}: {
  displayOnly?: boolean;
  columns: readonly { id: string; label: ReactNode }[];
  preferences: TablePreferences;
  onChange: (patch: Partial<TablePreferences>) => void;
  onReset: () => void;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState({ top: 12, left: 12, width: 320, maxHeight: 400 });
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener('resize', close);
    return () => window.removeEventListener('resize', close);
  }, [open]);
  const visibleCount = columns.filter((c) => !preferences.hidden.includes(c.id)).length;
  const layoutOptions = [
    { value: 'auto', label: 'Tự động', Icon: Monitor },
    { value: 'table', label: 'Bảng', Icon: Table2 },
    { value: 'cards', label: 'Thẻ', Icon: LayoutGrid },
  ] as const;
  return (
    <Dialog.Root
      open={open}
      modal={false}
      onOpenChange={(next) => {
        if (next && trigger.current) {
          const r = trigger.current.getBoundingClientRect(),
            width = Math.min(350, window.innerWidth - 24);
          setPosition({
            width,
            left: Math.max(12, Math.min(r.right - width, window.innerWidth - width - 12)),
            top: Math.max(12, Math.min(r.bottom + 8, window.innerHeight - 330)),
            maxHeight: Math.min(540, window.innerHeight - 24),
          });
        }
        setOpen(next);
      }}
    >
      <Dialog.Trigger asChild>
        <Button
          ref={trigger}
          variant="outline"
          aria-label={displayOnly ? 'Tùy chỉnh hiển thị' : 'Bộ lọc và hiển thị'}
        >
          <SlidersHorizontal size={16} />
          {displayOnly ? 'Hiển thị' : 'Bộ lọc'}
          {preferences.hidden.length > 0 && (
            <span className="ui-filter-dot">{preferences.hidden.length}</span>
          )}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Content
          className="ui-table-popover"
          style={{
            position: 'fixed',
            ...position,
            maxHeight: Math.min(
              position.maxHeight,
              typeof window === 'undefined' ? 400 : window.innerHeight - position.top - 12,
            ),
          }}
          aria-labelledby={titleId}
          onInteractOutside={(e) => {
            if ((e.target as HTMLElement)?.closest('.ui-picker,.ui-calendar-popup'))
              e.preventDefault();
          }}
        >
          <div className="ui-popover-head">
            <Dialog.Title id={titleId}>
              {displayOnly ? 'Tùy chỉnh hiển thị' : 'Bộ lọc & hiển thị'}
            </Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Đóng bộ lọc">
                <X size={16} />
              </Button>
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">
            Tùy chỉnh cách hiển thị và bộ lọc bảng.
          </Dialog.Description>
          {children && <div className="ui-filter-fields">{children}</div>}
          <div className="ui-table-tool-section">
            <p>Kiểu hiển thị</p>
            <div className="ui-view-modes">
              {layoutOptions.map(({ value, label, Icon }) => (
                <Button
                  key={value}
                  variant={preferences.layout === value ? 'soft' : 'outline'}
                  aria-pressed={preferences.layout === value}
                  onClick={() => onChange({ layout: value })}
                >
                  <Icon size={15} />
                  {label}
                </Button>
              ))}
            </div>
          </div>
          <div className="ui-table-tool-section">
            <div className="flex justify-between gap-2">
              <p>Hiển thị cột</p>
              <span className="text-xs text-muted-foreground">
                {visibleCount}/{columns.length}
              </span>
            </div>
            <div className="ui-column-list">
              {columns.map((c) => (
                <label key={c.id}>
                  <input
                    type="checkbox"
                    checked={!preferences.hidden.includes(c.id)}
                    disabled={
                      c.id === 'actions' ||
                      (!preferences.hidden.includes(c.id) && visibleCount <= 1)
                    }
                    onChange={(e) =>
                      onChange({
                        hidden: e.target.checked
                          ? preferences.hidden.filter((id) => id !== c.id)
                          : [...preferences.hidden, c.id],
                      })
                    }
                  />
                  <span>{c.label || 'Thao tác'}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="ui-popover-footer">
            <Button variant="outline" onClick={onReset}>
              <RotateCcw size={15} />
              Đặt lại hiển thị
            </Button>
            <Dialog.Close asChild>
              <Button>Xong</Button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function ContextToolbar({
  children,
  onClear,
}: {
  children: ReactNode;
  onClear?: () => void;
}) {
  return (
    <div className="ui-context-toolbar">
      <span className="ui-context-pulse" aria-hidden="true" />
      <div className="ui-context-actions">{children}</div>
      {onClear && (
        <Button variant="ghost" size="icon" aria-label="Bỏ chọn" title="Bỏ chọn" onClick={onClear}>
          <X size={14} />
        </Button>
      )}
    </div>
  );
}
