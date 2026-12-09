import { useRef, useState, type DragEvent } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  RefreshCw,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface FileDropzoneProps {
  file: File | null;
  onFileChange: (file: File | null) => void;
  accept?: string;
  capture?: 'user' | 'environment';
  disabled?: boolean;
  ariaLabel?: string;
  title?: string;
  hint?: string;
  formats?: readonly string[];
  maxSizeLabel?: string;
  compact?: boolean;
  className?: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fileExt(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot + 1).toUpperCase() : 'FILE';
}

function fileKind(name: string): 'sheet' | 'image' | 'pdf' | 'doc' {
  const ext = fileExt(name).toLowerCase();
  if (['xlsx', 'xls', 'csv'].includes(ext)) return 'sheet';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) return 'image';
  if (ext === 'pdf') return 'pdf';
  return 'doc';
}

export function FileDropzone({
  file,
  onFileChange,
  accept,
  capture,
  disabled = false,
  ariaLabel = 'Chọn tệp tải lên',
  title = 'Kéo thả tệp vào đây',
  hint = 'hoặc nhấp để chọn từ máy tính',
  formats,
  maxSizeLabel,
  compact = false,
  className,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const pick = () => {
    if (!disabled) inputRef.current?.click();
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!disabled) setDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    const dropped = e.dataTransfer.files?.[0] ?? null;
    if (dropped) onFileChange(dropped);
  };

  const clear = () => {
    if (inputRef.current) inputRef.current.value = '';
    onFileChange(null);
  };

  const kind = file ? fileKind(file.name) : 'doc';
  const FileIcon = kind === 'sheet' ? FileSpreadsheet : kind === 'image' ? ImageIcon : FileText;

  return (
    <div
      className={cn('ui-dropzone', compact && 'ui-dropzone-compact', className)}
      data-dragging={dragging ? 'true' : undefined}
      data-has-file={file ? 'true' : undefined}
      data-disabled={disabled ? 'true' : undefined}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        capture={capture}
        disabled={disabled}
        aria-label={ariaLabel}
        className="sr-only"
        onChange={(e) => {
          onFileChange(e.target.files?.[0] ?? null);
        }}
      />

      {file ? (
        <div className="ui-dropzone-file">
          <span className="ui-dropzone-file-icon" data-kind={kind} aria-hidden="true">
            <FileIcon size={compact ? 17 : 20} />
          </span>
          <div className="ui-dropzone-file-meta">
            <p className="ui-dropzone-file-name" title={file.name}>
              {file.name}
            </p>
            <div className="ui-dropzone-file-tags">
              <span className="ui-dropzone-ext">{fileExt(file.name)}</span>
              <span className="ui-dropzone-size">{formatBytes(file.size)}</span>
              <span className="ui-dropzone-ready">
                <CheckCircle2 size={12} /> Sẵn sàng
              </span>
            </div>
          </div>
          <div className="ui-dropzone-file-actions">
            <button
              type="button"
              className="ui-dropzone-action-btn"
              onClick={pick}
              disabled={disabled}
              title="Chọn tệp khác"
            >
              <RefreshCw size={13} />
              <span>Đổi tệp</span>
            </button>
            <button
              type="button"
              className="ui-dropzone-clear-btn"
              onClick={clear}
              disabled={disabled}
              aria-label="Xoá tệp đã chọn"
              title="Xoá tệp đã chọn"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          className="ui-dropzone-empty"
          onClick={pick}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              pick();
            }
          }}
        >
          <span className="ui-dropzone-halo" aria-hidden="true">
            <span className="ui-dropzone-emblem">
              <CloudUpload size={compact ? 18 : 24} strokeWidth={2} />
            </span>
          </span>
          <div className="ui-dropzone-copy">
            <p className="ui-dropzone-title">
              {dragging ? 'Thả tệp tại đây để tải lên' : title}
            </p>
            <p className="ui-dropzone-hint">
              {dragging ? 'Tệp sẽ được kiểm tra định dạng ngay lập tức' : hint}
            </p>
          </div>
          {!compact && (
            <span className="ui-dropzone-cta" aria-hidden="true">
              Chọn tệp từ máy tính
            </span>
          )}
          {(formats?.length || maxSizeLabel) && (
            <div className="ui-dropzone-pills">
              {formats?.map((fmt) => (
                <span key={fmt} className="ui-dropzone-pill">
                  {fmt}
                </span>
              ))}
              {maxSizeLabel && (
                <span className="ui-dropzone-pill ui-dropzone-pill-accent">{maxSizeLabel}</span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
