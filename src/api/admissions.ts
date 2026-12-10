import { useMutation, useQuery } from '@tanstack/react-query';
import { customInstance } from '@/api/mutator/custom-instance';
import type { PageMeta } from '@/api/models';

export type ApiAdmissionStatus =
  | 'PENDING'
  | 'REVIEWING'
  | 'NEED_SUPPLEMENT'
  | 'SUPPLEMENTED'
  | 'APPROVED'
  | 'ENROLLED'
  | 'REJECTED';

export type ApiReviewAction =
  | 'MARK_REVIEWING'
  | 'REQUEST_SUPPLEMENT'
  | 'APPROVE'
  | 'ENROLL'
  | 'REJECT';

export interface ApiAdmissionCampus {
  code: string;
  short_name: string;
  name: string;
  address: string;
  phone: string;
  is_active: boolean;
  sort_order: number;
  class_codes?: string[];
}

export interface ApiUpsertAdmissionCampusRequest {
  short_name: string;
  name: string;
  address: string;
  phone: string;
  is_active?: boolean;
  sort_order?: number;
  class_codes?: string[];
}

export interface ApiAdmissionDocSpec {
  doc_type: string;
  ui_slot: string;
  label: string;
  hint?: string;
  always_required: boolean;
  upgrade_required: boolean;
}

export interface ApiAdmissionHistoryEntry {
  at: string;
  actor: string;
  action: string;
}

export interface ApiTrainingClass {
  code: string;
  name: string;
  short_label?: string | null;
  license_class: string;
  legal_basis?: string | null;
  min_age: number;
  seniority_years: number;
  safe_km: number;
  training_days: number;
  allowed_existing_classes?: string | null;
  exam_condition?: string | null;
  vehicle_desc?: string | null;
  duration_label?: string | null;
  curriculum_desc?: string | null;
  note?: string | null;
  tuition_fee?: number | null;
  is_active: boolean;
  online_enabled: boolean;
  sort_order: number;
  is_upgrade: boolean;
  campus_codes?: string[];
}

export interface ApiUpsertTrainingClassRequest {
  name: string;
  short_label?: string | null;
  license_class: string;
  legal_basis?: string | null;
  min_age: number;
  seniority_years?: number;
  safe_km?: number;
  training_days?: number;
  allowed_existing_classes?: string | null;
  exam_condition?: string | null;
  vehicle_desc?: string | null;
  duration_label?: string | null;
  curriculum_desc?: string | null;
  note?: string | null;
  tuition_fee?: number | null;
  is_active?: boolean;
  online_enabled?: boolean;
  sort_order?: number;
}

export interface ApiEligibilityEvaluation {
  reference_date: string;
  reference_label: string;
  applicant_age: number;
  min_age: number;
  eligible_from_date: string;
  age_ok: boolean;
  is_upgrade: boolean;
  required_seniority_years: number;
  actual_seniority_years?: number;
  seniority_ok: boolean;
  required_safe_km: number;
  safe_km_ok: boolean;
  existing_class_ok: boolean;
  passed: boolean;
  reasons?: string[];
}

export interface ApiPublicCatalogCourse {
  id: string;
  code: string;
  name: string;
  license_class: string;
  campus_code?: string;
  start_date?: string | null;
  end_date?: string | null;
  target_students?: number | null;
  enrolled_count: number;
  is_open: boolean;
}

export interface ApiPublicAdmissionCatalog {
  center: Record<string, unknown>;
  campuses: ApiAdmissionCampus[];
  classes: ApiTrainingClass[];
  courses: ApiPublicCatalogCourse[];
  doc_slots: ApiAdmissionDocSpec[];
  max_upload_mb: number;
}

export interface ApiPublicAdmissionReceipt {
  id: string;
  code: string;
  status: ApiAdmissionStatus;
  status_label: string;
  full_name: string;
  phone: string;
  cccd_last4: string;
  campus_code?: string;
  campus?: ApiAdmissionCampus;
  training_class_code: string;
  training_class_name: string;
  license_class: string;
  course_id?: string | null;
  intake_code?: string;
  course_code?: string;
  course_name?: string;
  eligibility?: ApiEligibilityEvaluation;
  created_at: string;
}

export interface ApiPublicDocSlotStatus {
  doc_type: string;
  ui_slot?: string;
  label: string;
  hint?: string;
  required: boolean;
  uploaded: boolean;
  file_name?: string;
  preview_url?: string;
  uploaded_at?: string | null;
}

