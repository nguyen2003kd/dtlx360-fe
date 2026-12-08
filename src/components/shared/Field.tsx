import { forwardRef, type ReactNode } from 'react';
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

/** Label + control + inline error — matches RecordPage field markup. */
export function Field({ label, required, error, hint, children, className }: FieldProps) {
  const errorId = error ? `${label}-error` : undefined;
  return (
    <label className={cn('space-y-1.5 text-sm font-medium', className)}>
      <span>
        {label}
        {required ? ' *' : ''}
      </span>
      {children}
      {error && (
        <span id={errorId} role="alert" className="block text-xs font-normal text-destructive">
          {error}
        </span>
      )}
      {!error && hint && (
        <span className="block text-xs font-normal text-muted-foreground">{hint}</span>
      )}
    </label>
  );
}

/** Native select styled like the existing RecordPage selects. */
export const Select = forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(function Select({ className, children, ...rest }, ref) {
  return (
    <select
      ref={ref}
      className={cn(
        'h-10 w-full rounded-md border border-input bg-card px-3 text-sm',
        className,
      )}
      {...rest}
    >
      {children}
    </select>
  );
});

export { Input };
