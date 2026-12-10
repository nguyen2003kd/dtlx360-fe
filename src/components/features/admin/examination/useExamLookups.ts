import { useMemo } from 'react';
import { workflowStepLabel } from '@/lib/workflow-steps';
import { useGetSetting } from '@/api/endpoints/settings/settings';
import { useEnrollmentLookup, useStudentLookup } from '@/hooks/use-paged-lookups';

export function useLicenseClasses(): string[] {
  const programs = useGetSetting('training.programs');
  return useMemo(() => {
    const value = programs.data?.data?.value;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
    return Object.keys(value as Record<string, unknown>).sort();
  }, [programs.data]);
}

/** enrollment_id → "mã HV · họ tên" cho các picker. */

export function useEnrollmentLabels(courseId?: string) {
  const enrollments = useEnrollmentLookup(courseId ? { course_id: courseId } : {});
  const students = useStudentLookup();
  return useMemo(() => {
    const stu = new Map<string, string>();
    for (const s of students.data?.data ?? [])
      if (s.id) stu.set(s.id, `${s.code ?? ''} ${s.full_name ?? ''}`.trim());
    const out = new Map<string, { label: string; step: number; course_id: string }>();
    for (const e of enrollments.data?.data ?? []) {
      if (!e.id) continue;
      out.set(e.id, {
        label:
          (stu.get(e.student_id ?? '') ?? e.id.slice(0, 8)) +
          ` · ${workflowStepLabel(e.workflow_step)}`,
        step: e.workflow_step ?? 0,
        course_id: e.course_id ?? '',
      });
    }
    return {
      map: out,
      loading: enrollments.isPending || students.isPending,
      error: enrollments.error ?? students.error,
    };
  }, [
    enrollments.data,
    students.data,
    enrollments.isPending,
    students.isPending,
    enrollments.error,
    students.error,
  ]);
}

// ============================ Session form ============================
