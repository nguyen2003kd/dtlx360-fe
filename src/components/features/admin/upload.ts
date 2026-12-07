/**
 * Client-side mirror of `internal/shared/upload.go` — the server
 * re-validates everything; these checks only short-circuit obvious
 * rejects before the multipart upload starts.
 *
 * HDSD §3/§18.1: "Ảnh được thu nhỏ trước khi lưu. Tệp tài liệu tối đa
 * 1,5 MB" — ảnh được downscale phía client (prepareDocumentFile),
 * trần tệp 1,5 MB khớp shared.UploadDocMaxSize.
 */
export const DOC_TYPE_RE = /^[a-zA-Z0-9_-]{1,50}$/;
export const MAX_DOC_SIZE = 1536 * 1024; // shared.UploadDocMaxSize (1,5 MB)
export const MAX_UPLOAD_SIZE = 10 * 1024 * 1024; // shared.UploadFileMaxSize (import/QR)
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

const IMAGE_EXT = new Set(['jpg', 'jpeg', 'png', 'webp']);
const IMAGE_MAX_DIM = 1600;
const JPEG_QUALITY_STEPS = [0.85, 0.72, 0.6, 0.5, 0.4];

function fileExt(name: string): string {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

export function validateUploadFile(fileName: string, size: number): string | null {
  if (!size || size <= 0) return 'File rỗng.';
  const ext = fileExt(fileName);
  // Ảnh được thu nhỏ tự động — cho phép chọn ảnh lớn hơn 1,5 MB
  // (sẽ nén về ≤1,5 MB trong prepareDocumentFile).
  const cap = IMAGE_EXT.has(ext) ? MAX_UPLOAD_SIZE : MAX_DOC_SIZE;
  if (size > cap) {
    return IMAGE_EXT.has(ext)
      ? 'Ảnh vượt quá 10 MB (ảnh được thu nhỏ về ≤1,5 MB khi tải lên).'
      : 'File vượt quá 1,5 MB.';
  }
  if (!ALLOWED_DOC_EXT.includes(ext))
    return `Định dạng không được hỗ trợ (chỉ: ${ALLOWED_DOC_EXT.join(', ')}).`;
  return null;
}

async function loadImage(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('decode'));
      img.src = url;
    });
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Thu nhỏ ảnh trước khi lưu (HDSD §3): JPEG/PNG/WEBP → JPEG ≤1600px,
 * giảm quality tới khi ≤1,5 MB. File không phải ảnh trả nguyên —
 * trần 1,5 MB đã được validateUploadFile chặn.
 * Trả null khi không decode được ảnh (caller báo lỗi chọn lại).
 */
export async function prepareDocumentFile(file: File): Promise<File | null> {
  const ext = fileExt(file.name);
  if (!IMAGE_EXT.has(ext)) return file;
  if (file.size <= MAX_DOC_SIZE && ext !== 'png' && ext !== 'webp') return file;
  let img: HTMLImageElement;
  try {
    img = await loadImage(file);
  } catch {
    return null;
  }
  const scale = Math.min(1, IMAGE_MAX_DIM / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  for (const q of JPEG_QUALITY_STEPS) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', q),
    );
    if (blob && blob.size <= MAX_DOC_SIZE) {
      const base = file.name.replace(/\.[^.]+$/, '');
      return new File([blob], `${base}.jpg`, { type: 'image/jpeg' });
    }
  }
  // Không nén được dưới trần → trả bản cuối cùng (BE sẽ từ chối nếu
  // vẫn quá lớn — không gửi file hỏng).
  const last = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.4),
  );
  if (!last) return null;
  const base = file.name.replace(/\.[^.]+$/, '');
  return new File([last], `${base}.jpg`, { type: 'image/jpeg' });
}
