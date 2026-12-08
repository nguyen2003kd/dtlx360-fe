import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Select } from '@/components/shared/Field';
import { StatusBadge } from './common';
import { getErrorMessage } from '@/utils/error';
import { queryClient } from '@/lib/query-client';
import {
  downloadImportTemplate,
  runImportFile,
  type GenericImportReport,
  type ImportKind,
} from '@/api/v4-extensions';

const panel = 'rounded-lg border bg-card p-4 sm:p-5';

interface ImportSpec {
  kind: ImportKind;
  title: string;
  system: string;
  actor: string;
  description: string;
  columnsHint: string;
  invalidateKeys: string[];
}

const IMPORT_SPECS: ImportSpec[] = [
  {
    kind: 'vehicles',
    title: 'Danh sách xe tập lái & thiết bị DAT',
    system: 'Sở GTVT / Quản lý phương tiện',
    actor: 'TP Đào tạo · Kỹ thuật · Admin',
    description:
      'Nhập mới hoặc cập nhật biển số, hạng xe, nguồn sở hữu (CENTER / INVESTOR / RENTED), hạn giấy phép, đăng kiểm, bảo hiểm và IMEI DAT.',
    columnsHint:
      'plate_number*, license_class*, ownership_type*, investor_code, brand, permit_no, permit_expires_at, inspection_expires_at, insurance_expires_at, dat_imei, dat_status',
    invalidateKeys: ['/api/v1/vehicles'],
  },
  {
    kind: 'instructors',
    title: 'Danh sách giáo viên cơ hữu & liên kết',
    system: 'Quản lý nhân sự đào tạo',
    actor: 'TP Đào tạo · Kỹ thuật · Admin',
    description:
      'Nhập mới hoặc cập nhật mã giáo viên, họ tên, phân loại (THEORY / PRACTICE / BOTH), hạng dạy, biển số xe phân công, hạn chứng chỉ và điện thoại.',
    columnsHint:
      'code*, full_name*, instructor_type*, license_class, plate_number, cert_expires_at, phone, has_zalo, employment_type, hired_at, status',
    invalidateKeys: ['/api/v1/instructors'],
  },
  {
    kind: 'theory',
    title: 'Tiến độ học Lý thuyết trực tuyến (LMS)',
    system: 'Phần mềm LMS Lý thuyết',
    actor: 'TP Đào tạo · Kỹ thuật · Admin',
    description:
      'Đồng bộ tổng giờ học lý thuyết và kết quả theo từng môn/nội dung. Tự động chống cộng trùng khi import lại cùng file.',
    columnsHint:
      'student_code*, course_code*, content*, total_hours*, result, recorded_at, session_date',
    invalidateKeys: ['/api/v1/courses', '/api/v1/enrollments'],
  },
  {
    kind: 'cabin',
    title: 'Tiến độ học Cabin điện tử mô phỏng',
    system: 'Hệ thống máy Cabin mô phỏng',
    actor: 'Kỹ thuật · TP Đào tạo · Admin',
    description:
      'Đồng bộ số giờ học mô phỏng theo máy Cabin, phiên học và kết quả hoàn thành vào hồ sơ đào tạo học viên.',
    columnsHint: 'student_code*, course_code*, hours*, session_date, machine_no, content, result',
    invalidateKeys: ['/api/v1/courses', '/api/v1/enrollments'],
  },
  {
    kind: 'dat',
    title: 'Dữ liệu hành trình thực hành DAT (BA GPS)',
    system: 'Phần mềm giám sát hành trình DAT',
    actor: 'Kỹ thuật · TP Đào tạo · Admin',
    description:
      'Đồng bộ số giờ, quãng đường km, giờ ban đêm và giờ xe số tự động; tự động kiểm tra chéo mã giáo viên và biển số xe.',
    columnsHint:
      'student_code*, course_code*, instructor_code*, plate_number*, session_date*, start_time, hours*, km, night_hours, auto_hours',
    invalidateKeys: ['/api/v1/courses', '/api/v1/enrollments'],
  },
  {
    kind: 'c08',
    title: 'Tra cứu vi phạm giao thông (C08)',
    system: 'Cổng dữ liệu Cục CSGT (C08)',
    actor: 'TP Đào tạo · Kỹ thuật · Admin',
    description:
      'Ghi nhận quyết định vi phạm gắn với hồ sơ học viên để cảnh báo trước khi lập Báo cáo 2 và đăng ký sát hạch (bỏ qua hồ sơ đã có ngày trả lại).',
    columnsHint:
      'student_code*, violation_code, description, decision_no, violated_at, returned_at',
    invalidateKeys: ['/api/v1/students', '/api/v1/alerts/students'],
  },
];

