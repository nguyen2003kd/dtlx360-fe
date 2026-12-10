import { useRef, useState } from 'react';
import { FileDown } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { FileDropzone } from '@/components/shared/FileDropzone';
import { getErrorMessage } from '@/utils/error';
import { queryClient } from '@/lib/query-client';
import { useConfirmC08Import, useConfirmDatImport, useConfirmTheoryImport, usePreviewC08Import, usePreviewDatImport, usePreviewTheoryImport, getImportTemplate } from '@/api/endpoints/imports/imports';
import type { Course, ImportReport } from '@/api/models';
import { StatusBadge } from '@/components/features/admin/common';

interface ImportMutation {
  mutateAsync: (v: { data: { file: File } }) => Promise<{ data?: ImportReport }>;
  isPending: boolean;
}

function ImportCard({
  title,
  description,
  preview,
  confirm,
  courseId,
  templateKind,
}: {
  title: string;
  description: string;
  preview: ImportMutation;
  confirm: ImportMutation;
  courseId: string;
  /** ORM-066 (HDSD §12.1) — nút "Tải tệp mẫu" (.xlsx nội bộ từ
   * ColumnSpec; gắn nhãn chưa khẳng định tương thích LMS/C08). */
  templateKind: 'theory' | 'dat' | 'c08';
}) {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const onTemplate = async () => {
    setDownloading(true);
    try {
      const blob = await getImportTemplate(templateKind);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `dtlx360-mau-import-${templateKind}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDownloading(false);
    }
  };
  const busy = useRef(false);
  const importing = preview.isPending || confirm.isPending;

  const onPreview = async () => {
    if (!file || importing || busy.current) return;
    busy.current = true;
    setReport(null);
    setConfirmed(false);
    try {
      const resp = await preview.mutateAsync({ data: { file } });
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
      const resp = await confirm.mutateAsync({ data: { file } });
      const r = resp.data;
      toast.success(`Đã ghi ${r?.applied ?? 0} dòng, bỏ trùng ${r?.skipped_duplicates ?? 0}`);
      setReport(r ?? null);
      setConfirmed(true);
      void queryClient.invalidateQueries({ queryKey: ['/api/v1/enrollments'] });
      void queryClient.invalidateQueries({ queryKey: [`/api/v1/courses/${courseId}`] });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      busy.current = false;
    }
  };

  return (
    <div className="space-y-3 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">{title}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{description}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void onTemplate()}
          disabled={downloading}
          title="Mẫu nội bộ — chưa khẳng định tương thích file phần mềm bên ngoài"
        >
          <FileDown size={14} />
          Tải tệp mẫu
        </Button>
      </div>
      <FileDropzone
        file={file}
        onFileChange={(picked) => {
          if (busy.current) return;
          setFile(picked);
          setReport(null);
          setConfirmed(false);
        }}
        accept=".xlsx,.xls,.csv"
        disabled={importing}
        ariaLabel={`Chọn tệp ${title}`}
        title={`Kéo thả tệp ${title.toLowerCase()} vào đây`}
        hint="hoặc nhấp để chọn từ máy tính · chạy kiểm tra nháp trước khi ghi"
        formats={['XLSX', 'XLS', 'CSV']}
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
            {(report.skipped_returned ?? 0) > 0 && (
              <StatusBadge label={`${report.skipped_returned} đã trả (C08)`} tone="muted" />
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

export function ImportsTab({ course }: { course: Course }) {
  const theoryPreview = usePreviewTheoryImport();
  const theoryConfirm = useConfirmTheoryImport();
  const datPreview = usePreviewDatImport();
  const datConfirm = useConfirmDatImport();
  const c08Preview = usePreviewC08Import();
  const c08Confirm = useConfirmC08Import();
  const cid = course.id ?? '';
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Luồng preview → confirm trong transaction; import lại cùng file không cộng dồn (dedup
        key). Mapping cột theo template nội bộ — file mẫu chính thức (LMS/BA GPS/C08) vẫn PENDING.
      </p>
      <ImportCard
        title="Nhập lý thuyết trực tuyến"
        description="Tên cột Excel: student_code (mã học viên hoặc CCCD), course_code, content, total_hours, result, recorded_at, session_date (tuỳ chọn)."
        preview={theoryPreview}
        confirm={theoryConfirm}
        courseId={cid}
        templateKind="theory"
      />
      <ImportCard
        title="Nhập hành trình DAT (BA GPS)"
        description="Tên cột Excel: student_code/CCCD, plate_number, course_code, date, km, hours, night_hours, auto_hours, start_time. Tự động chuẩn hoá biển số/CCCD và đối chiếu danh sách ghi danh."
        preview={datPreview}
        confirm={datConfirm}
        courseId={cid}
        templateKind="dat"
      />
      <ImportCard
        title="Import C08 — vi phạm"
        description="Nhận diện theo CCCD; dòng đã có ngày trả lại được bỏ qua (giữ lịch sử); không tạo trùng vi phạm; C08 không tự chặn xét tốt nghiệp."
        preview={c08Preview}
        confirm={c08Confirm}
        courseId={cid}
        templateKind="c08"
      />
    </div>
  );
}