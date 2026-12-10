/**
 * Client-side mirror of `internal/shared/upload.go` — the server
 * re-validates everything; these checks only short-circuit obvious
 * rejects before the multipart upload starts.
 */
export const DOC_TYPE_RE = /^[a-zA-Z0-9_-]{1,50}$/;
export const MAX_DOC_SIZE = 100 * 1024 * 1024; // 100 MB (khớp shared.UploadDocMaxSize)
export const MAX_UPLOAD_SIZE = 100 * 1024 * 1024; // 100 MB (khớp shared.UploadFileMaxSize)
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
const IMAGE_MAX_DIM = 2400;
const JPEG_QUALITY_STEPS = [0.9, 0.8, 0.7, 0.6, 0.5];

function fileExt(name: string): string {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

export function validateUploadFile(fileName: string, size: number): string | null {
  if (!size || size <= 0) return 'File rỗng.';
  const ext = fileExt(fileName);
  const cap = IMAGE_EXT.has(ext) ? MAX_UPLOAD_SIZE : MAX_DOC_SIZE;
  if (size > cap) {
    return 'Tệp vượt quá giới hạn 100 MB.';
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
 * Giữ nguyên chất lượng gốc cho mọi tệp và ảnh ≤ 100 MB.
 * Chỉ tự động nén thu nhỏ nếu ảnh vượt quá MAX_DOC_SIZE.
 */
export async function prepareDocumentFile(file: File): Promise<File | null> {
  const ext = fileExt(file.name);
  if (!IMAGE_EXT.has(ext)) return file;
  if (file.size <= MAX_DOC_SIZE) return file;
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
  const last = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.5),
  );
  if (!last) return null;
  const base = file.name.replace(/\.[^.]+$/, '');
  return new File([last], `${base}.jpg`, { type: 'image/jpeg' });
}
