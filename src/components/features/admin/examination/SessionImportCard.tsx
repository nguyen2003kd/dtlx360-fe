import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { getErrorMessage } from '@/utils/error';
import { queryClient } from '@/lib/query-client';
import { StatusBadge } from '@/components/features/admin/common';
import type { ImportReport } from '@/api/models';

interface ImportMutation {
  mutateAsync: (v: {
    id: string;
    data: { file: File };
  }) => Promise<{ data?: ImportReport }>;
  isPending: boolean;
}

export function SessionImportCard({
  title,
  description,
  preview,
  confirm,
  sessionId,
}: {
  title: string;
  description: string;
  preview: ImportMutation;
  confirm: ImportMutation;
  sessionId: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const busy = useRef(false);
  const importing = preview.isPending || confirm.isPending;

  const onPreview = async () => {
    if (!file || importing || busy.current) return;
    busy.current = true;
    setReport(null);
    setConfirmed(false);
    try {
      const resp = await preview.mutateAsync({ id: sessionId, data: { file } });
      setReport(resp.data ?? null);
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
      const resp = await confirm.mutateAsync({ id: sessionId, data: { file } });
      const r = resp.data;
      toast.success(`Đã ghi ${r?.applied ?? 0} dòng, bỏ trùng ${r?.skipped_duplicates ?? 0}`);
      setReport(r ?? null);
      setConfirmed(true);
      void queryClient.invalidateQueries({
        queryKey: [`/api/v1/exam-sessions/${sessionId}/candidates`],
      });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      busy.current = false;
    }
  };

  return (
    <div className="rounded-lg border bg-card p-4">
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          disabled={importing}
          onChange={(e) => {
            if (busy.current) return;
            setFile(e.target.files?.[0] ?? null);
            setReport(null);
            setConfirmed(false);
          }}
        />
        <Button
          variant={file ? 'outline' : 'default'}
          disabled={importing}
          onClick={() => fileRef.current?.click()}
        >
          <Upload size={15} />
          {file ? file.name : 'Chọn tệp'}
        </Button>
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
        <div className="mt-3 space-y-2 text-sm">
          <div className="flex flex-wrap gap-2">
            <StatusBadge label={`${report.total_rows ?? 0} dòng`} tone="muted" />
            <StatusBadge label={`${report.valid_count ?? 0} hợp lệ`} tone="good" />
            {(report.invalid_count ?? 0) > 0 && (
              <StatusBadge label={`${report.invalid_count} lỗi`} tone="bad" />
            )}
            <StatusBadge label={`${report.applied ?? 0} áp dụng`} tone="good" />
            {(report.skipped_duplicates ?? 0) > 0 && (
              <StatusBadge label={`${report.skipped_duplicates} trùng`} tone="warn" />
            )}
          </div>
          {!!report.errors?.length && (
            <div className="max-h-40 overflow-auto rounded-md border p-2 text-xs">
              {report.errors.map((e, i) => (
                <p key={i} className="text-destructive">
                  Dòng {e.row}
                  {e.column ? ` · ${e.column}` : ''}: {e.message}
                </p>
              ))}
            </div>
          )}
          {confirmed && <StatusBadge label="Đã ghi vào hệ thống" tone="good" />}
        </div>
      )}
    </div>
  );
}

// ============================ Candidate pickers =======================
