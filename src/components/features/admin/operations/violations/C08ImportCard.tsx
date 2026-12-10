import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { FileDropzone } from '@/components/shared/FileDropzone';
import { getErrorMessage } from '@/utils/error';
import { queryClient } from '@/lib/query-client';
import { useConfirmC08Import, usePreviewC08Import } from '@/api/endpoints/imports/imports';
import { StatusBadge } from '@/components/features/admin/common';
import { panel } from '@/components/features/admin/operations/operations-meta';

export function C08ImportCard() {
  const [file, setFile] = useState<File | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const preview = usePreviewC08Import();
  const confirm = useConfirmC08Import();
  const report = preview.data?.data ?? null;
  const busy = useRef(false);
  const importing = preview.isPending || confirm.isPending;

  const onPreview = async () => {
    if (!file || importing || busy.current) return;
    busy.current = true;
    preview.reset();
    setConfirmed(false);
    try {
      await preview.mutateAsync({ data: { file } });
      setConfirmed(false);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      busy.current = false;
    }
  };
  const onConfirm = async () => {
    if (!file || !report || confirmed || importing || busy.current) return;
    busy.current = true;
    try {
      const resp = await confirm.mutateAsync({ data: { file } });
      const r = resp.data;
      toast.success(
        `Đã ghi ${r?.applied ?? 0} dòng, bỏ trùng ${r?.skipped_duplicates ?? 0}`,
      );
      setConfirmed(true);
      void queryClient.invalidateQueries({ queryKey: ['/api/v1/students'] });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      busy.current = false;
    }
  };

  return (
    <div className={`${panel} space-y-3`}>
      <div>
        <h3 className="font-semibold">Nhập dữ liệu tra cứu C08</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Tệp Excel (.xlsx) theo biểu mẫu chuẩn; các trường hợp đã có ngày trả lại giấy phép sẽ tự động bỏ qua. Cảnh báo C08 dùng để rà soát hồ sơ và chặn trước khi đăng ký kỳ sát hạch chính thức.
        </p>
      </div>
      <FileDropzone
        file={file}
        onFileChange={(picked) => {
          if (busy.current) return;
          preview.reset();
          setFile(picked);
          setConfirmed(false);
        }}
        accept=".xlsx"
        disabled={importing}
        ariaLabel="Chọn tệp C08 (.xlsx)"
        title="Kéo thả tệp vi phạm C08 vào đây"
        hint="hoặc nhấp để chọn từ máy tính · kiểm tra dòng hợp lệ trước khi ghi"
        formats={['XLSX']}
      />
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          variant={file && (!report || confirmed) ? 'default' : 'outline'}
          onClick={onPreview}
          loading={preview.isPending}
          disabled={!file || importing}
        >
          {preview.isPending ? 'Đang kiểm...' : 'Kiểm tra tệp'}
        </Button>
        {report && !confirmed && (
          <Button onClick={onConfirm} loading={confirm.isPending} disabled={importing}>
            {confirm.isPending ? 'Đang ghi...' : 'Nhập dữ liệu'}
          </Button>
        )}
      </div>
      {report && (
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <StatusBadge label={`${report.total_rows ?? 0} dòng`} tone="muted" />
          <StatusBadge label={`${report.valid_count ?? 0} hợp lệ`} tone="good" />
          {(report.invalid_count ?? 0) > 0 && (
            <StatusBadge label={`${report.invalid_count} lỗi`} tone="bad" />
          )}
          <StatusBadge label={`${report.applied ?? 0} áp dụng`} tone="good" />
          {(report.skipped_returned ?? 0) > 0 && (
            <StatusBadge label={`${report.skipped_returned} đã trả`} tone="muted" />
          )}
          {confirmed && <StatusBadge label="Đã ghi vào hệ thống" tone="good" />}
        </div>
      )}
      {!!report?.errors?.length && (
        <div className="mt-2 max-h-36 overflow-auto rounded-md border p-2 text-xs">
          {report.errors.map((e, i) => (
            <p key={i} className="text-destructive">
              Dòng {e.row}
              {e.column ? ` · ${e.column}` : ''}: {e.message}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}