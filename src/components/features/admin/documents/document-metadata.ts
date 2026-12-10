import type { DocMeta, DocMetaLegalStatus } from '@/api/models';

export interface MetaFields {
  description: string;
  subject: string;
  license_class: string;
  doc_no: string;
  issued_date: string;
  effective_date: string;
  source: string;
  summary: string;
  legal_status: DocMetaLegalStatus | '';
}

export const EMPTY_META: MetaFields = {
  description: '',
  subject: '',
  license_class: '',
  doc_no: '',
  issued_date: '',
  effective_date: '',
  source: '',
  summary: '',
  legal_status: '',
};

export function metaFrom(m?: DocMeta): MetaFields {
  return {
    description: m?.description ?? '',
    subject: m?.subject ?? '',
    license_class: m?.license_class ?? '',
    doc_no: m?.doc_no ?? '',
    issued_date: m?.issued_date ?? '',
    effective_date: m?.effective_date ?? '',
    source: m?.source ?? '',
    summary: m?.summary ?? '',
    legal_status: m?.legal_status ?? '',
  };
}
/** Chỉ field có giá trị mới vào patch — merge phía BE giữ field cũ. */

export function metaPatch(f: MetaFields): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(f)) if (v !== '') out[k] = v;
  return out;
}