export interface ApiPublicAdmissionLookup {
  code: string;
  status: ApiAdmissionStatus;
  status_label: string;
  full_name: string;
  masked_cccd: string;
  masked_phone: string;
  date_of_birth: string;
  campus_code?: string;
  campus?: ApiAdmissionCampus;
  training_class_code: string;
  training_class_name: string;
  license_class: string;
  intake_code?: string;
  course_code?: string;
  course_name?: string;
  existing_license_class?: string | null;
  existing_license_no?: string | null;
  existing_license_issued_at?: string | null;
  existing_license_expires_at?: string | null;
  review_note?: string | null;
  supplement_request?: string;
  rejection_reason?: string;
  reviewed_at?: string | null;
  student_code?: string;
  can_supplement: boolean;
  documents: ApiPublicDocSlotStatus[];
  history: ApiAdmissionHistoryEntry[];
  created_at: string;
  updated_at: string;
}

export interface ApiAdmissionDocFileItem {
  file_key: string;
  title: string;
  file_size?: number;
  uploaded_at: string;
}

export interface ApiAdmissionDocEntry {
  file_key?: string;
  title?: string;
  files?: ApiAdmissionDocFileItem[];
  updated_at?: string;
}

export interface ApiOnlineAdmission {
  id: string;
  code: string;
  full_name: string;
  date_of_birth: string;
  gender?: string | null;
  cccd_number: string;
  cccd_issued_at?: string | null;
  cccd_issued_place?: string | null;
  phone: string;
  email?: string | null;
  address: string;
  health_check_date?: string | null;
  campus_code?: string | null;
  campus?: ApiAdmissionCampus;
  training_class_code: string;
  training_class_name?: string;
  license_class: string;
  course_id?: string | null;
  intake_code?: string | null;
  course_code?: string;
  course_name?: string;
  existing_license_class?: string | null;
  existing_license_no?: string | null;
  existing_license_issued_at?: string | null;
  existing_license_expires_at?: string | null;
  declared_safe_km?: number | null;
  referrer?: string | null;
  applicant_note?: string | null;
  documents: Record<string, ApiAdmissionDocEntry>;
  history: ApiAdmissionHistoryEntry[];
  status: ApiAdmissionStatus;
  status_label: string;
  review_note?: string | null;
  supplement_request?: string;
  rejection_reason?: string;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  student_id?: string | null;
  student_code?: string;
  enrollment_id?: string | null;
  eligibility?: ApiEligibilityEvaluation;
  created_at: string;
  updated_at: string;
}

export interface ApiAdmissionSummaryCounts {
  total: number;
  pending: number;
  reviewing: number;
  need_supplement: number;
  supplemented: number;
  approved: number;
  enrolled: number;
  rejected: number;
}

export interface ApiAdmissionListPayload {
  items: ApiOnlineAdmission[];
  summary: ApiAdmissionSummaryCounts;
  meta: PageMeta;
}

export interface ListOnlineAdmissionsParams {
  page?: number;
  per_page?: number;
  search?: string;
  sort?: string;
  order?: 'asc' | 'desc';
  status?: string;
  campus_code?: string;
  training_class_code?: string;
  course_id?: string;
}

export interface ApiReviewAdmissionRequest {
  action: ApiReviewAction;
  review_note?: string | null;
  enroll_now?: boolean;
  student_code?: string | null;
  course_id?: string | null;
  investor_id?: string | null;
  instructor_id?: string | null;
  contact_instructor_id?: string | null;
  health_check_date?: string | null;
}

// ==================== PUBLIC ENDPOINTS ====================

export const PUBLIC_ADMISSION_CATALOG_KEY = ['/api/v1/public/admissions/catalog'] as const;

export const getPublicAdmissionCatalog = (signal?: AbortSignal) =>
  customInstance<{ data: ApiPublicAdmissionCatalog }>({
    url: '/api/v1/public/admissions/catalog',
    method: 'GET',
    signal,
  });

export function usePublicAdmissionCatalog() {
  return useQuery({
    queryKey: PUBLIC_ADMISSION_CATALOG_KEY,
    queryFn: ({ signal }) => getPublicAdmissionCatalog(signal),
    staleTime: 60_000,
    retry: 1,
  });
}

export const submitOnlineAdmission = (formData: FormData) =>
  customInstance<{ data: ApiPublicAdmissionReceipt }>({
    url: '/api/v1/public/admissions',
    method: 'POST',
    data: formData,
  });

export function useSubmitOnlineAdmission() {
  return useMutation({
    mutationFn: (formData: FormData) => submitOnlineAdmission(formData),
  });
}

export const lookupOnlineAdmission = (
  code: string,
  cccdLast4: string,
  signal?: AbortSignal,
) =>
  customInstance<{ data: ApiPublicAdmissionLookup }>({
    url: '/api/v1/public/admissions/lookup',
    method: 'GET',
    params: { code, cccd_last4: cccdLast4 },
    signal,
  });

export const supplementOnlineAdmission = (code: string, formData: FormData) =>
  customInstance<{ data: ApiPublicAdmissionLookup }>({
    url: `/api/v1/public/admissions/${encodeURIComponent(code)}/supplement`,
    method: 'POST',
    data: formData,
  });

