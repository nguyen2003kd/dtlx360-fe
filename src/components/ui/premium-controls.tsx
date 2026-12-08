import {
  forwardRef,
  useId,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type InputHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { Check, ChevronDown, Search, X, Ellipsis } from 'lucide-react';
import { Button } from './button';
import { Input } from './input';
export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info';
}) {
  return (
    <span className="ui-badge" data-tone={tone}>
      <span aria-hidden="true" />
      {children}
    </span>
  );
}
export function PersonCell({ name, detail }: { name?: string; detail?: string }) {
  const initials =
    name
      ?.trim()
      .split(/\s+/)
      .slice(-2)
      .map((word) => word.charAt(0).toLocaleUpperCase('vi'))
      .join('') || '—';
  return (
    <div className="ui-person">
      <span className="ui-person-avatar" aria-hidden="true">
        {initials}
      </span>
      <div>
        <strong>{name || '—'}</strong>
        {detail && <small>{detail}</small>}
      </div>
    </div>
  );
}
export function Tabs<T extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="ui-tabs" role="group" aria-label={label}>
      {items.map((item) => (
        <button
          type="button"
          key={item.value}
          aria-pressed={item.value === value}
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
type ToggleProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: string };
export const Checkbox = forwardRef<HTMLInputElement, ToggleProps>(
  ({ label, className, ...props }, ref) => (
    <label className="ui-check-label">
      <input
        {...props}
        ref={ref}
        type="checkbox"
        className={['ui-checkbox', className].filter(Boolean).join(' ')}
      />
      <span>{label}</span>
    </label>
  ),
);
Checkbox.displayName = 'Checkbox';
export const Switch = forwardRef<HTMLInputElement, ToggleProps>(({ label, ...props }, ref) => (
  <label className="ui-switch-label">
    <input {...props} ref={ref} type="checkbox" role="switch" />
    <span className="ui-switch-track" aria-hidden="true" />
    <span>{label}</span>
  </label>
));
Switch.displayName = 'Switch';
export const DatePicker = forwardRef<
  HTMLInputElement,
  Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>
>((props, ref) => <Input {...props} ref={ref} type="date" />);
DatePicker.displayName = 'DatePicker';
export function Tooltip({ children, text }: { children: ReactNode; text: string }) {
  const id = useId();
  return (
    <span className="ui-tooltip-wrap">
      <span tabIndex={0} aria-describedby={id} className="ui-tooltip-anchor">
        {children}
      </span>
      <span id={id} role="tooltip" className="ui-tooltip">
        {text}
      </span>
    </span>
  );
}
export type Choice = {
  value: string;
  label: string;
  description?: string;
  group?: string;
  disabled?: boolean;
};
/** Searchable dialog-based picker, with native buttons and focus trap. */
export function SearchSelect({
  label,
  value,
  choices,
  onChange,
  disabled = false,
  placeholder = 'Chọn giá trị',
}: {
  label: string;
  value: string;
  choices: readonly Choice[];
  onChange: (v: string) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const selected = choices.find((item) => item.value === value);
  const shown = choices.filter((item) =>
    (item.label + ' ' + (item.description || '') + ' ' + (item.group || ''))
      .toLocaleLowerCase('vi')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .includes(
        query
          .trim()
          .toLocaleLowerCase('vi')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/đ/g, 'd'),
      ),
  );
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (v) setQuery('');
      }}
    >
      <Dialog.Trigger asChild>
        <Button
          variant="outline"
          disabled={disabled}
          data-active={selected ? 'true' : undefined}
          className="ui-select-trigger w-full justify-between font-medium"
          aria-label={label + ': ' + (selected?.label || placeholder)}
        >
          <span className="truncate">{selected?.label || placeholder}</span>
          <span className="ui-select-chevron-inline" aria-hidden="true">
            <ChevronDown size={14} strokeWidth={2.3} />
          </span>
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="ui-overlay fixed inset-0 z-[100]" />
        <Dialog.Content
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            searchRef.current?.focus();
          }}
          className="ops-record-dialog ui-picker fixed left-1/2 top-1/2 z-[110] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[12px] bg-card shadow-xl"
        >
          <div className="ui-picker-head">
            <Dialog.Title>{label}</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Đóng lựa chọn">
                <X size={18} />
              </Button>
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">Tìm kiếm và chọn một mục.</Dialog.Description>
          <div className="ui-picker-search">
            <Search size={17} />
            <Input
              ref={searchRef}
              aria-label="Tìm lựa chọn"
              placeholder="Tìm lựa chọn..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="ui-picker-options">
            {shown.length ? (
              shown.map((item, index) => (
                <div key={item.value}>
                  {item.group && item.group !== shown[index - 1]?.group && (
                    <p className="ui-choice-group">{item.group}</p>
                  )}
                  <button
                    type="button"
                    className="ui-choice"
                    disabled={item.disabled}
                    aria-pressed={item.value === value}
                    onClick={() => {
                      onChange(item.value);
                      setOpen(false);
                    }}
                  >
                    <span>
                      <strong>{item.label}</strong>
                      {item.description && <small>{item.description}</small>}
                    </span>
                    {item.value === value && <Check size={17} />}
                  </button>
                </div>
              ))
            ) : (
              <p className="p-4 text-sm text-muted-foreground">Không tìm thấy lựa chọn.</p>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export type ActionItem = {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
};
/** A portal keeps menus outside clipped or horizontally scrolling table regions. */
const useClientLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function Dropdown({
  items,
  label = 'Thao tác',
  compact = false,
}: {
  items: readonly ActionItem[];
  label?: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0, width: 230, maxHeight: 300 });
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = (restore = false) => {
    setOpen(false);
    if (restore) trigger.current?.focus({ preventScroll: true });
  };
  useClientLayoutEffect(() => {
    if (!open || !trigger.current || !panel.current) return;
    const r = trigger.current.getBoundingClientRect();
    const width = Math.min(260, window.innerWidth - 24);
    const below = window.innerHeight - r.bottom - 12,
      above = r.top - 12;
    const flip = below < Math.min(panel.current.scrollHeight, 260) && above > below;
    const maxHeight = Math.max(40, Math.min(320, flip ? above : below));
    const height = Math.min(panel.current.scrollHeight, maxHeight);
    setPosition({
      width,
      maxHeight,
      left: Math.max(12, Math.min(r.right - width, window.innerWidth - width - 12)),
      top: Math.max(8, flip ? r.top - height - 6 : r.bottom + 6),
    });
  }, [open]);
  useClientLayoutEffect(() => {
    if (open && position.top && panel.current)
      (
        panel.current.querySelector<HTMLButtonElement>('button:not(:disabled)') ?? panel.current
      ).focus({ preventScroll: true });
  }, [open, position.top]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (
        !trigger.current?.contains(e.target as Node) &&
        !panel.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    const dismiss = (e: Event) => {
      if (e.target instanceof Node && panel.current?.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('resize', dismiss);
    window.addEventListener('scroll', dismiss, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('scroll', dismiss, true);
    };
  }, [open]);
  const menu = (
    <div
      id={id}
      ref={panel}
      className="ui-dropdown-items ui-floating-actions"
      role="menu"
      aria-label={label}
      tabIndex={-1}
      hidden={!open}
      style={
        open
          ? { position: 'fixed', ...position, visibility: position.top ? 'visible' : 'hidden' }
          : undefined
      }
      onBlur={(e) => {
        if (
          !e.currentTarget.contains(e.relatedTarget as Node | null) &&
          e.relatedTarget !== trigger.current
        )
          close();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          close(true);
          return;
        }
        if (e.key === 'Tab') {
          close(true);
          return;
        }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
        e.preventDefault();
        const buttons = Array.from(
          e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
        );
        if (!buttons.length) return;
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next =
          e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? buttons.length - 1
              : e.key === 'ArrowDown'
                ? (index + 1) % buttons.length
                : index <= 0
                  ? buttons.length - 1
                  : index - 1;
        buttons[next]?.focus();
      }}
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          tabIndex={-1}
          disabled={item.disabled}
          data-danger={item.danger || undefined}
          onClick={() => {
            if (item.disabled) return;
            close(true);
            item.onSelect();
          }}
        >
          {item.icon}
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );
  return items.length ? (
    <span className="ui-dropdown" data-open={open}>
      <Button
        ref={trigger}
        variant="outline"
        size={compact ? 'icon' : 'sm'}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        <Ellipsis size={18} aria-hidden="true" />
        {!compact && (
          <>
            <span>{label}</span>
            <ChevronDown size={14} aria-hidden="true" />
          </>
        )}
      </Button>
      {open ? createPortal(menu, document.body) : menu}
    </span>
  ) : null;
}
