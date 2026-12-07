import { describe, expect, it } from 'vitest';
import {
  ALLOWED_DOC_EXT,
  DOC_TYPE_RE,
  MAX_DOC_SIZE,
  MAX_UPLOAD_SIZE,
  validateUploadFile,
} from './upload';

describe('validateUploadFile', () => {
  it('accepts whitelisted extensions within the doc cap', () => {
    for (const ext of ALLOWED_DOC_EXT) {
      expect(validateUploadFile(`scan.${ext}`, 1024)).toBeNull();
    }
    expect(validateUploadFile('doc.PDF', MAX_DOC_SIZE)).toBeNull();
  });

  it('lets oversized images through for client-side downscale', () => {
    // Ảnh >1,5 MB được prepareDocumentFile thu nhỏ — chỉ chặn >10 MB.
    expect(validateUploadFile('anh.jpg', MAX_DOC_SIZE + 1)).toBeNull();
    expect(validateUploadFile('anh.png', MAX_UPLOAD_SIZE + 1)).toMatch(/10 MB/);
  });

  it('rejects empty and oversized files', () => {
    expect(validateUploadFile('a.pdf', 0)).toMatch(/rỗng/);
    expect(validateUploadFile('a.pdf', MAX_DOC_SIZE + 1)).toMatch(/1,5 MB/);
  });

  it('rejects non-whitelisted extensions', () => {
    expect(validateUploadFile('evil.exe', 100)).toMatch(/không được hỗ trợ/);
    expect(validateUploadFile('archive.zip', 100)).toMatch(/không được hỗ trợ/);
    expect(validateUploadFile('noext', 100)).toMatch(/không được hỗ trợ/);
  });
});

describe('DOC_TYPE_RE', () => {
  it('matches the backend pattern (alnum, underscore, dash, ≤50)', () => {
    expect(DOC_TYPE_RE.test('dang_kiem')).toBe(true);
    expect(DOC_TYPE_RE.test('cert-2024')).toBe(true);
    expect(DOC_TYPE_RE.test('')).toBe(false);
    expect(DOC_TYPE_RE.test('có dấu')).toBe(false);
    expect(DOC_TYPE_RE.test('a'.repeat(51))).toBe(false);
    expect(DOC_TYPE_RE.test('has space')).toBe(false);
    expect(DOC_TYPE_RE.test('weird!char')).toBe(false);
  });
});
