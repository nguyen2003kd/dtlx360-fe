import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Eye,
  FileCheck2,
  FileSearch,
  GraduationCap,
  MapPin,
  Phone,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Field, Input, Select } from '@/components/shared/Field';
import { Button } from '@/components/ui/button';
import { Badge, Checkbox } from '@/components/ui/premium-controls';
import { appRoutes } from '@/configs/app-routes';
import { copyTextToClipboard } from '@/lib/clipboard';
import { cn } from '@/lib/utils';
import {
  LEARNER_PROFILE_KEY,
  readLearnerProfile,
  writeLocal,
  type Profile,
} from '../practice/learner-storage';
import { PublicSiteShell, type PracticeNavMode } from '../practice/PublicSiteShell';
import {
  ADMISSION_CAMPUSES,
  ADMISSION_DOC_SLOTS,
  ADMISSION_INTAKES,
  ADMISSION_PROGRAMS,
  CENTER_ADMISSION_INFO,
  addMonthsIso,
  ageAtOffsetDays,
  allowedExistingLicenses,
  campusById,
  compressDocumentImage,
  defaultIntakeForSelection,
  detectQrFromDataUrl,
  digitsOnly,
  existingLicenseHint,
  findApplicationForLookup,
  formatVnDate,
  formatVnDateTime,
  intakesForSelection,
  isUpgradeClass,
  loadApplicationImage,
  loadOnlineApplications,
  nextApplicationId,
  parseCccdQrPayload,
  programById,
  saveApplicationImages,
  saveOnlineApplications,
  statusBadgeTone,
  todayIsoDate,
  validateAdmissionApplication,
  type AdmissionClass,
  type AdmissionFormInput,
  type CampusId,
  type DocSlot,
  type OnlineApplication,
} from './admissions-domain';
import '../practice/practice.css';
import './admissions.css';

export type AdmissionsViewMode = 'apply' | 'lookup';

const mediaBase = import.meta.env.BASE_URL + 'practice/v16j/img/';

const INITIAL_FORM: AdmissionFormInput = {
  campus: 'TA',
  licenseClass: 'B',
  intakeCode: defaultIntakeForSelection('TA', 'B'),
  existingLicense: '',
  existingLicenseDate: '',
  fullName: '',
  birthDate: '',
  gender: 'Nam',
  cccd: '',
  cccdIssueDate: '',
  phone: '',
  email: '',
  healthCheckDate: '',
  address: '',
  referrer: '',
  note: '',
  committed: false,
};

function estimateBase64Kb(dataUrl: string): number {
  return Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));
}