export function useSupplementOnlineAdmission() {
  return useMutation({
    mutationFn: ({ code, formData }: { code: string; formData: FormData }) =>
      supplementOnlineAdmission(code, formData),
  });
}

// ==================== PROTECTED STAFF ENDPOINTS ====================

export const ADMISSIONS_LIST_KEY = '/api/v1/admissions';
export const ADMISSION_CLASSES_KEY = '/api/v1/admissions/classes';
export const ADMISSION_CAMPUSES_KEY = '/api/v1/admissions/campuses';

export function useListOnlineAdmissions(params: ListOnlineAdmissionsParams, enabled = true) {
  return useQuery({
    queryKey: [ADMISSIONS_LIST_KEY, params] as const,
    queryFn: ({ signal }) =>
      customInstance<{ data: ApiAdmissionListPayload }>({
        url: ADMISSIONS_LIST_KEY,
        method: 'GET',
        params,
        signal,
      }),
    enabled,
  });
}

export function useGetOnlineAdmission(id: string | null) {
  return useQuery({
    queryKey: [ADMISSIONS_LIST_KEY, id] as const,
    queryFn: ({ signal }) =>
      customInstance<{ data: ApiOnlineAdmission }>({
        url: `${ADMISSIONS_LIST_KEY}/${id}`,
        method: 'GET',
        signal,
      }),
    enabled: Boolean(id),
  });
}

export const getOnlineAdmissionDocumentUrl = (
  id: string,
  docType: string,
  view = true,
) =>
  customInstance<{ data: { url: string; expires_in: number } }>({
    url: `${ADMISSIONS_LIST_KEY}/${id}/documents/${encodeURIComponent(docType)}/download`,
    method: 'GET',
    params: { view: view ? '1' : '0' },
  });

export function useReviewOnlineAdmission() {
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: ApiReviewAdmissionRequest }) =>
      customInstance<{ data: ApiOnlineAdmission }>({
        url: `${ADMISSIONS_LIST_KEY}/${id}/review`,
        method: 'PATCH',
        data,
      }),
  });
}

export function useListTrainingClasses(
  params?: { active_only?: boolean; online_only?: boolean },
  enabled = true,
) {
  return useQuery({
    queryKey: [ADMISSION_CLASSES_KEY, params ?? {}] as const,
    queryFn: ({ signal }) =>
      customInstance<{ data: ApiTrainingClass[] }>({
        url: ADMISSION_CLASSES_KEY,
        method: 'GET',
        params,
        signal,
      }),
    enabled,
  });
}

export function useUpsertTrainingClass() {
  return useMutation({
    mutationFn: ({
      code,
      data,
    }: {
      code: string;
      data: ApiUpsertTrainingClassRequest;
    }) =>
      customInstance<{ data: ApiTrainingClass }>({
        url: `${ADMISSION_CLASSES_KEY}/${encodeURIComponent(code)}`,
        method: 'PUT',
        data,
      }),
  });
}

export function useListAdmissionCampuses(
  params?: { active_only?: boolean },
  enabled = true,
) {
  return useQuery({
    queryKey: [ADMISSION_CAMPUSES_KEY, params ?? {}] as const,
    queryFn: ({ signal }) =>
      customInstance<{ data: ApiAdmissionCampus[] }>({
        url: ADMISSION_CAMPUSES_KEY,
        method: 'GET',
        params,
        signal,
      }),
    enabled,
  });
}

export function useUpsertAdmissionCampus() {
  return useMutation({
    mutationFn: ({
      code,
      data,
    }: {
      code: string;
      data: ApiUpsertAdmissionCampusRequest;
    }) =>
      customInstance<{ data: ApiAdmissionCampus }>({
        url: `${ADMISSION_CAMPUSES_KEY}/${encodeURIComponent(code)}`,
        method: 'PUT',
        data,
      }),
  });
}

export function useDeleteAdmissionCampus() {
  return useMutation({
    mutationFn: (code: string) =>
      customInstance<{ data: { deleted: boolean } }>({
        url: `${ADMISSION_CAMPUSES_KEY}/${encodeURIComponent(code)}`,
        method: 'DELETE',
      }),
  });
}

export function useSetCampusTrainingClass() {
  return useMutation({
    mutationFn: ({
      campusCode,
      classCode,
      onlineEnabled,
    }: {
      campusCode: string;
      classCode: string;
      onlineEnabled: boolean;
    }) =>
      customInstance<{ data: ApiAdmissionCampus }>({
        url: `${ADMISSION_CAMPUSES_KEY}/${encodeURIComponent(campusCode)}/classes/${encodeURIComponent(classCode)}`,
        method: 'PUT',
        data: { online_enabled: onlineEnabled },
      }),
  });
}