const EXTERNAL_FLOWS = [
  {
    system: 'Sở GTVT / Cục ĐBVN (BC1 & BC2)',
    direction: '2 chiều (Xuất XML/Excel & Nhập phản hồi)',
    cadence: 'Theo từng khóa học',
    target: '/admin/courses',
    targetLabel: 'Quản lý tại Khóa học & Báo cáo 2',
  },
  {
    system: 'Trung tâm Sát hạch (SBD & Kết quả thi)',
    direction: '2 chiều (Đăng ký DS thi & Import SBD / Kết quả)',
    cadence: 'Theo từng kỳ sát hạch',
    target: '/admin/exams',
    targetLabel: 'Import SBD / Kết quả tại Kỳ sát hạch',
  },
  {
    system: 'LMS Lý thuyết · Cabin điện tử · BA GPS DAT',
    direction: 'Chiều vào (Import Excel 2 bước kiểm tra)',
    cadence: 'Hằng ngày / Hằng tuần',
    target: '#importer',
    targetLabel: 'Thực hiện ngay bên dưới',
  },
  {
    system: 'Cổng tra cứu vi phạm C08 & Thiết bị QR CCCD',
    direction: 'Chiều vào (Quét QR tại chỗ & Import C08)',
    cadence: 'Khi tiếp nhận hồ sơ & Trước xét tốt nghiệp',
    target: '/admin/students',
    targetLabel: 'Quét QR tại Tiếp nhận học viên',
  },
];

