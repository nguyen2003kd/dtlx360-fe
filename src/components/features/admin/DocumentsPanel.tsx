import { useRef, useState } from 'react';
import { Download, FileText, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/shared/Field';
import { EmptyState } from '@/components/shared/Feedback';
import type { DocEntry } from '@/api/models';
import { fmtDateTime } from './format';
import {
  ALLOWED_DOC_EXT,
  DOC_TYPE_RE,
  prepareDocumentFile,
  validateUploadFile,
} from './upload';

function fmtSize(bytes?: number): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface DocumentsPanelProps {
  documents: Record<string, DocEntry> | undefined;
  canUpload: boolean;
  canDownload: boolean;
  uploading: boolean;
  downloading: string | null;
  onUpload: (file: File, docType: string) => void;
  /** Ẩn ô nhập doc_type khi caller đã cố định loại giấy tờ. */
  fixedDocType?: string;
  /** Gợi ý tải ảnh từ camera trên điện thoại (HDSD §3 "Chụp/tải ảnh"). */
  cameraCapture?: boolean;
  onDownload: (docType: string) => void;
}

/**
 * Hồ sơ giấy tờ (documents JSONB map doc_type → DocEntry).
 * Upload multipart ≤1,5 MB — ảnh tự thu nhỏ trước khi lưu
 * (HDSD §3); download qua Presigned URL 900s — URL không được
 * lưu lại, xin URL mới mỗi lần.
 */
export function DocumentsPanel({
  documents,
  canUpload,
  canDownload,
  uploading,
  downloading,
  onUpload,
  fixedDocType,
  cameraCapture,
  onDownload,
}: DocumentsPanelProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [docType, setDocType] = useState(fixedDocType ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState('');
  const entries = Object.entries(documents ?? {}).sort(([a], [b]) => a.localeCompare(b));

  const submit = async () => {
    if (!file) {
      setErr('Vui lòng chọn file.');
      return;
    }
    const t = (fixedDocType ?? docType).trim();
    if (!DOC_TYPE_RE.test(t)) {
      setErr('doc_type chỉ gồm chữ, số, gạch dưới/gạch ngang (tối đa 50 ký tự).');
      return;
    }
    const fileErr = validateUploadFile(file.name, file.size);
    if (fileErr) {
      setErr(fileErr);
      return;
    }
    // Ảnh thu nhỏ trước khi lưu (HDSD §3 — tệp tài liệu ≤1,5 MB).
    const prepared = await prepareDocumentFile(file);
    if (!prepared) {
      setErr('Không đọc được ảnh — vui lòng chọn lại.');
      return;
    }
    if (prepared.size > 1536 * 1024) {
      setErr('Ảnh không nén được về dưới 1,5 MB — chụp lại ảnh nhỏ hơn.');
      return;
    }
    setErr('');
    onUpload(prepared, t);
    setDocType('');
    setFile(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <div className="space-y-4">
      {canUpload && (
        <form
          className="rounded-md border bg-slate-50/50 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <p className="mb-2 text-sm font-medium">Tải giấy tờ lên MinIO</p>
          <div className="flex flex-wrap items-end gap-3">
            {!fixedDocType && (
              <div className="w-44">
                <label className="mb-1 block text-xs text-muted-foreground">doc_type</label>
                <Input
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  placeholder="dang_kiem"
                  list="doc-type-suggestions"
                  disabled={uploading}
                />
                <datalist id="doc-type-suggestions">
                  <option value="giay_phep_tap_lai" />
                  <option value="dang_kiem" />
                  <option value="bao_hiem" />
                  <option value="hop_dong_thue" />
                  <option value="dang_ky_xe" />
                  <option value="chung_chi" />
                </datalist>
              </div>
            )}
            <div className="min-w-52 flex-1">
              <label className="mb-1 block text-xs text-muted-foreground">
                {cameraCapture
                  ? 'Ảnh giấy tờ (chụp hoặc chọn — tự thu nhỏ ≤1,5 MB)'
                  : 'File (≤1,5 MB — ảnh tự thu nhỏ: pdf/ảnh/word/excel/csv)'}
              </label>
              <Input
                ref={fileRef}
                type="file"
                accept={
                  cameraCapture
                    ? 'image/*'
                    : ALLOWED_DOC_EXT.map((x) => `.${x}`).join(',')
                }
                capture={cameraCapture ? 'environment' : undefined}
                disabled={uploading}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </div>
            <Button type="submit" disabled={uploading || !file}>
              <Upload className="h-4 w-4" />
              {uploading ? 'Đang tải lên...' : 'Tải lên'}
            </Button>
          </div>
          {err && (
            <p role="alert" className="mt-2 text-sm text-destructive">
              {err}
            </p>
          )}
        </form>
      )}

      {entries.length === 0 ? (
        <EmptyState title="Chưa có giấy tờ nào" />
      ) : (
        <ul className="divide-y rounded-md border">
          {entries.map(([type, doc]) => (
            <li key={type} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
              <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">{type}</code>
                  {doc.title ? <span className="ml-2">{doc.title}</span> : null}
                </p>
                <p className="text-xs text-muted-foreground">
                  {fmtSize(doc.file_size)}
                  {doc.uploaded_at ? ` — ${fmtDateTime(doc.uploaded_at)}` : ''}
                </p>
              </div>
              {canDownload && (
                <Button
                  variant="outline"
                  disabled={downloading === type}
                  onClick={() => onDownload(type)}
                  title="Xin Presigned URL và mở file"
                >
                  <Download className="h-4 w-4" />
                  {downloading === type ? 'Đang xin URL...' : 'Tải xuống'}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        Link tải xuống là Presigned URL hiệu lực 900s — hệ thống xin URL mới mỗi lần, không lưu URL
        cố định.
      </p>
    </div>
  );
}
