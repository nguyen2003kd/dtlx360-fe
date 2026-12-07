import { useState } from 'react';
import { ClipboardCopy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  buildTsv,
  copyTextToClipboard,
  type ClipboardRow,
} from '@/lib/clipboard';

export type CopyScope = 'page' | 'filtered' | 'selected';

export interface CopyTableButtonProps {
  /** Tiêu đề dùng trong thông báo (không in vào clipboard). */
  label?: string;
  /** Header cột theo đúng thứ tự hiển thị. */
  headers: readonly string[];
  /**
   * Lấy dữ liệu để sao chép — sync hoặc async. Khi scope='filtered'
   * hàm này PHẢI trả toàn bộ kết quả lọc (fetch server-side), không
   * chỉ trang đang xem — nghiệp vụ HDSD §20.2.
   */
  rows: () => readonly ClipboardRow[] | Promise<readonly ClipboardRow[]>;
  /** Phạm vi hiển thị trên nút + trong thông báo thành công. */
  scope?: CopyScope;
  variant?: 'default' | 'outline' | 'destructive' | 'ghost';
  disabled?: boolean;
}

const SCOPE_LABEL: Record<CopyScope, string> = {
  page: 'trang hiện tại',
  filtered: 'toàn bộ kết quả lọc',
  selected: 'các dòng đã chọn',
};

/**
 * Nút "Sao chép sang Excel" — HDSD §3/§20.2: chép TSV vào clipboard,
 * người dùng mở Excel và Ctrl+V. Không vượt quyền: caller truyền
 * đúng dữ liệu đã được scope/perm ở API.
 */
export function CopyTableButton({
  label = 'Sao chép sang Excel',
  headers,
  rows,
  scope = 'page',
  variant = 'outline',
  disabled,
}: CopyTableButtonProps) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant={variant}
      disabled={disabled || busy}
      onClick={async () => {
        setBusy(true);
        try {
          const data = await rows();
          if (!data.length) {
            toast.info('Không có dữ liệu để sao chép');
            return;
          }
          const ok = await copyTextToClipboard(buildTsv(headers, data));
          if (ok) {
            toast.success(
              `Đã sao chép ${data.length} dòng (${SCOPE_LABEL[scope]}) — ` +
                'mở Excel và bấm Ctrl+V để dán',
            );
          } else {
            toast.error('Trình duyệt không cho phép truy cập clipboard');
          }
        } catch {
          toast.error('Không sao chép được dữ liệu');
        } finally {
          setBusy(false);
        }
      }}
    >
      <ClipboardCopy size={15} />
      {label}
    </Button>
  );
}