export default function DataHubPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const paramKind = searchParams.get('kind') as ImportKind | null;
  const initialKind: ImportKind = IMPORT_SPECS.some((s) => s.kind === paramKind)
    ? (paramKind as ImportKind)
    : 'dat';

  const [kind, setKind] = useState<ImportKind>(initialKind);
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<GenericImportReport | null>(null);
  const [busy, setBusy] = useState<'template' | 'preview' | 'confirm' | ''>('');
  const fileRef = useRef<HTMLInputElement>(null);

  const spec = IMPORT_SPECS.find((s) => s.kind === kind) ?? IMPORT_SPECS[0];

  const selectKind = (next: ImportKind) => {
    setKind(next);
    setSearchParams({ kind: next }, { replace: true });
    setFile(null);
    setReport(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const onDownloadTemplate = async () => {
    setBusy('template');
    try {
      await downloadImportTemplate(kind);
      toast.success(`Đã tải tệp mẫu ${kind}.xlsx`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const onPreview = async () => {
    if (!file) {
      toast.error('Vui lòng chọn tệp Excel (.xlsx)');
      return;
    }
    setBusy('preview');
    try {
      const res = await runImportFile(kind, file, true);
      setReport(res ?? null);
      toast.success('Đã kiểm tra dữ liệu tệp Excel (chưa ghi vào CSDL)');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const onConfirm = async () => {
    if (!file) return;
    setBusy('confirm');
    try {
      const res = await runImportFile(kind, file, false);
      setReport(res ?? null);
      for (const k of spec.invalidateKeys) {
        void queryClient.invalidateQueries({ queryKey: [k] });
      }
      toast.success(
        `Đã nhập chính thức: ${res?.applied ?? 0} dòng áp dụng (${res?.inserted ?? 0} mới · ${res?.updated ?? 0} cập nhật)`,
      );
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="space-y-4">
      <header className="ops-page-heading">
        <div>
          <h1>Nhập & kết nối dữ liệu</h1>
          <p>
            Cổng đồng bộ dữ liệu tập trung với các hệ thống bên ngoài (Sở GTVT, LMS Lý thuyết, Cabin
            mô phỏng, thiết bị hành trình DAT, C08 và Trung tâm Sát hạch) theo quy trình kiểm tra
            trước 2 bước.
          </p>
        </div>
      </header>

      <div className={panel}>
        <h2 className="mb-3 text-base font-semibold">Bản đồ luồng trao đổi dữ liệu bên ngoài</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {EXTERNAL_FLOWS.map((f) => (
            <div key={f.system} className="rounded-md border p-3 text-sm">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold">{f.system}</p>
                <StatusBadge label={f.cadence} tone="muted" />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{f.direction}</p>
              {f.target.startsWith('/') ? (
                <Link
                  to={f.target}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  {f.targetLabel} <ExternalLink size={12} />
                </Link>
              ) : (
                <span className="mt-2 inline-block text-xs font-medium text-emerald-700">
                  {f.targetLabel}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      <div id="importer" className={panel}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Nhập dữ liệu Excel (Kiểm tra → Xác nhận)</h2>
            <p className="text-xs text-muted-foreground">
              Bước 1 chạy thử trong giao dịch nháp để phát hiện dòng lỗi mà không làm bẩn dữ liệu;
              Bước 2 ghi chính thức và lưu nhật ký kiểm toán.
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => void onDownloadTemplate()}
            disabled={busy !== ''}
          >
            <Download size={14} />
            {busy === 'template' ? 'Đang tạo mẫu...' : `Tải tệp mẫu (${kind}.xlsx)`}
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {IMPORT_SPECS.map((item) => {
            const active = item.kind === kind;
            return (
              <button
                key={item.kind}
                type="button"
                onClick={() => selectKind(item.kind)}
                className={`rounded-md border p-3 text-left transition ${
                  active
                    ? 'border-primary bg-primary/5 ring-1 ring-primary'
                    : 'hover:border-muted-foreground/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">{item.title}</span>
                  <FileSpreadsheet
                    size={16}
                    className={active ? 'text-primary' : 'text-muted-foreground'}
                  />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{item.system}</p>
                <p className="mt-1.5 text-[11px] font-medium text-muted-foreground">
                  Phụ trách: {item.actor}
                </p>
              </button>
            );
          })}
        </div>

        <div className="mt-4 rounded-md border bg-muted/30 p-3 text-xs">
          <p className="font-medium text-foreground">{spec.title}</p>
          <p className="mt-0.5 text-muted-foreground">{spec.description}</p>
          <p className="mt-1 font-mono text-[11px] text-muted-foreground">
            Cột chuẩn (* bắt buộc): {spec.columnsHint}
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <Field label="Loại dữ liệu nhập">
            <Select
              value={kind}
              onChange={(e) => selectKind(e.target.value as ImportKind)}
              className="w-64"
            >
              {IMPORT_SPECS.map((s) => (
                <option key={s.kind} value={s.kind}>
                  {s.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Chọn tệp Excel (.xlsx)">
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setReport(null);
              }}
              className="block rounded-md border bg-background px-3 py-1.5 text-sm"
            />
          </Field>
          <Button
            variant="outline"
            onClick={() => void onPreview()}
            disabled={!file || busy !== ''}
          >
            <Upload size={14} />
            {busy === 'preview' ? 'Đang kiểm tra...' : '1. Kiểm tra trước (Preview)'}
          </Button>
          {report && report.preview && (report.valid_count ?? 0) > 0 && (
            <Button onClick={() => void onConfirm()} disabled={busy !== ''}>
              <CheckCircle2 size={14} />
              {busy === 'confirm'
                ? 'Đang ghi CSDL...'
                : `2. Xác nhận nhập (${report.valid_count} dòng hợp lệ)`}
            </Button>
          )}
        </div>

        {report && (
          <div className="mt-4 space-y-3 rounded-md border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <StatusBadge
                  label={report.preview ? 'Kết quả kiểm tra nháp' : 'Đã ghi chính thức vào CSDL'}
                  tone={report.preview ? 'warn' : 'good'}
                />
                <span className="text-xs text-muted-foreground">
                  Sheet: {report.sheet} · Mã băm: {report.file_hash?.slice(0, 12)}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <StatusBadge label={`Tổng: ${report.total_rows ?? 0} dòng`} tone="muted" />
                <StatusBadge label={`Hợp lệ: ${report.valid_count ?? 0}`} tone="good" />
                <StatusBadge label={`Thêm mới: ${report.inserted ?? 0}`} tone="good" />
                <StatusBadge label={`Cập nhật: ${report.updated ?? 0}`} tone="warn" />
                <StatusBadge label={`Không đổi: ${report.unchanged ?? 0}`} tone="muted" />
                {(report.skipped_returned ?? 0) > 0 && (
                  <StatusBadge
                    label={`Đã trả lại (bỏ qua): ${report.skipped_returned}`}
                    tone="muted"
                  />
                )}
                {(report.invalid_count ?? 0) > 0 && (
                  <StatusBadge label={`Lỗi: ${report.invalid_count}`} tone="bad" />
                )}
              </div>
            </div>

            {(report.errors ?? []).length > 0 && (
              <div className="max-h-60 overflow-y-auto rounded border bg-rose-50/50 p-2 text-xs">
                <p className="mb-1 font-semibold text-rose-800">
                  Chi tiết dòng lỗi ({report.errors?.length}):
                </p>
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b text-rose-900">
                      <th className="p-1">Dòng</th>
                      <th className="p-1">Cột</th>
                      <th className="p-1">Nguyên nhân</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(report.errors ?? []).map((e, idx) => (
                      <tr key={idx} className="border-b last:border-none">
                        <td className="p-1 font-mono">{e.row ?? '—'}</td>
                        <td className="p-1 font-mono">{e.column || '—'}</td>
                        <td className="p-1 text-rose-800">{e.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
