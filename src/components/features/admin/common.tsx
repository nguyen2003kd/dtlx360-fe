import { cn } from '@/lib/utils';
import { DocMetaLegalStatus } from '@/api/models';

export function StatusBadge({
  label,
  tone,
}: {
  label: string;
  tone: 'good' | 'bad' | 'warn' | 'muted';
}) {
  return <span className={cn('ops-status', tone !== 'muted' && tone)}>{label}</span>;
}

/** Badge trạng thái xác nhận pháp lý của văn bản quy định. */
export function LegalStatusBadge({ status }: { status?: DocMetaLegalStatus | string }) {
  if (status === DocMetaLegalStatus.VERIFIED) {
    return <span className="ops-badge ops-badge-ok">Đã xác nhận</span>;
  }
  return <span className="ops-badge">Chưa xác nhận — tham khảo</span>;
}

/** Label/value row used inside detail dialogs. */
export function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-border/70 py-2.5 text-sm last:border-none sm:flex-row sm:items-start sm:gap-4">
      <span className="w-44 shrink-0 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span className="font-medium text-foreground">{children}</span>
    </div>
  );
}
