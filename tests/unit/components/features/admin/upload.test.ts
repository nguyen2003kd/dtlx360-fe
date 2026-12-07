import { describe, expect, it } from 'vitest';
import { ALLOWED_DOC_EXT, DOC_TYPE_RE, MAX_UPLOAD_SIZE, validateUploadFile } from '@/components/features/admin/upload';

describe('validateUploadFile', () => {
  it('accepts whitelisted extensions within the 10MB cap', () => {
    for (const ext of ALLOWED_DOC_EXT) {
      expect(validateUploadFile(`scan.${ext}`, 1024)).toBeNull();
    }
    expect(validateUploadFile('doc.PDF', MAX_UPLOAD_SIZE)).toBeNull();
  });

  it('rejects empty and oversized files', () => {
    expect(validateUploadFile('a.pdf', 0)).toMatch(/rỗng/);
    expect(validateUploadFile('a.pdf', MAX_UPLOAD_SIZE + 1)).toMatch(/10 MB/);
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