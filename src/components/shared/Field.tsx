import {
  cloneElement,
  isValidElement,
  useId,
  forwardRef,
  type ReactNode,
  type ReactElement,
  type SelectHTMLAttributes,
} from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';

interface FieldProps {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}

export function Field({ label, required, error, hint, children, className }: FieldProps) {
  const id = useId(),
    helpId = error || hint ? id + '-help' : undefined;
  const child = isValidElement(children)
    ? (children as ReactElement<Record<string, unknown>>)
    : null;
  const control = child
    ? cloneElement(child, {
        'aria-invalid': error ? true : child.props['aria-invalid'],
        'aria-describedby':
          [child.props['aria-describedby'], helpId].filter(Boolean).join(' ') || undefined,
      })
    : children;
  return (
    <label
      className={cn('ui-field space-y-1.5 text-sm font-medium', className)}
      data-invalid={!!error}
    >
      <span className="ui-field-label">
        {label}
        {required && <span className="ui-required"> *</span>}
      </span>
      {control}
      {error ? (
        <span
          id={helpId}
          role="alert"
          className="ui-field-error block text-xs font-normal text-destructive"
        >
          {error}
        </span>
      ) : hint ? (
        <span id={helpId} className="block text-xs font-normal text-muted-foreground">
          {hint}
        </span>
      ) : null}
    </label>
  );
}

/** Preserve native form, keyboard and mobile semantics, including react-hook-form refs. */
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...props }, ref) => {
    if (props.multiple) {
      return (
        <select
          ref={ref}
          className={cn(
            'ui-select min-h-[38px] w-full rounded-[8px] border border-input bg-card px-3 py-2 text-[13.5px] font-medium',
            className,
          )}
          {...props}
        />
      );
    }
    const hasActiveValue =
      props.value !== undefined && props.value !== '' && !Array.isArray(props.value);
    return (
      <span
        className={cn('ui-select-shell relative inline-flex w-full items-center', className)}
        data-active={hasActiveValue ? 'true' : undefined}
        data-disabled={props.disabled ? 'true' : undefined}
      >
        <select
          ref={ref}
          className="ui-select h-[38px] w-full rounded-[8px] border border-input bg-card pl-3.5 pr-10 text-[13.5px] font-medium"
          {...props}
        />
        <span className="ui-select-chevron" aria-hidden="true">
          <ChevronDown size={14} strokeWidth={2.3} />
        </span>
      </span>
    );
  },
);
Select.displayName = 'Select';
export { Input };
