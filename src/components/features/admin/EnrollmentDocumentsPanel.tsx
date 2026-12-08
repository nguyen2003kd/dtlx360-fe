import { useRef, useState } from 'react';
import { Camera, Download, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/shared/Field';
import { useAuthStore } from '@/stores/auth';
import {
  downloadEnrollmentDocument,
  downloadEnrollmentDossier,
  useGetEnrollment,
  useGetEnrollmentDossierStatus,
  useMarkEnrollmentDocument,
  useUploadEnrollmentDocument,
} from '@/api/endpoints/enrollments/enrollments';
import type { Enrollment, DocEntry } from '@/api/models';
import { queryClient } from '@/lib/query-client';
import { getErrorMessage } from '@/utils/error';
import { StatusBadge } from './common';
import { fmtDate } from './format';
import { ALLOWED_DOC_EXT, validateUploadFile, prepareDocumentFile, MAX_DOC_SIZE } from './upload';

export type DocType =
  | 'portrait'
  | 'cccd'
  | 'health_check'
  | 'application_form'
  | 'commitment'
  | 'training_contract'
  | 'dat_photo'
  | 'gplx'
  | 'other';

export const DOC_TYPES: Array<[DocType, string]> = [
  ['portrait', 'Ảnh chân dung'],
  ['cccd', 'Căn cước công dân'],
  ['health_check', 'Giấy khám sức khoẻ'],
  ['application_form', 'Đơn đề nghị học lái xe'],
  ['commitment', 'Bản cam kết'],
  ['training_contract', 'Hợp đồng đào tạo'],
  ['dat_photo', 'Hình nhận dạng DAT'],
  ['gplx', 'GPLX đã có'],
  ['other', 'Khác'],
];

export function EnrollmentDocumentsPanel({ enrollment }: { enrollment: Enrollment }) {
  const enrollmentId = enrollment.id ?? '';
  const mark = useMarkEnrollmentDocument();
  const upload = useUploadEnrollmentDocument();
  const dossier = useGetEnrollmentDossierStatus(enrollmentId);
  const permissions = useAuthStore((s) => s.permissions);
  const canWrite = permissions.has('enrollment:write');
  const canUpload = canWrite || permissions.has('document:write');
  const cameraRef = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [uploadType, setUploadType] = useState<DocType>('cccd');
  const detail = useGetEnrollment(enrollmentId, { query: { enabled: !!enrollmentId && permissions.has('enrollment:read') } });
  const docs = (detail.data?.data?.documents ?? enrollment.documents ?? {}) as Record<string, DocEntry | undefined>;
  const rules = dossier.data?.data;
  const statusByType = new Map((rules?.items ?? []).map((it) => [it.doc_type, it]));

  const togglePaper = (docType: DocType, has: boolean) => {
    if (!canWrite || !enrollmentId || mark.isPending) return;
    mark.mutate(
      { id: enrollmentId, docType, data: { has_paper: !has } },
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: ['/api/v1/enrollments'] });
          void detail.refetch();
          void queryClient.invalidateQueries({
            queryKey: [`/api/v1/enrollments/${enrollmentId}/dossier-status`],
          });
          toast.success(!has ? 'Đã đánh dấu có bản giấy' : 'Đã bỏ đánh dấu bản giấy');
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    );
  };

  const onDownload = async (docType: DocType) => {
    if (!permissions.has('enrollment:read') || !enrollmentId || downloading) return;
    setDownloading(docType);
    try {
      const response = await downloadEnrollmentDocument(enrollmentId, docType);
      const url = response.data?.url;
      if (!url || !/^https?:\/\//i.test(url))
        throw new Error('Không nhận được liên kết tải hợp lệ.');
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDownloading(null);
    }
  };

  const onDownloadDossier = async () => {
    if (!permissions.has('enrollment:read') || !enrollmentId || downloading) return;
    setDownloading('all');
    try {
      const blob = await downloadEnrollmentDossier(enrollmentId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `ho-so-${enrollmentId}.zip`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) { toast.error(getErrorMessage(error)); }
    finally { setDownloading(null); }
  };

  const onUpload = async (file: File) => {
    if (!canUpload || !enrollmentId || inFlight.current || upload.isPending) return;
    const error = validateUploadFile(file.name, file.size);
    if (error) {
      toast.error(error);
      return;
    }
    inFlight.current = true;
    let prepared: File | null;
    try { prepared = await prepareDocumentFile(file); } catch { prepared = null; }
    if (!prepared || prepared.size > MAX_DOC_SIZE) {
      inFlight.current = false;
      toast.error('Không đọc được ảnh hoặc tệp vượt 1,5 MB sau khi thu nhỏ.');
      return;
    }
    upload.mutate(
      { id: enrollmentId, data: { file: prepared, doc_type: uploadType } },
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: ['/api/v1/enrollments'] });
          void queryClient.invalidateQueries({
            queryKey: [`/api/v1/enrollments/${enrollmentId}/dossier-status`],
          });
          void detail.refetch();
          toast.success('Đã tải giấy tờ lên');
        },
        onError: (err) => toast.error(getErrorMessage(err)),
        onSettled: () => {
          inFlight.current = false;
        },
      },
    );
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Giấy tờ tính “đã nộp” khi có <b>file tải lên</b> hoặc <b>bản giấy</b>
        {dossier.isPending
          ? ' — đang kiểm tra quy tắc hồ sơ.'
          : dossier.isError
            ? ' — không tải được quy tắc hồ sơ.'
            : rules?.rules_configured
              ? ' — đã áp dụng quy tắc hồ sơ đã cấu hình (một số loại có thể bắt buộc file).'
              : ' — chưa cấu hình quy tắc bắt buộc theo hạng (documents.rules); đánh dấu “Bắt buộc” chỉ là tham khảo.'}
        Upload thành công không đồng nghĩa đủ hồ sơ.
      </p>
      {rules?.rules_configured && (rules.missing_required?.length ?? 0) > 0 && (
        <p role="alert" className="rounded-md bg-amber-50 p-2 text-sm text-amber-800">
          Thiếu giấy tờ bắt buộc: {(rules.missing_required ?? []).join(', ')}
        </p>
      )}
      {detail.isError && <p role="alert" className="text-sm text-destructive">{getErrorMessage(detail.error)}</p>}
      {permissions.has('enrollment:read') && <div className="flex justify-end"><Button variant="outline"
        disabled={!!downloading || detail.isError || !Object.values(docs).some((d) => d?.file_key)}
        loading={downloading === 'all'} onClick={() => void onDownloadDossier()}><Download size={15} /> Tải bộ hồ sơ (.zip)</Button></div>}
      <div className="ops-table-scroll">
        <table>
          <thead>
            <tr>
              <th>Giấy tờ</th>
              <th>File</th>
              <th>Bản giấy</th>
              <th>Cập nhật</th>
            </tr>
          </thead>
          <tbody>
            {DOC_TYPES.map(([key, label]) => {
              const d = docs[key];
              const hasFile = !!d?.file_key;
              const hasPaper = !!d?.has_paper;
              const rule = statusByType.get(key);
              return (
                <tr key={key}>
                  <td className="font-medium">
                    {label}
                    {rules?.rules_configured && rule?.required && (
                      <StatusBadge label="Bắt buộc" tone="warn" />
                    )}
                  </td>
                  <td>
                    {hasFile ? (
                      <div className="flex flex-wrap items-center gap-1">
                        <StatusBadge label="Đã tải file" tone="good" />
                        {permissions.has('enrollment:read') && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="ops-row-action"
                            title="Tải giấy tờ"
                            aria-label={'Tải ' + label}
                            disabled={!!downloading}
                            onClick={() => void onDownload(key)}
                          >
                            <Download className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={hasPaper}
                        disabled={!canWrite || mark.isPending}
                        onChange={() => togglePaper(key, hasPaper)}
                      />
                      {hasPaper ? 'Đã nộp' : 'Chưa nộp'}
                    </label>
                  </td>
                  <td className="text-muted-foreground">
                    {d?.updated_at || d?.paper_at ? fmtDate(d.updated_at ?? d.paper_at) : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {canUpload && (
        <div className="flex flex-wrap items-end gap-2">
          <Select
            value={uploadType}
            onChange={(e) => setUploadType(e.target.value as typeof uploadType)}
            disabled={upload.isPending}
            aria-label="Loại giấy tờ"
            className="w-56"
          >
            {DOC_TYPES.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Select>
          <Button
            variant="outline"
            disabled={upload.isPending}
            onClick={() => fileRef.current?.click()}
          >
            <Upload className="h-4 w-4" />
            {upload.isPending ? 'Đang tải...' : 'Tải file lên'}
          </Button>
          <Button
            variant="outline"
            disabled={upload.isPending}
            onClick={() => cameraRef.current?.click()}
          >
            <Camera className="h-4 w-4" />
            Chụp giấy tờ
          </Button>
          <input
            ref={cameraRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUpload(f);
              e.target.value = '';
            }}
          />
          <input
            ref={fileRef}
            type="file"
            accept={ALLOWED_DOC_EXT.map((ext) => '.' + ext).join(',')}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUpload(f);
              e.target.value = '';
            }}
          />
        </div>
      )}
    </div>
  );
}