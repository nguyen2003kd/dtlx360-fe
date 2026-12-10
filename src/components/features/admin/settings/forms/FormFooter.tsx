import { Save } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function FormFooter({
  err,
  pending,
  canManage,
}: {
  err: string;
  pending: boolean;
  canManage: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div role="alert" className="text-sm text-destructive">
        {err}
      </div>
      {canManage ? (
        <Button type="submit" disabled={pending}>
          <Save className="h-4 w-4" />
          {pending ? 'Đang lưu...' : 'Lưu cấu hình'}
        </Button>
      ) : (
        <span className="text-xs text-muted-foreground">Chế độ chỉ xem — cần quyền quản trị cài đặt</span>
      )}
    </div>
  );
}