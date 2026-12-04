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
    <div className="flex flex-col items-center gap-2 p-8 text-sm text-muted-foreground">
      <Inbox className="h-8 w-8" />
      {title}
    </div>
  );
}
export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={'animate-pulse rounded-md bg-muted ' + className} />;
}
