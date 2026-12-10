import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/shared/FormDialog';
import { Loading } from '@/components/shared/Feedback';
import { Can } from '@/auth/PermissionGuard';
import { getErrorMessage } from '@/utils/error';
import { queryClient } from '@/lib/query-client';
import { StatusBadge } from '@/components/features/admin/common';
import { useAddExamCandidate, useBulkAddExamCandidates, useListExamCandidates } from '@/api/endpoints/examination/examination';
import { useGraduationEligibilityPreview } from '@/api/endpoints/graduation/graduation';
import type { ExamSession } from '@/api/models';
import { ELIGIBILITY_LABELS, ELIGIBILITY_TONE } from '@/components/features/admin/examination/exam-meta';
import { useEnrollmentLabels } from '@/components/features/admin/examination/useExamLookups';

export function AddCandidateDialog({
  session,
  onClose,
}: {
  session: ExamSession | null;
  onClose: () => void;
}) {
  const isGrad = session?.session_type === 'GRADUATION';
  const courseId = (session?.meta as { course_id?: string } | undefined)?.course_id;
  const {
    map: labels,
    loading,
    error: lookupError,
  } = useEnrollmentLabels(isGrad ? courseId : undefined);
  const preview = useGraduationEligibilityPreview(session?.id ?? '', {
    query: { enabled: !!session?.id && isGrad },
  });
  const candidates = useListExamCandidates(session?.id ?? '', {
    query: { enabled: !!session?.id },
  });
  const add = useAddExamCandidate();
  const bulk = useBulkAddExamCandidates();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulkResult, setBulkResult] = useState<{
    added?: string[];
    skipped?: { enrollment_id?: string; student_code?: string; reason?: string }[];
  } | null>(null);
  // ORM-095 — "Thêm HV đủ điều kiện": picker mặc định chỉ liệt kê
  // enrollment ở bước 6 (đăng ký SH) hoặc 8 (thi lại) — đúng gate BE
  // RegisterCandidate; toggle hiện tất cả cho trường hợp đặc biệt.
  const [showAll, setShowAll] = useState(false);
  const inSession = useMemo(
    () =>
      new Set(
        (candidates.data?.data ?? []).map((c) => c.enrollment_id).filter(Boolean) as string[],
      ),
    [candidates.data],
  );

  const rows = isGrad ? (preview.data?.data?.rows ?? []) : [];
  const selectable = isGrad
    ? rows.filter((r) => !inSession.has(r.enrollment_id ?? ''))
    : [...labels.entries()]
        .filter(
          ([id, v]) =>
            !inSession.has(id) && (showAll || v.step === 6 || v.step === 8),
        )
        .map(([id, v]) => ({
          enrollment_id: id,
          student_code: v.label,
          full_name: '',
          eligibility: undefined,
        }));

  const onAddPicked = async (allEligible: boolean) => {
    if (!session?.id) return;
    try {
      const resp = await bulk.mutateAsync({
        id: session.id,
        data: allEligible ? { all_eligible: true } : { enrollment_ids: [...picked] },
      });
      const r = resp.data;
      setBulkResult(r ?? null);
      toast.success(
        `Đã thêm ${r?.added?.length ?? 0} học viên` +
          (r?.skipped?.length ? `, bỏ qua ${r.skipped.length}` : ''),
      );
      setPicked(new Set());
      void queryClient.invalidateQueries({
        queryKey: [`/api/v1/exam-sessions/${session.id}/candidates`],
      });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const onRegister = async () => {
    if (!session?.id || !picked.size) return;
    try {
      for (const eid of picked) {
        await add.mutateAsync({ id: session.id, data: { enrollment_id: eid } });
      }
      toast.success(`Đã đăng ký ${picked.size} thí sinh`);
      setPicked(new Set());
      void queryClient.invalidateQueries({
        queryKey: [`/api/v1/exam-sessions/${session.id}/candidates`],
      });
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <FormDialog
      open={!!session}
      onOpenChange={(o) => !o && onClose()}
      pending={add.isPending || bulk.isPending}
      title={isGrad ? 'Thêm học viên vào kỳ xét' : 'Đăng ký thí sinh sát hạch'}
      className="max-w-4xl"
    >
      {isGrad && (
        <p className="mb-3 text-xs text-muted-foreground">
          Điều kiện đánh giá theo 5 chỉ số + hồ sơ + sức khỏe — cùng một logic với màn Điều kiện
          tốt nghiệp. Chọn từng học viên hoặc thêm toàn bộ đủ điều kiện.
        </p>
      )}
      {!isGrad && (
        <label className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={showAll}
            onChange={(e) => setShowAll(e.target.checked)}
          />
          Hiện tất cả (mặc định chỉ HV ở bước Đăng ký sát hạch / Thi lại)
        </label>
      )}
      {lookupError && (
        <p role="alert" className="text-sm text-destructive">
          {getErrorMessage(lookupError)}
        </p>
      )}
      {loading || (isGrad && preview.isPending) ? (
        <Loading label="Đang đánh giá điều kiện..." />
      ) : (
        <div className="max-h-96 overflow-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-muted">
              <tr>
                <th className="p-2 text-left">Chọn</th>
                <th className="p-2 text-left">Học viên</th>
                {isGrad && <th className="p-2 text-left">Điều kiện</th>}
                {isGrad && <th className="p-2 text-left">Lý do</th>}
              </tr>
            </thead>
            <tbody>
              {selectable.map((r) => {
                const id = r.enrollment_id ?? '';
                const status = r.eligibility?.status;
                const disabled = isGrad && status !== 'ELIGIBLE';
                return (
                  <tr key={id} className="border-t">
                    <td className="p-2">
                      <input
                        type="checkbox"
                        aria-label={`Chọn ${r.student_code ?? id}`}
                        disabled={disabled}
                        checked={picked.has(id)}
                        onChange={(e) =>
                          setPicked((s) => {
                            const n = new Set(s);
                            if (e.target.checked) n.add(id);
                            else n.delete(id);
                            return n;
                          })
                        }
                      />
                    </td>
                    <td className="p-2">
                      {r.student_code} {r.full_name}
                    </td>
                    {isGrad && (
                      <td className="p-2">
                        <StatusBadge
                          label={ELIGIBILITY_LABELS[status ?? ''] ?? status ?? '—'}
                          tone={ELIGIBILITY_TONE[status ?? ''] ?? 'muted'}
                        />
                      </td>
                    )}
                    {isGrad && (
                      <td className="p-2 text-xs text-muted-foreground">
                        {(r.eligibility?.reasons ?? []).join('; ')}
                      </td>
                    )}
                  </tr>
                );
              })}
              {!selectable.length && (
                <tr>
                  <td colSpan={4} className="p-3 text-center text-muted-foreground">
                    Không còn học viên nào để thêm.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {bulkResult?.skipped?.length ? (
        <details className="mt-3 rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">
            {bulkResult.skipped.length} học viên bị bỏ qua
          </summary>
          <ul className="mt-2 space-y-1 text-muted-foreground">
            {bulkResult.skipped.map((s, i) => (
              <li key={i}>
                · {s.student_code ?? s.enrollment_id}: {s.reason}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={add.isPending || bulk.isPending}>
          Đóng
        </Button>
        {isGrad ? (
          <>
            <Can permission="exam:manage">
              <Button
                variant="outline"
                onClick={() => onAddPicked(true)}
                disabled={bulk.isPending}
              >
                Thêm toàn bộ đủ điều kiện
              </Button>
              <Button
                onClick={() => onAddPicked(false)}
                disabled={!picked.size || bulk.isPending}
              >
                Thêm {picked.size} học viên đã chọn
              </Button>
            </Can>
          </>
        ) : (
          <Can permission="exam:manage">
            <Button onClick={onRegister} disabled={!picked.size || add.isPending}>
              Đăng ký {picked.size} thí sinh
            </Button>
          </Can>
        )}
      </div>
    </FormDialog>
  );
}

// ============================ Pay fee dialog ==========================
