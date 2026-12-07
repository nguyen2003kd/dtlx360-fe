import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cn } from '@/utils/utils';
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'default' | 'outline' | 'ghost' | 'destructive';
  asChild?: boolean;
};
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', asChild, type, ...props }, ref) => {
    const Component = asChild ? Slot : 'button';
    return (
      <Component
        ref={ref}
        type={asChild ? undefined : type || 'button'}
        className={cn(
          'inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50',
          {
            default: 'bg-primary text-primary-foreground hover:bg-primary/90',
            outline: 'border bg-card hover:bg-muted',
            ghost: 'hover:bg-muted',
            destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
          }[variant],
          className,
        )}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';