function DocumentUploadSlot({
  slot,
  label,
  required,
  hint,
  previewUrl,
  alreadyOnServer,
  busy,
  onSelectFile,
  onClear,
  onPreview,
}: {
  slot: DocSlot;
  label: string;
  required: boolean;
  hint: string;
  previewUrl?: string;
  alreadyOnServer?: boolean;
  busy?: boolean;
  onSelectFile: (slot: DocSlot, file: File) => void;
  onClear: (slot: DocSlot) => void;
  onPreview: (title: string, url: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const ready = Boolean(previewUrl || alreadyOnServer);

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) onSelectFile(slot, file);
  };

  return (
    <div
      className={cn('adm-doc-card', dragging && 'border-emerald-700 bg-emerald-50/60')}
      data-ready={ready ? 'true' : undefined}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={handleDrop}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[13px] font-bold text-[#102a21]">
            {label}
            {required ? (
              <span className="text-[#bf322c]"> *</span>
            ) : (
              <span className="ml-1 font-normal text-xs text-muted-foreground">(nộp sau được)</span>
            )}
          </p>
          <p className="mt-0.5 text-[11.5px] text-muted-foreground">{hint}</p>
        </div>
        {ready && (
          <Badge tone="success">{previewUrl ? `${estimateBase64Kb(previewUrl)} KB` : 'Đã có'}</Badge>
        )}
      </div>

      <div className="adm-doc-preview">
        {previewUrl ? (
          <img src={previewUrl} alt={`Xem trước ${label}`} />
        ) : alreadyOnServer ? (
          <>
            <CheckCircle2 size={24} className="text-[#14634d]" />
            <span className="font-medium text-[#14634d]">Đã có ảnh trong hồ sơ</span>
            <span className="text-[11px]">Chụp hoặc chọn lại nếu muốn thay mới</span>
          </>
        ) : (
          <>
            <Camera size={24} className="text-[#5c786c]" />
            <span>Kéo thả hoặc bấm chọn / chụp ảnh</span>
          </>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        aria-label={label}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onSelectFile(slot, file);
          e.target.value = '';
        }}
      />

      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          type="button"
          variant={ready ? 'outline' : 'soft'}
          size="sm"
          className="flex-1"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          {ready ? <RefreshCw size={13} /> : <Camera size={13} />}
          {ready ? 'Chụp / chọn lại' : 'Chụp / chọn ảnh'}
        </Button>
        {previewUrl && (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={`Xem lớn ${label}`}
              onClick={() => onPreview(label, previewUrl)}
            >
              <Eye size={13} />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-destructive hover:bg-red-50 hover:text-destructive"
              aria-label={`Xoá ${label}`}
              onClick={() => onClear(slot)}
            >
              <Trash2 size={13} />
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

export default function AdmissionsPage({
  initialTab = 'apply',
}: {
  initialTab?: AdmissionsViewMode;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const errorBannerRef = useRef<HTMLDivElement>(null);
  const qrFileRef = useRef<HTMLInputElement>(null);

  const activeTab: AdmissionsViewMode = useMemo(() => {
    const hash = location.hash.toLowerCase();
    if (hash === '#tracuu') return 'lookup';
    if (hash === '#dangky') return 'apply';
    if (location.pathname === appRoutes.admissionsLookup) return 'lookup';
    return initialTab;
  }, [initialTab, location.hash, location.pathname]);

  const [profile, setProfile] = useState<Profile>(readLearnerProfile);
  const [applications, setApplications] = useState<OnlineApplication[]>(loadOnlineApplications);

  const handleEnterProfile = (nextProfile: Profile) => {
    writeLocal(LEARNER_PROFILE_KEY, nextProfile);
    setProfile(nextProfile);
  };

  const handleLogoutProfile = () => {
    writeLocal(LEARNER_PROFILE_KEY, null);
    setProfile(readLearnerProfile());
  };

  const handleNavigatePracticeMode = (nextMode: PracticeNavMode) => {
    navigate(appRoutes.home, { state: { mode: nextMode } });
  };

  // Apply form state
  const [form, setForm] = useState<AdmissionFormInput>(INITIAL_FORM);
  const [images, setImages] = useState<Partial<Record<DocSlot, string>>>({});
  const [busySlot, setBusySlot] = useState<DocSlot | 'qr' | null>(null);
  const [qrRawInput, setQrRawInput] = useState('');
  const [qrNotice, setQrNotice] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  // Lookup & supplement state
  const [lookupCode, setLookupCode] = useState('');
  const [lookupLast4, setLookupLast4] = useState('');
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [foundId, setFoundId] = useState<string | null>(null);
  const [supplementImages, setSupplementImages] = useState<Partial<Record<DocSlot, string>>>({});
  const [supplementNote, setSupplementNote] = useState('');

  // Lightbox preview
  const [lightbox, setLightbox] = useState<{ title: string; url: string } | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeTab, submittedId]);

  const switchTab = (next: AdmissionsViewMode) => {
    setFormError(null);
    setLookupError(null);
    navigate(next === 'lookup' ? appRoutes.admissionsLookup : appRoutes.admissions);
  };

  const today = todayIsoDate();
  const intakeOptions = useMemo(
    () => intakesForSelection(form.campus, form.licenseClass, today),
    [form.campus, form.licenseClass, today],
  );
  const allowedGplx = useMemo(
    () => allowedExistingLicenses(form.licenseClass),
    [form.licenseClass],
  );
  const gplxHint = useMemo(() => existingLicenseHint(form.licenseClass), [form.licenseClass]);
  const upgradeSelected = isUpgradeClass(form.licenseClass);

  const handleCampusOrClassChange = (nextCampus: CampusId, nextClass: AdmissionClass) => {
    const nextAllowed = allowedExistingLicenses(nextClass);
    const nextExisting = nextAllowed.includes(form.existingLicense)
      ? form.existingLicense
      : (nextAllowed[0] ?? '');
    setForm((prev) => ({
      ...prev,
      campus: nextCampus,
      licenseClass: nextClass,
      intakeCode: defaultIntakeForSelection(nextCampus, nextClass, today),
      existingLicense: nextExisting,
    }));
    setFormError(null);
  };

  const applyParsedQr = (rawPayload: string, sourceLabel: string) => {
    const parsed = parseCccdQrPayload(rawPayload);
    if (!parsed) {
      setQrNotice({
        tone: 'warn',
        text: 'Không nhận diện được định dạng mã QR căn cước 12 số. Vui lòng chụp rõ góc mã QR hoặc nhập tay bên dưới.',
      });
      return false;
    }
    const existing = applications.find(
      (item) => digitsOnly(item.cccd) === parsed.cccd && item.status !== 'Từ chối',
    );
    setForm((prev) => ({
      ...prev,
      fullName: parsed.fullName || prev.fullName,
      cccd: parsed.cccd,
      birthDate: parsed.birthDate || prev.birthDate,
      gender: parsed.gender,
      address: parsed.address || prev.address,
      cccdIssueDate: parsed.issueDate || prev.cccdIssueDate,
    }));
    if (existing) {
      setQrNotice({
        tone: 'warn',
        text: `Số căn cước này đã có hồ sơ ${existing.id} (${existing.status}). Bạn có thể chuyển sang tab Tra cứu hồ sơ.`,
      });
    } else {
      setQrNotice({
        tone: 'ok',
        text: `Đã tự động điền họ tên, số căn cước, ngày sinh và địa chỉ từ ${sourceLabel}. Vui lòng kiểm tra lại trước khi gửi.`,
      });
      toast.success('Đã điền thông tin từ mã QR căn cước');
    }
    return true;
  };

  const handleQrImagePick = async (file: File | undefined) => {
    if (!file) return;
    setBusySlot('qr');
    setQrNotice(null);
    try {
      const compressed = await compressDocumentImage(file);
      setImages((prev) => ({ ...prev, cccdT: compressed }));
      const rawQr = await detectQrFromDataUrl(compressed);
      if (rawQr) {
        setQrRawInput(rawQr);
        applyParsedQr(rawQr, 'ảnh chụp căn cước');
      } else {
        setQrNotice({
          tone: 'warn',
          text: 'Đã lưu ảnh vào mục Căn cước – mặt trước, nhưng trình duyệt chưa tách được mã QR trên ảnh. Bạn có thể dán chuỗi QR hoặc nhập tay thông tin.',
        });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không xử lý được ảnh căn cước.');
    } finally {
      setBusySlot(null);
    }
  };

  const handlePickDocImage = async (
    slot: DocSlot,
    file: File,
    target: 'apply' | 'supplement' = 'apply',
  ) => {
    setBusySlot(slot);
    try {
      const compressed = await compressDocumentImage(file);
      if (target === 'apply') {
        setImages((prev) => ({ ...prev, [slot]: compressed }));
        if (slot === 'cccdT' && !form.cccd.trim()) {
          const rawQr = await detectQrFromDataUrl(compressed);
          if (rawQr) applyParsedQr(rawQr, 'ảnh căn cước mặt trước');
        }
      } else {
        setSupplementImages((prev) => ({ ...prev, [slot]: compressed }));
      }
      setFormError(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể đọc ảnh đã chọn.');
    } finally {
      setBusySlot(null);
    }
  };

  const handleSubmitApplication = (event: FormEvent) => {
    event.preventDefault();
    const uploadedSet = new Set(
      (Object.keys(images) as DocSlot[]).filter((key) => Boolean(images[key])),
    );
    const validationMessage = validateAdmissionApplication(form, uploadedSet, applications);
    if (validationMessage) {
      setFormError(validationMessage);
      setTimeout(() => {
        errorBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 40);
      return;
    }

    const id = nextApplicationId(applications);
    const nowIso = new Date().toISOString();
    const record: OnlineApplication = {
      id,
      submittedAt: nowIso,
      fullName: form.fullName.trim().replace(/\s+/g, ' '),
      birthDate: form.birthDate,
      gender: form.gender,
      cccd: digitsOnly(form.cccd),
      cccdIssueDate: form.cccdIssueDate,
      phone: digitsOnly(form.phone),
      email: form.email.trim(),
      address: form.address.trim(),
      campus: form.campus,
      licenseClass: form.licenseClass,
      intakeCode: form.intakeCode,
      existingLicense: form.existingLicense,
      existingLicenseDate: form.existingLicenseDate,
      healthCheckDate: form.healthCheckDate,
      referrer: form.referrer.trim(),
      note: form.note.trim(),
      status: 'Mới nộp',
      supplementRequest: '',
      rejectionReason: '',
      studentCode: '',
      courseName: '',
      docSlots: [...uploadedSet],
      history: [
        {
          at: nowIso,
          actor: 'Thí sinh',
          action: 'Nộp hồ sơ đăng ký trực tuyến',
        },
      ],
    };

    const updated = [record, ...applications];
    setApplications(updated);
    saveOnlineApplications(updated);
    saveApplicationImages(id, images);

    setFormError(null);
    setSubmittedId(id);
    toast.success(`Đã gửi hồ sơ thành công · Mã ${id}`);
  };

  const handleLookupSubmit = (event: FormEvent) => {
    event.preventDefault();
    const match = findApplicationForLookup(applications, lookupCode, lookupLast4);
    if (!match) {
      setFoundId(null);
      setLookupError('Không tìm thấy hồ sơ hoặc 4 số cuối căn cước không khớp.');
      return;
    }
    setLookupError(null);
    setFoundId(match.id);
    setSupplementImages({});
    setSupplementNote('');
  };

  const handleSendSupplement = (event: FormEvent, app: OnlineApplication) => {
    event.preventDefault();
    const addedSlots = (Object.keys(supplementImages) as DocSlot[]).filter((k) =>
      Boolean(supplementImages[k]),
    );
    if (!addedSlots.length && !supplementNote.trim()) {
      toast.error('Vui lòng chụp/chọn ít nhất 1 ảnh bổ sung hoặc nhập ghi chú gửi trung tâm.');
      return;
    }

    saveApplicationImages(app.id, supplementImages);
    const nowIso = new Date().toISOString();
    const mergedSlots = Array.from(new Set([...app.docSlots, ...addedSlots]));
    const actionParts = [
      'Gửi bổ sung hồ sơ',
      addedSlots.length ? `(${addedSlots.length} ảnh)` : '',
      supplementNote.trim() ? `: ${supplementNote.trim()}` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const updated = applications.map((item) =>
      item.id === app.id
        ? {
            ...item,
            status: 'Đã bổ sung' as const,
            docSlots: mergedSlots,
            history: [...item.history, { at: nowIso, actor: 'Thí sinh', action: actionParts }],
          }
        : item,
    );

    setApplications(updated);
    saveOnlineApplications(updated);
    setSupplementImages({});
    setSupplementNote('');
    toast.success('Đã gửi bổ sung hồ sơ tới trung tâm');
  };

  const submittedRecord = useMemo(
    () => (submittedId ? applications.find((item) => item.id === submittedId) ?? null : null),
    [applications, submittedId],
  );

  const foundRecord = useMemo(
    () => (foundId ? applications.find((item) => item.id === foundId) ?? null : null),
    [applications, foundId],
  );

  const sampleSupplementRecord = useMemo(
    () => applications.find((item) => item.status === 'Cần bổ sung') ?? applications[0],
    [applications],
  );

  const healthCheckExpiryWarning = useMemo(() => {
    if (!form.healthCheckDate) return null;
    const expiry = addMonthsIso(form.healthCheckDate, 12);
    if (!expiry) return null;
    if (expiry < today) {
      return `Giấy khám sức khoẻ khám ngày ${formatVnDate(form.healthCheckDate)} đã quá hạn 12 tháng (${formatVnDate(expiry)}). Bạn vẫn có thể nộp hồ sơ và khám bổ sung sau.`;
    }
    return null;
  }, [form.healthCheckDate, today]);

  return (
    <PublicSiteShell
      activeMode="admissions"
      profile={profile}
      onEnterProfile={handleEnterProfile}
      onLogoutProfile={handleLogoutProfile}
      onNavigateMode={handleNavigatePracticeMode}
      onResetAdmissions={() => setSubmittedId(null)}
      shellClassName="public-learning-home"
      mainClassName="site-main-home adm-workspace"
    >
      {/* Editorial Hero Banner */}
      <section className={cn('adm-hero', activeTab === 'lookup' && 'adm-hero-compact')}>
        <div className="adm-hero-bg" aria-hidden="true">
          <img src={mediaBase + 'bg/santap.webp'} alt="" loading="eager" />
        </div>
        <div className="adm-container adm-hero-inner">
          <div>
            <span className="adm-kicker">
              <span className="adm-kicker-bar" />
              {CENTER_ADMISSION_INFO.parentOrg} · THÔNG BÁO TUYỂN SINH
            </span>
            <h1>
              {activeTab === 'lookup' ? (
                <>
                  Tra cứu tiến độ &amp; <em>bổ sung hồ sơ.</em>
                </>
              ) : (
                <>
                  Học lái xe ô tô <em>hạng B, C1</em>
                  <br />
                  nâng hạng D · mô tô A1
                </>
              )}
            </h1>
            <p className="adm-slogan">
              <Sparkles size={15} />
              “{CENTER_ADMISSION_INFO.slogan}”
            </p>
            <p className="adm-hero-lead">
              {activeTab === 'lookup'
                ? 'Kiểm tra trạng thái xét duyệt hồ sơ trực tuyến, xem lịch khai giảng dự kiến và gửi bổ sung ảnh giấy tờ ngay trên điện thoại.'
                : 'Nộp hồ sơ trực tuyến, chụp căn cước gắn chip tự động điền thông tin. Trung tâm kiểm tra giấy tờ từ xa và chuyển thẳng vào hệ thống quản lý đào tạo — không phải khai lại.'}
            </p>

            <div className="adm-hero-actions">
              {activeTab === 'apply' ? (
                <>
                  <a href="#form-tuyen-sinh" className="adm-hero-btn-gold">
                    Điền hồ sơ ngay <ArrowRight size={17} />
                  </a>
                  <button
                    type="button"
                    className="adm-hero-btn-glass"
                    onClick={() => switchTab('lookup')}
                  >
                    <FileSearch size={17} />
                    Tra cứu hồ sơ đã nộp
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="adm-hero-btn-gold"
                  onClick={() => {
                    setSubmittedId(null);
                    switchTab('apply');
                  }}
                >
                  <GraduationCap size={17} />
                  Nộp hồ sơ đăng ký mới
                </button>
              )}
            </div>
          </div>

          <div className="adm-hero-card">
            <div className="adm-hero-card-head">
              <strong>Đợt khoá học &amp; Điểm ghi danh</strong>
              <span>Nhận hồ sơ hằng ngày</span>
            </div>
            <div className="adm-intake-rows">
              {ADMISSION_INTAKES.map((item) => {
                const campus = campusById(item.campus);
                const isOpen = item.openingDate >= today;
                return (
                  <div key={item.code} className="adm-intake-row">
                    <span className="adm-intake-tag">
                      Hạng {item.licenseClass === 'B' ? 'B số sàn' : item.licenseClass}
                    </span>
                    <span className="truncate text-white/95">
                      Khoá <strong>{item.code}</strong> · {campus.shortName}
                    </span>
                    <span className="adm-intake-date">
                      {isOpen ? 'KG ' : 'Đã KG '}
                      {formatVnDate(item.openingDate)}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="adm-hero-chips">
              {CENTER_ADMISSION_INFO.legalBases.map((law) => (
                <span key={law}>{law}</span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Mode Switcher Sub-bar */}
      <div className="adm-mode-bar">
        <div className="adm-container adm-mode-bar-inner">
          <div className="adm-mode-tabs" role="tablist" aria-label="Chức năng tuyển sinh">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'apply'}
              data-active={activeTab === 'apply' ? 'true' : undefined}
              className="adm-mode-tab"
              onClick={() => {
                setSubmittedId(null);
                switchTab('apply');
              }}
            >
              <GraduationCap size={16} />
              Nộp hồ sơ online
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'lookup'}
              data-active={activeTab === 'lookup' ? 'true' : undefined}
              className="adm-mode-tab"
              onClick={() => switchTab('lookup')}
            >
              <FileSearch size={16} />
              Tra cứu &amp; Bổ sung hồ sơ
            </button>
          </div>

          <div className="adm-mode-meta">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck size={15} className="text-[#14634d]" />
              Hợp đồng đào tạo chính quy, thời gian học linh hoạt
            </span>
            <span className="hidden md:inline">·</span>
            <span className="hidden md:inline">
              Phòng tuyển sinh: <strong className="text-[#0f241d]">{CENTER_ADMISSION_INFO.admissionPhones}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="adm-main">
        <div className="adm-container">
          {activeTab === 'apply' ? (
            submittedRecord ? (
              /* Confirmation Screen */
              <div className="mx-auto max-w-2xl">
                <section className="adm-panel text-center">
                  <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl border border-emerald-200 bg-emerald-50 text-[#14634d] shadow-sm">
                    <CheckCircle2 size={34} />
                  </div>
                  <Badge tone="success">Đã tiếp nhận hồ sơ trực tuyến</Badge>
                  <h2 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-[#0f241d]">
                    Đã gửi hồ sơ đăng ký thành công
                  </h2>
                  <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
                    Trung tâm đã ghi nhận hồ sơ của{' '}
                    <strong className="text-foreground">{submittedRecord.fullName}</strong> đăng ký{' '}
                    <strong className="text-foreground">
                      {programById(submittedRecord.licenseClass).label}
                    </strong>
                    {submittedRecord.intakeCode
                      ? ` (khoá ${submittedRecord.intakeCode})`
                      : ' (khoá kế tiếp)'}
                    .
                  </p>

                  <div className="my-6 rounded-xl border border-[#bfd9cc] bg-[#f2faf6] p-5">
                    <span className="block text-xs font-semibold uppercase tracking-wider text-[#4d695d]">
                      Mã hồ sơ tra cứu của bạn
                    </span>
                    <div className="mt-2 flex items-center justify-center gap-3">
                      <strong className="font-mono text-3xl font-extrabold tracking-wider text-[#0d4f3c]">
                        {submittedRecord.id}
                      </strong>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          const ok = await copyTextToClipboard(submittedRecord.id);
                          if (ok) toast.success(`Đã sao chép mã ${submittedRecord.id}`);
                        }}
                      >
                        <Copy size={14} />
                        Sao chép
                      </Button>
                    </div>
                    <p className="mt-2 text-xs text-[#486559]">
                      Lưu lại mã hồ sơ này kèm <strong>4 số cuối căn cước</strong> (
                      <code className="font-mono font-bold">
                        {digitsOnly(submittedRecord.cccd).slice(-4)}
                      </code>
                      ) để tra cứu tiến độ duyệt hồ sơ.
                    </p>
                  </div>

                  <div className="rounded-xl border bg-[#fafcfb] p-4 text-left text-sm">
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <div>
                        <span className="text-xs text-muted-foreground">Nơi ghi danh</span>
                        <p className="font-semibold text-foreground">
                          {campusById(submittedRecord.campus).name}
                        </p>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground">Điện thoại liên hệ</span>
                        <p className="font-mono font-semibold text-foreground">
                          {submittedRecord.phone}
                        </p>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground">Địa chỉ cơ sở</span>
                        <p className="text-xs text-foreground">
                          {campusById(submittedRecord.campus).address}
                        </p>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground">Hotline văn phòng</span>
                        <p className="font-mono text-xs font-bold text-[#14634d]">
                          {campusById(submittedRecord.campus).phone}
                        </p>
                      </div>
                    </div>
                  </div>

                  <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                    Văn phòng tuyển sinh sẽ gọi số <strong>{submittedRecord.phone}</strong> để xác
                    nhận lịch nộp bản giấy và hoàn tất thủ tục nhập học.
                  </p>

                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <Button
                      type="button"
                      size="lg"
                      onClick={() => {
                        setLookupCode(submittedRecord.id);
                        setLookupLast4(digitsOnly(submittedRecord.cccd).slice(-4));
                        setFoundId(submittedRecord.id);
                        setSubmittedId(null);
                        switchTab('lookup');
                      }}
                    >
                      <FileSearch size={16} />
                      Tra cứu tiến độ hồ sơ
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      onClick={() => {
                        setSubmittedId(null);
                        setForm(INITIAL_FORM);
                        setImages({});
                        setQrRawInput('');
                        setQrNotice(null);
                      }}
                    >
                      Nộp hồ sơ khác
                    </Button>
                  </div>
                </section>
              </div>
            ) : (
              /* Two-column Application Workspace */
              <div className="adm-grid" id="form-tuyen-sinh">
                <section className="adm-panel">
                  <div className="mb-5 border-b border-[#e3ece7] pb-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge tone="info"> Biểu mẫu tuyển sinh trực tuyến</Badge>
                      <span className="text-xs text-muted-foreground">
                        Mục có dấu <span className="font-bold text-[#bf322c]">*</span> là bắt buộc
                      </span>
                    </div>
                    <h2 className="mt-2.5 font-display text-2xl font-extrabold tracking-tight text-[#0f241d]">
                      Đăng ký học lái xe ô tô
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Điền thông tin và đính kèm ảnh giấy tờ. Sau khi trung tâm kiểm tra &amp; duyệt,
                      dữ liệu chuyển thẳng vào phần mềm quản lý đào tạo.
                    </p>
                  </div>



                  <form onSubmit={handleSubmitApplication} noValidate>
                    {/* STEP 1 */}
                    <div className="adm-section adm-section-first">
                      <div className="adm-step-head">
                        <span className="adm-step-badge">01</span>
                        <h2>Nơi ghi danh và hạng xe đào tạo</h2>
                      </div>

                      <div
                        className="adm-choice-grid-2"
                        role="radiogroup"
                        aria-label="Chọn cơ sở ghi danh"
                      >
                        {ADMISSION_CAMPUSES.map((campus) => {
                          const checked = form.campus === campus.id;
                          return (
                            <label
                              key={campus.id}
                              className="adm-radio-card"
                              data-checked={checked ? 'true' : undefined}
                            >
                              <input
                                type="radio"
                                name="campus"
                                value={campus.id}
                                checked={checked}
                                onChange={() =>
                                  handleCampusOrClassChange(campus.id, form.licenseClass)
                                }
                              />
                              <span className="min-w-0">
                                <span className="adm-radio-title">{campus.name}</span>
                                <span className="adm-radio-sub">{campus.address}</span>
                                <span className="adm-radio-sub font-mono font-semibold text-[#14634d]">
                                  ĐT: {campus.phone}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>

                      <div
                        className="adm-choice-grid-3 mt-3"
                        role="radiogroup"
                        aria-label="Chọn hạng giấy phép lái xe"
                      >
                        {ADMISSION_PROGRAMS.map((program) => {
                          const checked = form.licenseClass === program.id;
                          return (
                            <label
                              key={program.id}
                              className="adm-radio-card"
                              data-checked={checked ? 'true' : undefined}
                            >
                              <input
                                type="radio"
                                name="licenseClass"
                                value={program.id}
                                checked={checked}
                                onChange={() =>
                                  handleCampusOrClassChange(form.campus, program.id)
                                }
                              />
                              <span className="min-w-0">
                                <span className="adm-radio-title">{program.label}</span>
                                <span className="adm-radio-sub">{program.vehicle}</span>
                                <span className="adm-radio-meta">{program.duration}</span>
                              </span>
                            </label>
                          );
                        })}
                      </div>

                      <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
                        Lưu ý: Hạng D (và C, D1, D2) theo Luật Trật tự, an toàn giao thông đường bộ
                        2024 là hạng nâng hạng — cần có giấy phép lái xe ô tô hạng thấp hơn và đủ số
                        năm lái xe an toàn.
                      </p>

                      <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        <Field label="Khoá học đăng ký" required>
                          <Select
                            value={form.intakeCode}
                            onChange={(e) =>
                              setForm((prev) => ({ ...prev, intakeCode: e.target.value }))
                            }
                          >
                            {intakeOptions.map((opt) => (
                              <option key={opt.value || 'next'} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </Select>
                        </Field>

                        <Field label="Đã có giấy phép lái xe" hint={gplxHint}>
                          <Select
                            value={form.existingLicense}
                            onChange={(e) =>
                              setForm((prev) => ({ ...prev, existingLicense: e.target.value }))
                            }
                          >
                            {allowedGplx.map((lic) => (
                              <option key={lic || 'none'} value={lic}>
                                {lic ? `Hạng ${lic}` : 'Chưa có'}
                              </option>
                            ))}
                          </Select>
                        </Field>

                        {(upgradeSelected || form.existingLicense !== '') && (
                          <Field
                            label="Ngày cấp giấy phép lái xe đang có"
                            required={upgradeSelected}
                            hint={
                              upgradeSelected
                                ? 'Bắt buộc để kiểm tra đủ 02 hoặc 03 năm lái xe an toàn theo Thông tư 17/2026/TT-BXD'
                                : 'Nhập nếu có để đối chiếu miễn/bổ sung hồ sơ'
                            }
                            className="sm:col-span-2"
                          >
                            <Input
                              type="date"
                              value={form.existingLicenseDate}
                              max={today}
                              onChange={(e) =>
                                setForm((prev) => ({
                                  ...prev,
                                  existingLicenseDate: e.target.value,
                                }))
                              }
                            />
                          </Field>
                        )}
                      </div>
                    </div>

                    {/* STEP 2 */}
                    <div className="adm-section">
                      <div className="adm-step-head">
                        <span className="adm-step-badge">02</span>
                        <h2>Thông tin cá nhân người học</h2>
                      </div>

                      <div className="mb-4 space-y-3 rounded-xl border border-[#d5e5dc] bg-[#f7fbf9] p-3 sm:p-4">
                        <div className="flex items-center gap-2 font-semibold text-foreground">
                          <QrCode size={20} aria-hidden="true" />
                          Điền nhanh từ mã QR căn cước
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Chọn ảnh có mã QR rõ nét hoặc dán dữ liệu từ máy quét. Mã QR được đọc trên thiết bị này, không phải xác thực danh tính.
                        </p>
                        <input
                          ref={qrFileRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(event) => {
                            const file = event.currentTarget.files?.[0];
                            event.currentTarget.value = '';
                            void handleQrImagePick(file);
                          }}
                        />
                        <Button type="button" variant="outline" disabled={busySlot !== null}
                          onClick={() => qrFileRef.current?.click()}>
                          <Camera size={16} />
                          {busySlot === 'qr' ? 'Đang đọc ảnh…' : 'Chọn ảnh mã QR căn cước'}
                        </Button>
                        <Field label="Dữ liệu mã QR (nếu có)">
                          <div className="flex flex-wrap gap-2">
                            <Input
                              className="min-w-0 flex-1"
                              value={qrRawInput}
                              autoComplete="off"
                              placeholder="Dán chuỗi dữ liệu QR"
                              onChange={(event) => {
                                setQrRawInput(event.target.value);
                                setQrNotice(null);
                              }}
                            />
                            <Button type="button" variant="outline"
                              disabled={!qrRawInput.trim() || busySlot !== null}
                              onClick={() => applyParsedQr(qrRawInput.trim(), 'chuỗi mã QR')}>
                              Điền thông tin
                            </Button>
                          </div>
                        </Field>
                        {qrNotice && (
                          <p role="status" className={cn('rounded-md p-2 text-xs',
                            qrNotice.tone === 'ok' ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900')}>
                            {qrNotice.text}
                          </p>
                        )}
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Họ và tên (như trên căn cước)" required>
                          <Input
                            autoComplete="name"
                            placeholder="Nguyễn Văn A"
                            value={form.fullName}
                            onChange={(e) =>
                              setForm((prev) => ({ ...prev, fullName: e.target.value }))
                            }
                          />
                        </Field>

                        <Field
                          label="Ngày sinh"
                          required
                          hint={
                            form.birthDate
                              ? (() => {
                                  const age = ageAtOffsetDays(form.birthDate, 0);
                                  return age !== null ? `Hiện tại: ${age} tuổi` : undefined;
                                })()
                              : 'Đủ 18 tuổi tính đến ngày sát hạch'
                          }
                        >
                          <Input
                            type="date"
                            value={form.birthDate}
                            max={today}
                            onChange={(e) =>
                              setForm((prev) => ({ ...prev, birthDate: e.target.value }))
                            }
                          />
                        </Field>

                        <Field label="Giới tính">
                          <Select
                            value={form.gender}
                            onChange={(e) =>
                              setForm((prev) => ({
                                ...prev,
                                gender: e.target.value === 'Nữ' ? 'Nữ' : 'Nam',
                              }))
                            }
                          >
                            <option value="Nam">Nam</option>
                            <option value="Nữ">Nữ</option>
                          </Select>
                        </Field>

                        <Field label="Số căn cước (12 chữ số)" required>
                          <Input
                            inputMode="numeric"
                            maxLength={15}
                            placeholder="079200001234"
                            value={form.cccd}
                            onChange={(e) =>
                              setForm((prev) => ({ ...prev, cccd: e.target.value }))
                            }
                          />
                        </Field>

                        <Field label="Ngày cấp căn cước">
                          <Input
                            type="date"
                            value={form.cccdIssueDate}
                            max={today}
                            onChange={(e) =>
                              setForm((prev) => ({ ...prev, cccdIssueDate: e.target.value }))
                            }
                          />
                        </Field>

                        <Field label="Số điện thoại liên hệ" required>
                          <Input
                            type="tel"
                            inputMode="tel"
                            autoComplete="tel"
                            placeholder="0900 000 000"
                            value={form.phone}
                            onChange={(e) =>
                              setForm((prev) => ({ ...prev, phone: e.target.value }))
                            }
                          />
                        </Field>

                        <Field label="Email (nhận thông báo)">
                          <Input
                            type="email"
                            autoComplete="email"
                            placeholder="hocvien@example.com"
                            value={form.email}
                            onChange={(e) =>
                              setForm((prev) => ({ ...prev, email: e.target.value }))
                            }
                          />
                        </Field>

                        <Field label="Ngày khám sức khoẻ (nếu đã khám)">
                          <Input
                            type="date"
                            value={form.healthCheckDate}
                            max={today}
                            onChange={(e) =>
                              setForm((prev) => ({ ...prev, healthCheckDate: e.target.value }))
                            }
                          />
                        </Field>

                        {healthCheckExpiryWarning && (
                          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 sm:col-span-2">
                            {healthCheckExpiryWarning}
                          </p>
                        )}

                        <Field
                          label="Nơi cư trú hiện tại"
                          required
                          className="sm:col-span-2"
                        >
                          <Input
                            autoComplete="street-address"
                            placeholder="Số nhà, đường, ấp/khu phố, xã/phường, tỉnh/thành phố"
                            value={form.address}
                            onChange={(e) =>
                              setForm((prev) => ({ ...prev, address: e.target.value }))
                            }
                          />
                        </Field>

                        <Field label="Người giới thiệu / thầy hướng dẫn">
                          <Input
                            placeholder="Tên giáo viên hoặc người giới thiệu (nếu có)"
                            value={form.referrer}
                            onChange={(e) =>
                              setForm((prev) => ({ ...prev, referrer: e.target.value }))
                            }
                          />
                        </Field>

                        <Field label="Ghi chú cho trung tâm">
                          <Input
                            placeholder="Khung giờ nghe máy, nguyện vọng ca học..."
                            value={form.note}
                            onChange={(e) =>
                              setForm((prev) => ({ ...prev, note: e.target.value }))
                            }
                          />
                        </Field>
                      </div>
                    </div>

                    {/* STEP 3 */}
                    <div className="adm-section">
                      <div className="adm-step-head">
                        <span className="adm-step-badge">03</span>
                        <h2>Ảnh chụp giấy tờ hồ sơ</h2>
                      </div>
                      <p className="mb-3.5 text-xs leading-relaxed text-muted-foreground">
                        Chụp rõ nét, đủ 4 góc, không bị loá đèn. Hệ thống tự động nén tối ưu dung
                        lượng ảnh ngay trên trình duyệt trước khi gửi.
                      </p>

                      <div className="adm-doc-grid">
                        {ADMISSION_DOC_SLOTS.map((doc) => (
                          <DocumentUploadSlot
                            key={doc.slot}
                            slot={doc.slot}
                            label={doc.label}
                            required={doc.required}
                            hint={doc.hint}
                            previewUrl={images[doc.slot]}
                            busy={busySlot === doc.slot}
                            onSelectFile={(slot, file) => void handlePickDocImage(slot, file)}
                            onClear={(slot) =>
                              setImages((prev) => {
                                const next = { ...prev };
                                delete next[slot];
                                return next;
                              })
                            }
                            onPreview={(title, url) => setLightbox({ title, url })}
                          />
                        ))}
                      </div>
                    </div>

                    {/* STEP 4 */}
                    <div className="adm-section">
                      <div className="adm-step-head">
                        <span className="adm-step-badge">04</span>
                        <h2>Cam kết và gửi hồ sơ</h2>
                      </div>

                      <div className="rounded-xl border border-[#d3e2da] bg-[#f7faf8] p-4">
                        <Checkbox
                          checked={form.committed}
                          onChange={(e) =>
                            setForm((prev) => ({ ...prev, committed: e.target.checked }))
                          }
                          label="Tôi cam đoan các thông tin kê khai trên là đúng sự thật, không đang trong thời gian bị tước quyền sử dụng giấy phép lái xe và đồng ý để trung tâm sử dụng dữ liệu cá nhân này phục vụ lập hồ sơ đào tạo, sát hạch cấp giấy phép lái xe."
                        />
                      </div>

                      {formError && (
                        <div
                          ref={errorBannerRef}
                          role="alert"
                          className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm font-medium text-destructive"
                        >
                          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                          <span>{formError}</span>
                        </div>
                      )}

                      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-muted-foreground">
                          Đã đính kèm{' '}
                          <strong className="text-foreground">
                            {Object.values(images).filter(Boolean).length}/4
                          </strong>{' '}
                          ảnh giấy tờ
                        </p>
                        <Button type="submit" size="lg" className="w-full sm:w-auto sm:min-w-[240px]">
                          <FileCheck2 size={17} />
                          Gửi hồ sơ đăng ký
                        </Button>
                      </div>
                    </div>
                  </form>
                </section>

                {/* Right Sidebar */}
                <aside className="adm-side-stack" aria-label="Thông tin tuyển sinh">
                  <div className="adm-side-card">
                    <div className="mb-3 flex items-center gap-2">
                      <Building2 size={18} className="text-[#14634d]" />
                      <h2 className="font-display text-base font-bold">Thông báo tuyển sinh</h2>
                    </div>

                    {ADMISSION_CAMPUSES.map((campus) => {
                      const courses = ADMISSION_INTAKES.filter((x) => x.campus === campus.id);
                      const primaryTel = digitsOnly(campus.phone.split('·')[0]);
                      return (
                        <div key={campus.id} className="adm-campus-block">
                          <strong className="block text-[13px] font-bold text-[#0f382b]">
                            {campus.name}
                          </strong>
                          <p className="mt-1 flex items-start gap-1.5 text-xs text-muted-foreground">
                            <MapPin size={13} className="mt-0.5 shrink-0 text-[#14634d]" />
                            <span>{campus.address}</span>
                          </p>
                          <p className="mt-1 flex items-center gap-1.5 text-xs">
                            <Phone size={12} className="shrink-0 text-[#14634d]" />
                            <a
                              href={`tel:${primaryTel}`}
                              className="font-mono font-semibold text-[#14634d] hover:underline"
                            >
                              {campus.phone}
                            </a>
                          </p>
                          {courses.map((course) => (
                            <div key={course.code} className="adm-campus-course">
                              <span>
                                {programById(course.licenseClass).shortLabel} ·{' '}
                                <strong className="font-mono text-[#0f241d]">{course.code}</strong>
                              </span>
                              <span className="font-mono text-xs text-muted-foreground">
                                {formatVnDate(course.openingDate)}
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    })}

                    <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                      {CENTER_ADMISSION_INFO.note}
                    </p>
                  </div>

                  <div className="adm-side-card">
                    <h2 className="mb-3 font-display text-base font-bold">
                      Sân tập &amp; phương tiện đào tạo
                    </h2>
                    <div className="adm-gallery">
                      <figure>
                        <img
                          src={mediaBase + 'bg/vanphong.webp'}
                          alt="Phòng tuyển sinh tiếp nhận hồ sơ"
                          loading="lazy"
                        />
                        <figcaption>Phòng tuyển sinh</figcaption>
                      </figure>
                      <figure>
                        <img
                          src={mediaBase + 'bg/santap.webp'}
                          alt="Sân tập sa hình tiêu chuẩn"
                          loading="lazy"
                        />
                        <figcaption>Sân tập sa hình</figcaption>
                      </figure>
                      <figure>
                        <img
                          src={mediaBase + 'xe-b.jpg'}
                          alt="Xe tập lái hạng B"
                          loading="lazy"
                        />
                        <figcaption>Xe tập lái hạng B</figcaption>
                      </figure>
                      <figure>
                        <img
                          src={mediaBase + 'xe-c1.jpg'}
                          alt="Xe tải tập lái hạng C1"
                          loading="lazy"
                        />
                        <figcaption>Xe tập lái hạng C1</figcaption>
                      </figure>
                    </div>
                  </div>

                  <div className="adm-side-card">
                    <div className="mb-3 flex items-center gap-2">
                      <ClipboardCheck size={18} className="text-[#14634d]" />
                      <h2 className="font-display text-base font-bold">Hồ sơ cần chuẩn bị</h2>
                    </div>
                    <ul className="space-y-2 text-[13px] text-[#263d34]">
                      {[
                        'Căn cước gắn chip còn thời hạn sử dụng',
                        'Ảnh chân dung nền trắng, nhìn thẳng, không đeo kính màu',
                        'Giấy khám sức khoẻ của người lái xe (hiệu lực 12 tháng)',
                        'Đủ 18 tuổi trở lên tính đến ngày dự sát hạch',
                      ].map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <Check size={15} className="mt-0.5 shrink-0 text-[#14634d]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="adm-side-card">
                    <div className="mb-3 flex items-center gap-2">
                      <CalendarDays size={18} className="text-[#14634d]" />
                      <h2 className="font-display text-base font-bold">Quy trình sau khi gửi</h2>
                    </div>
                    <ol className="adm-timeline">
                      {[
                        'Trung tâm kiểm tra thông tin và ảnh giấy tờ trực tuyến',
                        'Gọi điện xác nhận và hẹn lịch nộp hồ sơ bản giấy',
                        'Duyệt hồ sơ, đồng bộ thẳng vào phần mềm quản lý đào tạo',
                        'Xếp khoá học, đăng ký báo cáo 1 lên hệ thống Sở / Cục',
                        'Thông báo lịch khai giảng, học lý thuyết, cabin và DAT',
                      ].map((step, idx) => (
                        <li key={step}>
                          <span className="adm-timeline-num">0{idx + 1}</span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </aside>
              </div>
            )
          ) : (
            /* LOOKUP & SUPPLEMENT TAB (#tracuu) */
            <div className="mx-auto max-w-3xl space-y-5">
              <section className="adm-panel">
                <h2 className="font-display text-xl font-extrabold tracking-tight text-[#0f241d]">
                  Tra cứu hồ sơ đăng ký trực tuyến
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Nhập mã hồ sơ nhận được khi gửi đăng ký và 4 chữ số cuối của thẻ căn cước.
                </p>

                <form
                  onSubmit={handleLookupSubmit}
                  className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
                >
                  <Field label="Mã hồ sơ" required>
                    <Input
                      placeholder="OL-0006"
                      value={lookupCode}
                      onChange={(e) => setLookupCode(e.target.value)}
                    />
                  </Field>
                  <Field label="4 số cuối căn cước" required>
                    <Input
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="7895"
                      value={lookupLast4}
                      onChange={(e) => setLookupLast4(digitsOnly(e.target.value).slice(0, 4))}
                    />
                  </Field>
                  <Button type="submit" size="lg" className="h-[38px]">
                    <FileSearch size={16} />
                    Tra cứu
                  </Button>
                </form>

                {sampleSupplementRecord && (
                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d6e4dc] bg-[#f6faf7] px-3 py-2 text-xs text-[#456155]">
                    <span>
                      Hồ sơ mẫu để thử luồng bổ sung giấy tờ: mã{' '}
                      <strong className="font-mono text-[#0f241d]">
                        {sampleSupplementRecord.id}
                      </strong>
                      , 4 số cuối{' '}
                      <strong className="font-mono text-[#0f241d]">
                        {digitsOnly(sampleSupplementRecord.cccd).slice(-4)}
                      </strong>
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs font-bold text-[#14634d]"
                      onClick={() => {
                        const c4 = digitsOnly(sampleSupplementRecord.cccd).slice(-4);
                        setLookupCode(sampleSupplementRecord.id);
                        setLookupLast4(c4);
                        setLookupError(null);
                        setFoundId(sampleSupplementRecord.id);
                      }}
                    >
                      Điền &amp; xem thử ngay
                    </Button>
                  </div>
                )}

                {lookupError && (
                  <p
                    role="alert"
                    className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-destructive"
                  >
                    {lookupError}
                  </p>
                )}
              </section>

              {foundRecord && (
                <section className="adm-panel space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e3ece7] pb-4">
                    <div>
                      <p className="font-mono text-xs font-semibold text-muted-foreground">
                        Hồ sơ {foundRecord.id} · gửi lúc {formatVnDateTime(foundRecord.submittedAt)}
                      </p>
                      <h3 className="mt-1 font-display text-xl font-extrabold text-[#0f241d]">
                        {foundRecord.fullName}
                      </h3>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {programById(foundRecord.licenseClass).label}
                        {foundRecord.intakeCode
                          ? ` · Khoá ${foundRecord.intakeCode}`
                          : ' · Khoá kế tiếp'}{' '}
                        · {campusById(foundRecord.campus).name}
                      </p>
                    </div>
                    <Badge tone={statusBadgeTone(foundRecord.status)}>
                      {foundRecord.status === 'Đã bổ sung'
                        ? 'Đã bổ sung – chờ kiểm tra'
                        : foundRecord.status}
                    </Badge>
                  </div>

                  {foundRecord.status !== 'Từ chối' && (
                    <div>
                      <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Tiến độ xử lý hồ sơ
                      </h4>
                      {(() => {
                        const steps: Array<[string, boolean]> = [
                          ['Đã gửi hồ sơ đăng ký trực tuyến', true],
                          ['Trung tâm kiểm tra thông tin và giấy tờ', foundRecord.status !== 'Mới nộp'],
                          [
                            'Duyệt hồ sơ & xếp khoá đào tạo',
                            foundRecord.status === 'Đã duyệt' ||
                              foundRecord.status === 'Đã tiếp nhận',
                          ],
                          ['Khai giảng khoá học chính thức', Boolean(foundRecord.studentCode)],
                        ];
                        const activeIdx = steps.findIndex(([, done]) => !done);
                        return (
                          <ol className="adm-timeline sm:grid-cols-2">
                            {steps.map(([label, done], idx) => (
                              <li
                                key={label}
                                data-state={done ? 'done' : idx === activeIdx ? 'now' : undefined}
                              >
                                <span className="adm-timeline-num">
                                  {done ? <Check size={13} /> : `0${idx + 1}`}
                                </span>
                                <span>{label}</span>
                              </li>
                            ))}
                          </ol>
                        );
                      })()}
                    </div>
                  )}

                  {foundRecord.status === 'Cần bổ sung' && (
                    <div className="space-y-4 rounded-xl border border-amber-300 bg-amber-50/50 p-4">
                      <div className="flex items-start gap-2.5 text-sm text-amber-950">
                        <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-700" />
                        <div>
                          <strong className="font-bold">Trung tâm đề nghị bổ sung:</strong>{' '}
                          {foundRecord.supplementRequest}
                        </div>
                      </div>

                      <form
                        onSubmit={(e) => handleSendSupplement(e, foundRecord)}
                        className="space-y-4"
                      >
                        <div className="adm-doc-grid">
                          {ADMISSION_DOC_SLOTS.map((doc) => (
                            <DocumentUploadSlot
                              key={doc.slot}
                              slot={doc.slot}
                              label={doc.label}
                              required={false}
                              hint={doc.hint}
                              previewUrl={
                                supplementImages[doc.slot] ??
                                loadApplicationImage(foundRecord.id, doc.slot) ??
                                undefined
                              }
                              alreadyOnServer={foundRecord.docSlots.includes(doc.slot)}
                              busy={busySlot === doc.slot}
                              onSelectFile={(slot, file) =>
                                void handlePickDocImage(slot, file, 'supplement')
                              }
                              onClear={(slot) =>
                                setSupplementImages((prev) => {
                                  const next = { ...prev };
                                  delete next[slot];
                                  return next;
                                })
                              }
                              onPreview={(title, url) => setLightbox({ title, url })}
                            />
                          ))}
                        </div>

                        <Field label="Ghi chú gửi bộ phận tuyển sinh">
                          <textarea
                            rows={2}
                            value={supplementNote}
                            onChange={(e) => setSupplementNote(e.target.value)}
                            placeholder="Ví dụ: Em đã chụp lại mặt sau căn cước rõ nét và bổ sung giấy khám sức khoẻ..."
                            className="ui-input w-full px-3 py-2 text-sm"
                          />
                        </Field>

                        <div className="flex justify-end">
                          <Button type="submit">
                            <FileCheck2 size={16} />
                            Gửi bổ sung hồ sơ
                          </Button>
                        </div>
                      </form>
                    </div>
                  )}

                  {foundRecord.status === 'Đã bổ sung' && (
                    <div className="rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-sm text-sky-950">
                      Trung tâm đã nhận được thông tin bổ sung của bạn và đang kiểm tra lại.
                    </div>
                  )}

                  {foundRecord.status === 'Đã duyệt' && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-950">
                      <strong>Hồ sơ đã được duyệt.</strong> Văn phòng tuyển sinh{' '}
                      {campusById(foundRecord.campus).name} sẽ liên hệ hẹn nộp bản giấy, hoàn tất
                      thủ tục nhập học và thông báo lịch khai giảng.
                    </div>
                  )}

                  {foundRecord.status === 'Đã tiếp nhận' && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-950">
                      Đã tiếp nhận chính thức vào{' '}
                      <strong>{foundRecord.courseName || foundRecord.intakeCode}</strong>. Mã học
                      viên: <strong className="font-mono">{foundRecord.studentCode}</strong>.
                    </div>
                  )}

                  {foundRecord.status === 'Từ chối' && (
                    <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-950">
                      <strong>Hồ sơ chưa đủ điều kiện tiếp nhận:</strong>{' '}
                      {foundRecord.rejectionReason}. Vui lòng gọi{' '}
                      <a
                        href={`tel:${digitsOnly(campusById(foundRecord.campus).phone.split('·')[0])}`}
                        className="font-mono font-bold underline"
                      >
                        {campusById(foundRecord.campus).phone}
                      </a>{' '}
                      để được hướng dẫn chi tiết.
                    </div>
                  )}

                  <div className="border-t border-[#e3ece7] pt-4">
                    <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Lịch sử xử lý
                    </h4>
                    <div>
                      {[...foundRecord.history].reverse().map((entry, idx) => (
                        <div key={`${entry.at}-${idx}`} className="adm-history-item">
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className="text-[#0f241d]">{entry.actor}</strong>
                            <span className="font-mono text-xs text-muted-foreground">
                              {formatVnDateTime(entry.at)}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[#2d453c]">{entry.action}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Image Lightbox Modal */}
      <Dialog.Root open={Boolean(lightbox)} onOpenChange={(open) => !open && setLightbox(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="ui-overlay fixed inset-0 z-[100]" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-[110] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 rounded-2xl border bg-white p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between gap-2">
              <Dialog.Title className="font-display text-base font-bold">
                {lightbox?.title}
              </Dialog.Title>
              <Dialog.Close asChild>
                <Button variant="ghost" size="icon" aria-label="Đóng xem trước">
                  <X size={18} />
                </Button>
              </Dialog.Close>
            </div>
            <Dialog.Description className="sr-only">
              Xem kích thước đầy đủ của ảnh giấy tờ đã đính kèm.
            </Dialog.Description>
            {lightbox && (
              <div className="flex max-h-[75dvh] justify-center overflow-auto rounded-xl bg-slate-100 p-2">
                <img
                  src={lightbox.url}
                  alt={lightbox.title}
                  className="max-h-[70dvh] w-auto rounded-lg object-contain"
                />
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </PublicSiteShell>
  );
}
