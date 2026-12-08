import { LoaderCircle, Inbox } from 'lucide-react';
export function Loading({ label = 'Đang tải...' }: { label?: string }) {
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground"
    >
      <LoaderCircle className="h-5 w-5 animate-spin" />
      {label}
    </div>
  );
}
export function EmptyState({ title = 'Chưa có dữ liệu' }: { title?: string }) {
  return (
    <div className="ops-empty-state flex flex-col items-center gap-2 p-8 text-sm text-muted-foreground">
      <span className="ops-empty-state-icon">
        <Inbox size={22} strokeWidth={1.6} aria-hidden="true" />
      </span>
      <p>{title}</p>
    </div>
  );
}
export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={'ui-skeleton rounded-md bg-muted ' + className} />;
}
