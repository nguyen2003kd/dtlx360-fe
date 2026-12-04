/**
 * Client-side mirror of `internal/shared/upload.go` — the server
 * re-validates everything; these checks only short-circuit obvious
 * rejects before the multipart upload starts.
 */
export const DOC_TYPE_RE = /^[a-zA-Z0-9_-]{1,50}$/;
export const MAX_UPLOAD_SIZE = 10 * 1024 * 1024; // shared.UploadFileMaxSize
export const ALLOWED_DOC_EXT = [
  'pdf',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'csv',
];

export function validateUploadFile(fileName: string, size: number): string | null {
  if (!size || size <= 0) return 'File rỗng.';
  if (size > MAX_UPLOAD_SIZE) return 'File vượt quá 10 MB.';
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  if (!ALLOWED_DOC_EXT.includes(ext))
    return `Định dạng không được hỗ trợ (chỉ: ${ALLOWED_DOC_EXT.join(', ')}).`;
  return null;
}
