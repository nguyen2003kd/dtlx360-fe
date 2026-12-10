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
  ExternalLink,
  Eye,
  FileCheck2,
  FileSearch,
  FileText,
  GraduationCap,
  Loader2,
  MapPin,
  Phone,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  lookupOnlineAdmission,
  usePublicAdmissionCatalog,
  useSubmitOnlineAdmission,
  useSupplementOnlineAdmission,
  type ApiPublicAdmissionLookup,
  type ApiPublicAdmissionReceipt,
} from '@/api/admissions';
import { Field, Input, Select } from '@/components/shared/Field';
import { Button } from '@/components/ui/button';
import { Badge, Checkbox } from '@/components/ui/premium-controls';
import { appRoutes } from '@/configs/app-routes';
import { copyTextToClipboard } from '@/lib/clipboard';
import { cn } from '@/lib/utils';
import { getErrorMessage } from '@/utils/error';
import {
  LEARNER_PROFILE_KEY,
  readLearnerProfile,
  writeLocal,
  type Profile,
} from '../practice/learner-storage';
import { PublicSiteShell, type PracticeNavMode } from '../practice/PublicSiteShell';
import {
  API_TO_DOC_SLOT,
  CENTER_ADMISSION_INFO,
  DOC_SLOT_TO_API,
  addMonthsIso,
  ageAtOffsetDays,
  allowedExistingLicenses,
  apiStatusToVietnamese,
  campusById,
  defaultIntakeForSelection,
  detectQrFromDataUrl,
  digitsOnly,
  existingLicenseHint,
  formatFileSizeShort,
  formatVnDate,
  formatVnDateTime,
  intakesForSelection,
  isCourseCompatibleWithProgram,
  isPdfFileOrUrl,
  isUpgradeClass,
  mapApiCampuses,
  mapApiCoursesToIntakes,
  mapApiPrograms,
  parseCccdQrPayload,
  programById,
  programsForCampus,
  readImageAsDataUrl,
  readRecentSubmissionRef,
  saveRecentSubmissionRef,
  statusBadgeTone,
  todayIsoDate,
  validateAdmissionApplication,
  visibleDocSlots,
  type AdmissionClass,
  type AdmissionFormInput,
  type AdmissionProgram,
  type CampusId,
  type DocSlot,
  type RecentAdmissionRef,
} from './admissions-domain';
import '../practice/practice.css';
import './admissions.css';

export type AdmissionsViewMode = 'apply' | 'lookup';

const mediaBase = import.meta.env.BASE_URL + 'practice/v16j/img/';

interface SelectedDocFile {
  file: File;
  previewUrl: string;
  isPdf: boolean;
  sizeLabel: string;
}

const INITIAL_FORM: AdmissionFormInput = {
  campus: 'TA',
  licenseClass: 'B',
  courseId: undefined,
  intakeCode: '',
  existingLicense: '',
  existingLicenseNo: '',
  existingLicenseDate: '',
  existingLicenseExpiryDate: '',
  declaredSafeKm: '',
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

const FEATURED_PRIORITY_ORDER = ['B', 'B.01', 'C1', 'D', 'C', 'A1', 'A'];

function organizeProgramsForGrid(programs: readonly AdmissionProgram[]): {
  featured: AdmissionProgram[];
  extra: AdmissionProgram[];
} {
  if (programs.length <= 6) {
    return { featured: [...programs], extra: [] };
  }
  const nonPair = programs.filter((p) => !p.id.includes('-'));
  const sortedPrimary = [...nonPair].sort((a, b) => {
    const ia = FEATURED_PRIORITY_ORDER.indexOf(a.id.toUpperCase());
    const ib = FEATURED_PRIORITY_ORDER.indexOf(b.id.toUpperCase());
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.id.localeCompare(b.id);
  });
  const featured = sortedPrimary.slice(0, 6);
  const featuredIds = new Set(featured.map((f) => f.id.toUpperCase()));
  const extra = programs.filter((p) => !featuredIds.has(p.id.toUpperCase()));
  return { featured, extra };
}

function DocumentUploadSlot({
  slot,
  label,
  required,
  hint,
  localFile,
  serverPreviewUrl,
  serverFileName,
  alreadyOnServer,
  maxUploadMB,
  busy,
  onSelectFile,
  onClear,
  onPreview,
}: {
  slot: DocSlot;
  label: string;
  required: boolean;
  hint: string;
  localFile?: SelectedDocFile;
  serverPreviewUrl?: string;
  serverFileName?: string;
  alreadyOnServer?: boolean;
  maxUploadMB: number;
  busy?: boolean;
  onSelectFile: (slot: DocSlot, file: File) => void;
  onClear: (slot: DocSlot) => void;
  onPreview: (title: string, url: string, isPdf: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const effectiveUrl = localFile?.previewUrl || serverPreviewUrl;
  const effectiveIsPdf = localFile
    ? localFile.isPdf
    : isPdfFileOrUrl(serverFileName || serverPreviewUrl);
  const effectiveName = localFile?.file.name || serverFileName || label;
  const ready = Boolean(localFile || alreadyOnServer);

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
          <Badge tone="success">{localFile ? localFile.sizeLabel : 'Đã có'}</Badge>
        )}
      </div>

      <div className="adm-doc-preview">
        {effectiveUrl && !effectiveIsPdf ? (
          <img src={effectiveUrl} alt={`Xem trước ${label}`} />
        ) : effectiveUrl && effectiveIsPdf ? (
          <>
            <FileText size={26} className="text-[#14634d]" />
            <span className="max-w-full truncate px-2 font-semibold text-[#102a21]">
              {effectiveName}
            </span>
            <span className="text-[11px] text-[#14634d]">Tệp PDF đã đính kèm</span>
          </>
        ) : alreadyOnServer ? (
          <>
            <CheckCircle2 size={24} className="text-[#14634d]" />
            <span className="max-w-full truncate px-2 font-medium text-[#14634d]">
              {serverFileName || 'Đã có tệp trong hồ sơ'}
            </span>
            <span className="text-[11px]">Chọn tệp khác nếu muốn thay mới</span>
          </>
        ) : (
          <>
            {slot === 'don' || slot === 'suckhoe' ? (
              <Upload size={23} className="text-[#5c786c]" />
            ) : (
              <Camera size={24} className="text-[#5c786c]" />
            )}
            <span>Kéo thả hoặc bấm chọn ảnh / PDF (≤ {maxUploadMB} MB)</span>
          </>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf,.pdf"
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
          {ready ? 'Chụp / chọn lại' : 'Chụp / chọn tệp'}
        </Button>
        {effectiveUrl && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`Xem ${label}`}
            title={effectiveIsPdf ? 'Mở tệp PDF' : 'Phóng to ảnh'}
            onClick={() => onPreview(label, effectiveUrl, effectiveIsPdf)}
          >
            {effectiveIsPdf ? <ExternalLink size={13} /> : <Eye size={13} />}
          </Button>
        )}
        {localFile && (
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

  const catalogQuery = usePublicAdmissionCatalog();
  const submitMutation = useSubmitOnlineAdmission();
  const supplementMutation = useSupplementOnlineAdmission();

  const catalog = catalogQuery.data?.data;
  const maxUploadMB = catalog?.max_upload_mb ?? 100;

  const campuses = useMemo(() => mapApiCampuses(catalog?.campuses), [catalog?.campuses]);
  const programs = useMemo(() => mapApiPrograms(catalog?.classes), [catalog?.classes]);
  const intakes = useMemo(
    () => (catalog ? mapApiCoursesToIntakes(catalog.courses) : mapApiCoursesToIntakes()),
    [catalog],
  );

  const centerInfo = useMemo(() => {
    const raw = (catalog?.center ?? {}) as Record<string, unknown>;
    const hasConfiguredCenter =
      typeof raw.name === 'string' && String(raw.name).trim() !== '';
    const str = (key: string, fallback: string) =>
      typeof raw[key] === 'string' && String(raw[key]).trim() ? String(raw[key]).trim() : fallback;
    const laws = Array.isArray(raw.legal_bases)
      ? (raw.legal_bases.filter((x) => typeof x === 'string') as string[])
      : [...CENTER_ADMISSION_INFO.legalBases];
    return {
      parentOrg: str('parent_org', CENTER_ADMISSION_INFO.parentOrg),
      centerName: str('center_name', CENTER_ADMISSION_INFO.centerName),
      admissionHeadline:
        typeof raw.admission_headline === 'string' ? raw.admission_headline.trim() : '',
      slogan: hasConfiguredCenter
        ? typeof raw.slogan === 'string'
          ? raw.slogan.trim()
          : ''
        : str('slogan', CENTER_ADMISSION_INFO.slogan),
      admissionPhones: hasConfiguredCenter
        ? str('admission_phones', str('phone', ''))
        : str('admission_phones', CENTER_ADMISSION_INFO.admissionPhones),
      hotlinePrimary: hasConfiguredCenter
        ? str('hotline_primary', str('phone', ''))
        : str('hotline_primary', CENTER_ADMISSION_INFO.hotlinePrimary),
      note: str('note', CENTER_ADMISSION_INFO.note),
      legalBases: laws.length > 0 ? laws : [...CENTER_ADMISSION_INFO.legalBases],
    };
  }, [catalog?.center]);

  const activeTab: AdmissionsViewMode = useMemo(() => {
    const hash = location.hash.toLowerCase();
    if (hash === '#tracuu') return 'lookup';
    if (hash === '#dangky') return 'apply';
    if (location.pathname === appRoutes.admissionsLookup) return 'lookup';
    return initialTab;
  }, [initialTab, location.hash, location.pathname]);

  const [profile, setProfile] = useState<Profile>(readLearnerProfile);
  const [recentRef, setRecentRef] = useState<RecentAdmissionRef | null>(readRecentSubmissionRef);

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
  const [docFiles, setDocFiles] = useState<Partial<Record<DocSlot, SelectedDocFile>>>({});
  const [busySlot, setBusySlot] = useState<DocSlot | 'qr' | null>(null);
  const [qrRawInput, setQrRawInput] = useState('');
  const [qrNotice, setQrNotice] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedReceipt, setSubmittedReceipt] = useState<ApiPublicAdmissionReceipt | null>(null);

  // Lookup & supplement state
  const [lookupCode, setLookupCode] = useState('');
  const [lookupLast4, setLookupLast4] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [foundLookup, setFoundLookup] = useState<ApiPublicAdmissionLookup | null>(null);
  const [supplementFiles, setSupplementFiles] = useState<
    Partial<Record<DocSlot, SelectedDocFile>>
  >({});
  const [supplementNote, setSupplementNote] = useState('');
  const [showOptionalSupplementBox, setShowOptionalSupplementBox] = useState(false);

  // Lightbox preview
  const [lightbox, setLightbox] = useState<{ title: string; url: string } | null>(null);

  // Revoke object URLs on unmount
  const docFilesRef = useRef(docFiles);
  docFilesRef.current = docFiles;
  const suppFilesRef = useRef(supplementFiles);
  suppFilesRef.current = supplementFiles;
  useEffect(() => {
    return () => {
      Object.values(docFilesRef.current).forEach((item) => {
        if (item?.previewUrl.startsWith('blob:')) URL.revokeObjectURL(item.previewUrl);
      });
      Object.values(suppFilesRef.current).forEach((item) => {
        if (item?.previewUrl.startsWith('blob:')) URL.revokeObjectURL(item.previewUrl);
      });
    };
  }, []);

  const campusPrograms = useMemo(
    () => programsForCampus(form.campus, programs, campuses),
    [form.campus, programs, campuses],
  );
  const { featured: featuredPrograms, extra: extraPrograms } = useMemo(
    () => organizeProgramsForGrid(campusPrograms),
    [campusPrograms],
  );

  // Ensure selected campus & class remain valid once dynamic catalog arrives
  useEffect(() => {
    if (!catalog) return;
    setForm((prev) => {
      const nextCampus = campuses.some((c) => c.id.toUpperCase() === prev.campus.toUpperCase())
        ? prev.campus
        : (campuses[0]?.id ?? 'TA');
      const allowedAtCampus = programsForCampus(nextCampus, programs, campuses);
      const pool = allowedAtCampus.length > 0 ? allowedAtCampus : programs;
      const nextClass = pool.some((p) => p.id.toUpperCase() === prev.licenseClass.toUpperCase())
        ? prev.licenseClass
        : (pool.find((p) => p.id === 'B')?.id ?? pool[0]?.id ?? 'B');
      const prog = programById(nextClass, pool);
      const opts = intakesForSelection(nextCampus, nextClass, todayIsoDate(), intakes, prog);
      const matchedOpt =
        opts.find((o) => o.value === prev.intakeCode) ??
        opts.find((o) => o.isOpen && o.value !== '') ??
        opts[opts.length - 1];
      return {
        ...prev,
        campus: nextCampus,
        licenseClass: nextClass,
        intakeCode: matchedOpt?.value ?? '',
        courseId: matchedOpt?.courseId,
      };
    });
  }, [catalog, campuses, programs, intakes]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeTab, submittedReceipt]);

  const switchTab = (next: AdmissionsViewMode) => {
    setFormError(null);
    setLookupError(null);
    navigate(next === 'lookup' ? appRoutes.admissionsLookup : appRoutes.admissions);
  };

  const today = todayIsoDate();
  const selectedProgram = useMemo(
    () => programById(form.licenseClass, programs),
    [form.licenseClass, programs],
  );
  const selectedExtraProgram = useMemo(
    () =>
      extraPrograms.find((p) => p.id.toUpperCase() === form.licenseClass.toUpperCase()) ?? null,
    [extraPrograms, form.licenseClass],
  );
  const intakeOptions = useMemo(
    () => intakesForSelection(form.campus, form.licenseClass, today, intakes, selectedProgram),
    [form.campus, form.licenseClass, today, intakes, selectedProgram],
  );
  const allowedGplx = useMemo(
    () => allowedExistingLicenses(form.licenseClass, selectedProgram),
    [form.licenseClass, selectedProgram],
  );
  const gplxHint = useMemo(
    () => existingLicenseHint(form.licenseClass, selectedProgram),
    [form.licenseClass, selectedProgram],
  );
  const upgradeSelected = isUpgradeClass(form.licenseClass, selectedProgram);
  const activeDocSlots = useMemo(() => visibleDocSlots(upgradeSelected), [upgradeSelected]);

  const handleCampusOrClassChange = (nextCampus: CampusId, requestedClass: AdmissionClass) => {
    const allowedAtNextCampus = programsForCampus(nextCampus, programs, campuses);
    const pool = allowedAtNextCampus.length > 0 ? allowedAtNextCampus : programs;
    const nextClass = pool.some((p) => p.id.toUpperCase() === requestedClass.toUpperCase())
      ? requestedClass
      : (pool.find((p) => p.id === 'B')?.id ?? pool[0]?.id ?? requestedClass);
    const nextProg = programById(nextClass, pool);
    const nextAllowed = allowedExistingLicenses(nextClass, nextProg);
    const nextExisting = nextAllowed.includes(form.existingLicense)
      ? form.existingLicense
      : (nextAllowed[0] ?? '');
    const nextOpts = intakesForSelection(nextCampus, nextClass, today, intakes, nextProg);
    const defCode = defaultIntakeForSelection(nextCampus, nextClass, today, intakes, nextProg);
    const defOpt = nextOpts.find((o) => o.value === defCode);
    setForm((prev) => ({
      ...prev,
      campus: nextCampus,
      licenseClass: nextClass,
      intakeCode: defCode,
      courseId: defOpt?.courseId,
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
    setForm((prev) => ({
      ...prev,
      fullName: parsed.fullName || prev.fullName,
      cccd: parsed.cccd,
      birthDate: parsed.birthDate || prev.birthDate,
      gender: parsed.gender,
      address: parsed.address || prev.address,
      cccdIssueDate: parsed.issueDate || prev.cccdIssueDate,
    }));
    setQrNotice({
      tone: 'ok',
      text: `Đã tự động điền họ tên, số căn cước, ngày sinh và địa chỉ từ ${sourceLabel}. Vui lòng kiểm tra lại trước khi gửi.`,
    });
    toast.success('Đã điền thông tin từ mã QR căn cước');
    return true;
  };

  const buildSelectedDocFile = (file: File): SelectedDocFile | null => {
    const maxBytes = maxUploadMB * 1024 * 1024;
    if (file.size > maxBytes) {
      toast.error(`Tệp "${file.name}" vượt quá giới hạn ${maxUploadMB} MB.`);
      return null;
    }
    const isPdf = isPdfFileOrUrl(file.name, file.type);
    const isImg = file.type.startsWith('image/');
    if (!isPdf && !isImg) {
      toast.error('Chỉ hỗ trợ tệp hình ảnh (JPG, PNG, WEBP) hoặc PDF.');
      return null;
    }
    const previewUrl = URL.createObjectURL(file);
    return {
      file,
      previewUrl,
      isPdf,
      sizeLabel: formatFileSizeShort(file.size),
    };
  };

  const clearSlotFile = (slot: DocSlot, target: 'apply' | 'supplement') => {
    const setter = target === 'apply' ? setDocFiles : setSupplementFiles;
    setter((prev) => {
      const cur = prev[slot];
      if (cur?.previewUrl.startsWith('blob:')) URL.revokeObjectURL(cur.previewUrl);
      const next = { ...prev };
      delete next[slot];
      return next;
    });
  };

  const handleQrImagePick = async (file: File | undefined) => {
    if (!file) return;
    const wrapped = buildSelectedDocFile(file);
    if (!wrapped) return;
    setBusySlot('qr');
    setQrNotice(null);
    try {
      setDocFiles((prev) => {
        if (prev.cccdT?.previewUrl.startsWith('blob:')) URL.revokeObjectURL(prev.cccdT.previewUrl);
        return { ...prev, cccdT: wrapped };
      });
      if (!wrapped.isPdf) {
        const dataUrl = await readImageAsDataUrl(file);
        const rawQr = await detectQrFromDataUrl(dataUrl);
        if (rawQr) {
          setQrRawInput(rawQr);
          applyParsedQr(rawQr, 'ảnh chụp căn cước');
        } else {
          setQrNotice({
            tone: 'warn',
            text: 'Đã lưu ảnh vào mục Căn cước – mặt trước, nhưng trình duyệt chưa tách được mã QR trên ảnh. Bạn có thể dán chuỗi QR hoặc nhập tay thông tin.',
          });
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không xử lý được ảnh căn cước.');
    } finally {
      setBusySlot(null);
    }
  };

  const handlePickDocFile = async (
    slot: DocSlot,
    file: File,
    target: 'apply' | 'supplement' = 'apply',
  ) => {
    const wrapped = buildSelectedDocFile(file);
    if (!wrapped) return;
    setBusySlot(slot);
    try {
      if (target === 'apply') {
        setDocFiles((prev) => {
          if (prev[slot]?.previewUrl.startsWith('blob:')) {
            URL.revokeObjectURL(prev[slot]!.previewUrl);
          }
          return { ...prev, [slot]: wrapped };
        });
        if (slot === 'cccdT' && !wrapped.isPdf && !form.cccd.trim()) {
          const dataUrl = await readImageAsDataUrl(file);
          const rawQr = await detectQrFromDataUrl(dataUrl);
          if (rawQr) applyParsedQr(rawQr, 'ảnh căn cước mặt trước');
        }
      } else {
        setSupplementFiles((prev) => {
          if (prev[slot]?.previewUrl.startsWith('blob:')) {
            URL.revokeObjectURL(prev[slot]!.previewUrl);
          }
          return { ...prev, [slot]: wrapped };
        });
      }
      setFormError(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể đọc tệp đã chọn.');
    } finally {
      setBusySlot(null);
    }
  };

  const handlePreviewFile = (title: string, url: string, isPdf: boolean) => {
    if (isPdf) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    setLightbox({ title, url });
  };

  const executeLookup = async (codeRaw: string, last4Raw: string) => {
    const cleanCode = codeRaw.trim();
    const cleanLast4 = digitsOnly(last4Raw).slice(0, 4);
    if (!cleanCode || cleanLast4.length !== 4) {
      setLookupError('Vui lòng nhập mã hồ sơ (ví dụ: OL-0001) và đúng 4 số cuối căn cước.');
      return;
    }
    setLookupLoading(true);
    setLookupError(null);
    try {
      const res = await lookupOnlineAdmission(cleanCode, cleanLast4);
      setFoundLookup(res.data);
      setSupplementFiles({});
      setSupplementNote('');
      setShowOptionalSupplementBox(false);
    } catch (err) {
      setFoundLookup(null);
      setLookupError(getErrorMessage(err));
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSubmitApplication = async (event: FormEvent) => {
    event.preventDefault();
    const uploadedSet = new Set(
      (Object.keys(docFiles) as DocSlot[]).filter((key) => Boolean(docFiles[key])),
    );
    const validationMessage = validateAdmissionApplication(
      form,
      uploadedSet,
      [],
      new Date(),
      selectedProgram,
    );
    if (validationMessage) {
      setFormError(validationMessage);
      setTimeout(() => {
        errorBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 40);
      return;
    }

    const fd = new FormData();
    fd.append('full_name', form.fullName.trim().replace(/\s+/g, ' '));
    fd.append('date_of_birth', form.birthDate);
    fd.append('gender', form.gender);
    fd.append('cccd_number', digitsOnly(form.cccd));
    if (form.cccdIssueDate) fd.append('cccd_issued_at', form.cccdIssueDate);
    fd.append('phone', digitsOnly(form.phone));
    if (form.email.trim()) fd.append('email', form.email.trim());
    fd.append('address', form.address.trim());
    if (form.healthCheckDate) fd.append('health_check_date', form.healthCheckDate);
    fd.append('campus_code', form.campus);
    fd.append('training_class_code', form.licenseClass);
    if (form.courseId) fd.append('course_id', form.courseId);
    if (form.intakeCode) fd.append('intake_code', form.intakeCode);
    if (form.existingLicense) fd.append('existing_license_class', form.existingLicense);
    if (form.existingLicenseNo?.trim()) {
      fd.append('existing_license_no', form.existingLicenseNo.trim());
    }
    if (form.existingLicenseDate) {
      fd.append('existing_license_issued_at', form.existingLicenseDate);
    }
    if (form.existingLicenseExpiryDate) {
      fd.append('existing_license_expires_at', form.existingLicenseExpiryDate);
    }
    if (form.declaredSafeKm && digitsOnly(form.declaredSafeKm)) {
      fd.append('declared_safe_km', digitsOnly(form.declaredSafeKm));
    }
    if (form.referrer.trim()) fd.append('referrer', form.referrer.trim());
    if (form.note.trim()) fd.append('applicant_note', form.note.trim());

    for (const [slot, item] of Object.entries(docFiles) as Array<
      [DocSlot, SelectedDocFile | undefined]
    >) {
      if (!item) continue;
      const apiField = DOC_SLOT_TO_API[slot] ?? slot;
      fd.append(apiField, item.file, item.file.name);
    }

    try {
      const res = await submitMutation.mutateAsync(fd);
      const receipt = res.data;
      const ref: RecentAdmissionRef = {
        code: receipt.code,
        cccdLast4: receipt.cccd_last4 || digitsOnly(form.cccd).slice(-4),
        fullName: receipt.full_name,
        programLabel: receipt.training_class_name || selectedProgram.label,
        submittedAt: receipt.created_at,
      };
      saveRecentSubmissionRef(ref);
      setRecentRef(ref);
      setFormError(null);
      setSubmittedReceipt(receipt);
      toast.success(`Đã gửi hồ sơ thành công · Mã ${receipt.code}`);
    } catch (err) {
      const msg = getErrorMessage(err);
      setFormError(msg);
      toast.error(msg);
      setTimeout(() => {
        errorBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 40);
    }
  };

  const handleLookupSubmit = (event: FormEvent) => {
    event.preventDefault();
    void executeLookup(lookupCode, lookupLast4);
  };

  const handleSendSupplement = async (event: FormEvent, record: ApiPublicAdmissionLookup) => {
    event.preventDefault();
    const addedSlots = (Object.keys(supplementFiles) as DocSlot[]).filter((k) =>
      Boolean(supplementFiles[k]),
    );
    if (!addedSlots.length && !supplementNote.trim()) {
      toast.error('Vui lòng chụp/chọn ít nhất 1 tệp bổ sung hoặc nhập ghi chú gửi trung tâm.');
      return;
    }

    const last4 = digitsOnly(lookupLast4).slice(0, 4) || digitsOnly(record.masked_cccd).slice(-4);
    const fd = new FormData();
    fd.append('cccd_last4', last4);
    if (supplementNote.trim()) fd.append('applicant_note', supplementNote.trim());
    for (const slot of addedSlots) {
      const item = supplementFiles[slot];
      if (!item) continue;
      const apiField = DOC_SLOT_TO_API[slot] ?? slot;
      fd.append(apiField, item.file, item.file.name);
    }

    try {
      const res = await supplementMutation.mutateAsync({
        code: record.code,
        formData: fd,
      });
      setFoundLookup(res.data);
      setSupplementFiles({});
      setSupplementNote('');
      setShowOptionalSupplementBox(false);
      toast.success('Đã gửi bổ sung hồ sơ tới trung tâm');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const healthCheckExpiryWarning = useMemo(() => {
    if (!form.healthCheckDate) return null;
    const expiry = addMonthsIso(form.healthCheckDate, 12);
    if (!expiry) return null;
    if (expiry < today) {
      return `Giấy khám sức khoẻ khám ngày ${formatVnDate(form.healthCheckDate)} đã quá hạn 12 tháng (${formatVnDate(expiry)}). Bạn vẫn có thể nộp hồ sơ và khám bổ sung sau.`;
    }
    return null;
  }, [form.healthCheckDate, today]);

  const heroIntakes = useMemo(() => intakes.slice(0, 5), [intakes]);

  return (
    <PublicSiteShell
      activeMode="admissions"
      profile={profile}
      onEnterProfile={handleEnterProfile}
      onLogoutProfile={handleLogoutProfile}
      onNavigateMode={handleNavigatePracticeMode}
      onResetAdmissions={() => setSubmittedReceipt(null)}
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
              {centerInfo.parentOrg} · THÔNG BÁO TUYỂN SINH
            </span>
            <h1>
              {activeTab === 'lookup' ? (
                <>
                  Tra cứu tiến độ &amp; <em>bổ sung hồ sơ.</em>
                </>
              ) : centerInfo.admissionHeadline ? (
                centerInfo.admissionHeadline
              ) : (
                <>
                  Học lái xe ô tô <em>hạng B, C1</em>
                  <br />
                  nâng hạng D · mô tô A1
                </>
              )}
            </h1>
            {centerInfo.slogan && (
              <p className="adm-slogan">
                <Sparkles size={15} />“{centerInfo.slogan}”
              </p>
            )}
            <p className="adm-hero-lead">
              {activeTab === 'lookup'
                ? 'Kiểm tra trạng thái xét duyệt hồ sơ trực tuyến, xem lại ảnh giấy tờ đã nộp và gửi bổ sung ngay trên điện thoại hoặc máy tính.'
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
                    setSubmittedReceipt(null);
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
              {heroIntakes.length > 0 ? (
                heroIntakes.map((item) => {
                  const campus = item.campus ? campusById(item.campus, campuses) : null;
                  const isOpen =
                    typeof item.isOpen === 'boolean'
                      ? item.isOpen
                      : !item.openingDate || item.openingDate >= today;
                  return (
                    <div key={`${item.code}-${item.campus}`} className="adm-intake-row">
                      <span className="adm-intake-tag">
                        Hạng {item.licenseClass === 'B' ? 'B số sàn' : item.licenseClass}
                      </span>
                      <span className="truncate text-white/95">
                        Khoá <strong>{item.code}</strong>
                        {campus ? ` · ${campus.shortName}` : item.name ? ` · ${item.name}` : ''}
                      </span>
                      <span className="adm-intake-date">
                        {item.openingDate
                          ? `${isOpen ? 'KG ' : 'Đã KG '}${formatVnDate(item.openingDate)}`
                          : 'Đang mở'}
                      </span>
                    </div>
                  );
                })
              ) : (
                campuses.map((cp) => (
                  <div key={cp.id} className="adm-intake-row">
                    <span className="adm-intake-tag">{cp.shortName}</span>
                    <span className="truncate text-white/95">{cp.name}</span>
                    <span className="adm-intake-date">Đang nhận HS</span>
                  </div>
                ))
              )}
            </div>
            <div className="adm-hero-chips">
              {centerInfo.legalBases.map((law) => (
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
                setSubmittedReceipt(null);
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
            {centerInfo.admissionPhones && (
              <>
                <span className="hidden md:inline">·</span>
                <span className="hidden md:inline">
                  Phòng tuyển sinh:{' '}
                  <strong className="text-[#0f241d]">{centerInfo.admissionPhones}</strong>
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="adm-main">
        <div className="adm-container">
          {activeTab === 'apply' ? (
            submittedReceipt ? (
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
                    <strong className="text-foreground">{submittedReceipt.full_name}</strong> đăng
                    ký{' '}
                    <strong className="text-foreground">
                      {submittedReceipt.training_class_name ||
                        programById(submittedReceipt.training_class_code, programs).label}
                    </strong>
                    {submittedReceipt.course_code || submittedReceipt.intake_code
                      ? ` (khoá ${submittedReceipt.course_code || submittedReceipt.intake_code})`
                      : ' (khoá kế tiếp)'}
                    .
                  </p>

                  <div className="my-6 rounded-xl border border-[#bfd9cc] bg-[#f2faf6] p-5">
                    <span className="block text-xs font-semibold uppercase tracking-wider text-[#4d695d]">
                      Mã hồ sơ tra cứu của bạn
                    </span>
                    <div className="mt-2 flex items-center justify-center gap-3">
                      <strong className="font-mono text-3xl font-extrabold tracking-wider text-[#0d4f3c]">
                        {submittedReceipt.code}
                      </strong>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          const ok = await copyTextToClipboard(submittedReceipt.code);
                          if (ok) toast.success(`Đã sao chép mã ${submittedReceipt.code}`);
                        }}
                      >
                        <Copy size={14} />
                        Sao chép
                      </Button>
                    </div>
                    <p className="mt-2 text-xs text-[#486559]">
                      Lưu lại mã hồ sơ này kèm <strong>4 số cuối căn cước</strong> (
                      <code className="font-mono font-bold">
                        {submittedReceipt.cccd_last4 || digitsOnly(form.cccd).slice(-4)}
                      </code>
                      ) để tra cứu tiến độ duyệt hồ sơ.
                    </p>
                  </div>

                  {(() => {
                    const receiptCampus = submittedReceipt.campus
                      ? {
                          id: submittedReceipt.campus.code,
                          shortName: submittedReceipt.campus.short_name,
                          name: submittedReceipt.campus.name,
                          address: submittedReceipt.campus.address,
                          phone: submittedReceipt.campus.phone,
                        }
                      : campusById(submittedReceipt.campus_code || form.campus, campuses);
                    return (
                      <div className="rounded-xl border bg-[#fafcfb] p-4 text-left text-sm">
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          <div>
                            <span className="text-xs text-muted-foreground">Nơi ghi danh</span>
                            <p className="font-semibold text-foreground">{receiptCampus.name}</p>
                          </div>
                          <div>
                            <span className="text-xs text-muted-foreground">
                              Điện thoại liên hệ
                            </span>
                            <p className="font-mono font-semibold text-foreground">
                              {submittedReceipt.phone || digitsOnly(form.phone)}
                            </p>
                          </div>
                          <div>
                            <span className="text-xs text-muted-foreground">Địa chỉ cơ sở</span>
                            <p className="text-xs text-foreground">{receiptCampus.address}</p>
                          </div>
                          <div>
                            <span className="text-xs text-muted-foreground">Hotline văn phòng</span>
                            <p className="font-mono text-xs font-bold text-[#14634d]">
                              {receiptCampus.phone}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                    Văn phòng tuyển sinh sẽ gọi số{' '}
                    <strong>{submittedReceipt.phone || digitsOnly(form.phone)}</strong> để xác nhận
                    lịch nộp bản giấy và hoàn tất thủ tục nhập học.
                  </p>

                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <Button
                      type="button"
                      size="lg"
                      onClick={() => {
                        const c4 =
                          submittedReceipt.cccd_last4 || digitsOnly(form.cccd).slice(-4);
                        setLookupCode(submittedReceipt.code);
                        setLookupLast4(c4);
                        setSubmittedReceipt(null);
                        switchTab('lookup');
                        void executeLookup(submittedReceipt.code, c4);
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
                        setSubmittedReceipt(null);
                        setForm((prev) => ({
                          ...INITIAL_FORM,
                          campus: prev.campus,
                          licenseClass: prev.licenseClass,
                        }));
                        setDocFiles({});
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
                      <Badge tone="info">Biểu mẫu tuyển sinh trực tuyến</Badge>
                      <span className="text-xs text-muted-foreground">
                        Mục có dấu <span className="font-bold text-[#bf322c]">*</span> là bắt buộc
                      </span>
                    </div>
                    <h2 className="mt-2.5 font-display text-2xl font-extrabold tracking-tight text-[#0f241d]">
                      Đăng ký học lái xe ô tô
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Điền thông tin và đính kèm tệp giấy tờ. Sau khi trung tâm kiểm tra &amp;
                      duyệt, dữ liệu chuyển thẳng vào phần mềm quản lý đào tạo.
                    </p>
                  </div>

                  <form onSubmit={(e) => void handleSubmitApplication(e)} noValidate>
                    {/* STEP 1 */}
                    <div className="adm-section adm-section-first">
                      <div className="adm-step-head">
                        <span className="adm-step-badge">01</span>
                        <h2>Nơi ghi danh và hạng xe đào tạo</h2>
                      </div>

                      <div
                        className={cn(
                          campuses.length === 1 ? 'grid grid-cols-1 gap-3' : 'adm-choice-grid-2',
                        )}
                        role="radiogroup"
                        aria-label="Chọn cơ sở ghi danh"
                      >
                        {campuses.map((campus) => {
                          const checked = form.campus.toUpperCase() === campus.id.toUpperCase();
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

                      {campusPrograms.length === 0 ? (
                        <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                          Nơi ghi danh này hiện chưa cấu hình hạng mở đăng ký trực tuyến. Vui lòng
                          chọn cơ sở ghi danh khác hoặc liên hệ trực tiếp số điện thoại văn phòng.
                        </p>
                      ) : (
                        <div
                          className="adm-choice-grid-3 mt-3"
                          role="radiogroup"
                          aria-label="Chọn hạng giấy phép lái xe"
                        >
                          {featuredPrograms.map((program) => {
                            const checked =
                              form.licenseClass.toUpperCase() === program.id.toUpperCase();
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
                      )}

                      {extraPrograms.length > 0 && (
                        <div className="mt-3 rounded-xl border border-[#d6e4dc] bg-[#f8fbf9] p-3">
                          <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
                            <div>
                              <span className="text-xs font-semibold text-[#102a21]">
                                Hạng đào tạo / nâng hạng chi tiết khác (DM_HangDT)
                              </span>
                              <p className="text-[11.5px] text-muted-foreground">
                                Chọn nếu bạn đăng ký các cặp nâng hạng cụ thể (B-C1, B-BE, B-D2,
                                C1-D2, Cm-Dm...)
                              </p>
                            </div>
                            <Select
                              className="sm:w-64"
                              aria-label="Chọn hạng đào tạo hoặc nâng hạng khác"
                              value={selectedExtraProgram ? selectedExtraProgram.id : ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val) {
                                  handleCampusOrClassChange(form.campus, val);
                                } else if (featuredPrograms[0]) {
                                  handleCampusOrClassChange(form.campus, featuredPrograms[0].id);
                                }
                              }}
                            >
                              <option value="">— Đang chọn trên thẻ chính —</option>
                              {extraPrograms.map((ep) => (
                                <option key={ep.id} value={ep.id}>
                                  {ep.id} — {ep.label} (Đủ {ep.minAge ?? 18} tuổi)
                                </option>
                              ))}
                            </Select>
                          </div>
                          {selectedExtraProgram && (
                            <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs text-[#0f382b]">
                              Đang chọn: <strong>{selectedExtraProgram.label}</strong> ·{' '}
                              {selectedExtraProgram.curriculum || selectedExtraProgram.duration}
                            </p>
                          )}
                        </div>
                      )}

                      <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
                        Lưu ý: Các hạng nâng hạng (D, C, D1, D2, BE, CE...) theo Luật Trật tự, an
                        toàn giao thông đường bộ 2024 cần có giấy phép lái xe hạng thấp hơn, đủ độ
                        tuổi (<strong>{selectedProgram.minAge ?? 18} tuổi</strong> đối với hạng đang
                        chọn) và đủ số năm lái xe an toàn.
                      </p>

                      <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        <Field label="Khoá học đăng ký" required>
                          <Select
                            value={form.intakeCode}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              const opt = intakeOptions.find((o) => o.value === nextVal);
                              setForm((prev) => ({
                                ...prev,
                                intakeCode: nextVal,
                                courseId: opt?.courseId,
                              }));
                            }}
                          >
                            {intakeOptions.map((opt) => (
                              <option key={opt.value || 'next'} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </Select>
                        </Field>

                        <Field
                          label={upgradeSelected ? 'Hạng GPLX đã có' : 'Đã có giấy phép lái xe'}
                          required={upgradeSelected}
                          hint={gplxHint}
                        >
                          <Select
                            value={form.existingLicense}
                            onChange={(e) =>
                              setForm((prev) => ({ ...prev, existingLicense: e.target.value }))
                            }
                          >
                            {allowedGplx.map((lic) => (
                              <option key={lic || 'none'} value={lic}>
                                {lic
                                  ? lic.startsWith('Hạng')
                                    ? lic
                                    : `Hạng ${lic}`
                                  : 'Chưa có'}
                              </option>
                            ))}
                          </Select>
                        </Field>

                        {(upgradeSelected || form.existingLicense !== '') && (
                          <>
                            <Field
                              label="Số GPLX đã có"
                              required={upgradeSelected}
                              hint={
                                upgradeSelected
                                  ? 'Bắt buộc nhập số trên thẻ GPLX hiện có khi đăng ký nâng hạng'
                                  : 'Nhập số trên thẻ GPLX (nếu có)'
                              }
                            >
                              <Input
                                placeholder="VD: 790201234567"
                                value={form.existingLicenseNo ?? ''}
                                onChange={(e) =>
                                  setForm((prev) => ({
                                    ...prev,
                                    existingLicenseNo: e.target.value,
                                  }))
                                }
                              />
                            </Field>

                            <Field
                              label="Ngày cấp GPLX đã có"
                              required={upgradeSelected}
                              hint={
                                upgradeSelected
                                  ? 'Kiểm tra đủ 02 hoặc 03 năm lái xe an toàn theo Thông tư 17/2026/TT-BXD'
                                  : 'Nhập nếu có để đối chiếu hồ sơ'
                              }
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

                            <Field
                              label="Ngày hết hạn GPLX đã có"
                              required={upgradeSelected}
                              hint={
                                upgradeSelected
                                  ? 'Bắt buộc nhập ngày hết hạn ghi trên thẻ GPLX hiện có'
                                  : 'Để trống nếu GPLX không thời hạn'
                              }
                              className={
                                selectedProgram.safeKm && selectedProgram.safeKm > 0
                                  ? undefined
                                  : undefined
                              }
                            >
                              <Input
                                type="date"
                                value={form.existingLicenseExpiryDate ?? ''}
                                min={form.existingLicenseDate || undefined}
                                onChange={(e) =>
                                  setForm((prev) => ({
                                    ...prev,
                                    existingLicenseExpiryDate: e.target.value,
                                  }))
                                }
                              />
                            </Field>
                          </>
                        )}

                        {upgradeSelected &&
                          selectedProgram.safeKm !== undefined &&
                          selectedProgram.safeKm > 0 && (
                            <Field
                              label="Số km lái xe an toàn đã tích luỹ"
                              required
                              hint={`Tối thiểu ${selectedProgram.safeKm.toLocaleString('vi-VN')} km đối với hạng ${selectedProgram.id}`}
                            >
                              <Input
                                inputMode="numeric"
                                placeholder={String(selectedProgram.safeKm)}
                                value={form.declaredSafeKm ?? ''}
                                onChange={(e) =>
                                  setForm((prev) => ({
                                    ...prev,
                                    declaredSafeKm: digitsOnly(e.target.value),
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
                          Chọn ảnh có mã QR rõ nét hoặc dán dữ liệu từ máy quét. Mã QR được đọc trên
                          thiết bị này, không phải xác thực danh tính.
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
                        <Button
                          type="button"
                          variant="outline"
                          disabled={busySlot !== null}
                          onClick={() => qrFileRef.current?.click()}
                        >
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
                            <Button
                              type="button"
                              variant="outline"
                              disabled={!qrRawInput.trim() || busySlot !== null}
                              onClick={() => applyParsedQr(qrRawInput.trim(), 'chuỗi mã QR')}
                            >
                              Điền thông tin
                            </Button>
                          </div>
                        </Field>
                        {qrNotice && (
                          <p
                            role="status"
                            className={cn(
                              'rounded-md p-2 text-xs',
                              qrNotice.tone === 'ok'
                                ? 'bg-emerald-50 text-emerald-900'
                                : 'bg-amber-50 text-amber-900',
                            )}
                          >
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
                                  return age !== null
                                    ? `Hiện tại: ${age} tuổi (yêu cầu đủ ${selectedProgram.minAge ?? 18} tuổi)`
                                    : undefined;
                                })()
                              : `Đủ ${selectedProgram.minAge ?? 18} tuổi tính đến ngày sát hạch`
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

                        <Field label="Nơi cư trú hiện tại" required className="sm:col-span-2">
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
                        <h2>Ảnh chụp &amp; tệp giấy tờ hồ sơ</h2>
                      </div>
                      <p className="mb-3.5 text-xs leading-relaxed text-muted-foreground">
                        Chụp rõ nét, đủ 4 góc, không bị loá đèn. Hỗ trợ đính kèm tệp ảnh (JPG, PNG,
                        WEBP) hoặc PDF dung lượng tối đa <strong>{maxUploadMB} MB</strong>/tệp.
                      </p>

                      <div className="adm-doc-grid">
                        {activeDocSlots.map((doc) => (
                          <DocumentUploadSlot
                            key={doc.slot}
                            slot={doc.slot}
                            label={doc.label}
                            required={doc.required}
                            hint={doc.hint}
                            localFile={docFiles[doc.slot]}
                            maxUploadMB={maxUploadMB}
                            busy={busySlot === doc.slot || submitMutation.isPending}
                            onSelectFile={(slot, file) => void handlePickDocFile(slot, file)}
                            onClear={(slot) => clearSlotFile(slot, 'apply')}
                            onPreview={handlePreviewFile}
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
                            {
                              activeDocSlots.filter((d) => Boolean(docFiles[d.slot])).length
                            }
                            /{activeDocSlots.length}
                          </strong>{' '}
                          mục giấy tờ
                        </p>
                        <Button
                          type="submit"
                          size="lg"
                          disabled={submitMutation.isPending}
                          className="w-full sm:w-auto sm:min-w-[240px]"
                        >
                          {submitMutation.isPending ? (
                            <>
                              <Loader2 size={17} className="animate-spin" />
                              Đang gửi hồ sơ...
                            </>
                          ) : (
                            <>
                              <FileCheck2 size={17} />
                              Gửi hồ sơ đăng ký
                            </>
                          )}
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

                    {campuses.map((campus) => {
                      const campusProgramsForCard = programsForCampus(campus.id, programs, campuses);
                      const directCourses = intakes.filter(
                        (x) => x.campus && x.campus.toUpperCase() === campus.id.toUpperCase(),
                      );
                      const sharedCourses = intakes.filter(
                        (x) =>
                          !x.campus &&
                          campusProgramsForCard.some((p) =>
                            isCourseCompatibleWithProgram(x.licenseClass, p),
                          ),
                      );
                      const courses = [...directCourses, ...sharedCourses].slice(0, 4);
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
                          {(() => {
                            const offered = programsForCampus(campus.id, programs, campuses);
                            const primaryOffered = offered.filter((p) => !p.id.includes('-'));
                            const shown = (primaryOffered.length > 0 ? primaryOffered : offered).slice(
                              0,
                              6,
                            );
                            if (shown.length === 0) return null;
                            return (
                              <p className="mt-1.5 text-[11.5px] text-[#355246]">
                                <span className="text-muted-foreground">Hạng đào tạo: </span>
                                <strong className="font-semibold text-[#0f382b]">
                                  {shown.map((p) => p.shortLabel).join(', ')}
                                  {offered.length > shown.length
                                    ? ` (+${offered.length - shown.length})`
                                    : ''}
                                </strong>
                              </p>
                            );
                          })()}
                          {courses.map((course) => {
                            const matchedProg =
                              programs.find((p) =>
                                isCourseCompatibleWithProgram(course.licenseClass, p),
                              ) ?? programById(course.licenseClass, programs);
                            return (
                              <div key={`${campus.id}-${course.code}`} className="adm-campus-course">
                                <span>
                                  {matchedProg.shortLabel} ·{' '}
                                  <strong className="font-mono text-[#0f241d]">
                                    {course.code}
                                  </strong>
                                </span>
                                <span className="font-mono text-xs text-muted-foreground">
                                  {course.openingDate
                                    ? formatVnDate(course.openingDate)
                                    : 'Đang mở'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}

                    <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                      {centerInfo.note}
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
                        'Đơn đề nghị học, sát hạch để cấp giấy phép lái xe',
                        'Đủ độ tuổi theo quy định của hạng đăng ký tính đến ngày sát hạch',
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
                      placeholder="OL-0001"
                      value={lookupCode}
                      onChange={(e) => setLookupCode(e.target.value)}
                    />
                  </Field>
                  <Field label="4 số cuối căn cước" required>
                    <Input
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="9876"
                      value={lookupLast4}
                      onChange={(e) => setLookupLast4(digitsOnly(e.target.value).slice(0, 4))}
                    />
                  </Field>
                  <Button type="submit" size="lg" className="h-[38px]" disabled={lookupLoading}>
                    {lookupLoading ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <FileSearch size={16} />
                    )}
                    Tra cứu
                  </Button>
                </form>

                {recentRef && (
                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d6e4dc] bg-[#f6faf7] px-3 py-2 text-xs text-[#456155]">
                    <span>
                      Hồ sơ bạn vừa nộp trên phiên này: mã{' '}
                      <strong className="font-mono text-[#0f241d]">{recentRef.code}</strong> (
                      {recentRef.fullName}), 4 số cuối{' '}
                      <strong className="font-mono text-[#0f241d]">{recentRef.cccdLast4}</strong>
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs font-bold text-[#14634d]"
                      onClick={() => {
                        setLookupCode(recentRef.code);
                        setLookupLast4(recentRef.cccdLast4);
                        void executeLookup(recentRef.code, recentRef.cccdLast4);
                      }}
                    >
                      Điền &amp; tra cứu ngay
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

              {foundLookup &&
                (() => {
                  const vnStatus = apiStatusToVietnamese(
                    foundLookup.status,
                    foundLookup.status_label,
                  );
                  const lookupCampus = foundLookup.campus
                    ? {
                        id: foundLookup.campus.code,
                        shortName: foundLookup.campus.short_name,
                        name: foundLookup.campus.name,
                        address: foundLookup.campus.address,
                        phone: foundLookup.campus.phone,
                      }
                    : campusById(foundLookup.campus_code || 'TA', campuses);
                  const courseLabel =
                    foundLookup.course_code || foundLookup.intake_code
                      ? ` · Khoá ${foundLookup.course_code || foundLookup.intake_code}`
                      : ' · Khoá kế tiếp';
                  const lookupDocSlots = foundLookup.documents
                    .map((d) => {
                      const slot =
                        (d.ui_slot ? API_TO_DOC_SLOT[d.ui_slot] : undefined) ??
                        API_TO_DOC_SLOT[d.doc_type];
                      return slot ? { slot, serverDoc: d } : null;
                    })
                    .filter(Boolean) as Array<{
                    slot: DocSlot;
                    serverDoc: ApiPublicAdmissionLookup['documents'][number];
                  }>;

                  const showSupplementForm =
                    foundLookup.can_supplement &&
                    (foundLookup.status === 'NEED_SUPPLEMENT' || showOptionalSupplementBox);

                  return (
                    <section className="adm-panel space-y-5">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e3ece7] pb-4">
                        <div>
                          <p className="font-mono text-xs font-semibold text-muted-foreground">
                            Hồ sơ {foundLookup.code} · gửi lúc{' '}
                            {formatVnDateTime(foundLookup.created_at)}
                          </p>
                          <h3 className="mt-1 font-display text-xl font-extrabold text-[#0f241d]">
                            {foundLookup.full_name}
                          </h3>
                          <p className="mt-0.5 text-sm text-muted-foreground">
                            {foundLookup.training_class_name ||
                              programById(foundLookup.training_class_code, programs).label}
                            {courseLabel} · {lookupCampus.name}
                          </p>
                          {(foundLookup.existing_license_class ||
                            foundLookup.existing_license_no) && (
                            <p className="mt-1 text-xs font-medium text-[#26473a]">
                              GPLX đã có:{' '}
                              {foundLookup.existing_license_class
                                ? `Hạng ${foundLookup.existing_license_class}`
                                : ''}
                              {foundLookup.existing_license_no
                                ? ` · Số ${foundLookup.existing_license_no}`
                                : ''}
                              {foundLookup.existing_license_issued_at
                                ? ` · Cấp ${formatVnDate(foundLookup.existing_license_issued_at)}`
                                : ''}
                              {foundLookup.existing_license_expires_at
                                ? ` · Hết hạn ${formatVnDate(foundLookup.existing_license_expires_at)}`
                                : ''}
                            </p>
                          )}
                        </div>
                        <Badge tone={statusBadgeTone(vnStatus)}>
                          {vnStatus === 'Đã bổ sung'
                            ? 'Đã bổ sung – chờ kiểm tra'
                            : vnStatus}
                        </Badge>
                      </div>

                      {foundLookup.status !== 'REJECTED' && (
                        <div>
                          <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            Tiến độ xử lý hồ sơ
                          </h4>
                          {(() => {
                            const steps: Array<[string, boolean]> = [
                              ['Đã gửi hồ sơ đăng ký trực tuyến', true],
                              [
                                'Trung tâm kiểm tra thông tin và giấy tờ',
                                foundLookup.status !== 'PENDING',
                              ],
                              [
                                'Duyệt hồ sơ & xếp khoá đào tạo',
                                foundLookup.status === 'APPROVED' ||
                                  foundLookup.status === 'ENROLLED',
                              ],
                              ['Khai giảng khoá học chính thức', Boolean(foundLookup.student_code)],
                            ];
                            const activeIdx = steps.findIndex(([, done]) => !done);
                            return (
                              <ol className="adm-timeline sm:grid-cols-2">
                                {steps.map(([label, done], idx) => (
                                  <li
                                    key={label}
                                    data-state={
                                      done ? 'done' : idx === activeIdx ? 'now' : undefined
                                    }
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

                      {foundLookup.status === 'NEED_SUPPLEMENT' && (
                        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50/70 p-3.5 text-sm text-amber-950">
                          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-700" />
                          <div>
                            <strong className="font-bold">Trung tâm đề nghị bổ sung:</strong>{' '}
                            {foundLookup.supplement_request ||
                              foundLookup.review_note ||
                              'Vui lòng kiểm tra và cập nhật lại tệp giấy tờ còn thiếu.'}
                          </div>
                        </div>
                      )}

                      {foundLookup.status === 'SUPPLEMENTED' && (
                        <div className="rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-sm text-sky-950">
                          Trung tâm đã nhận được thông tin bổ sung của bạn và đang kiểm tra lại.
                        </div>
                      )}

                      {foundLookup.status === 'REVIEWING' && (
                        <div className="rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-sm text-sky-950">
                          Bộ phận tuyển sinh đang kiểm tra thông tin và tệp giấy tờ hồ sơ của bạn.
                        </div>
                      )}

                      {foundLookup.status === 'APPROVED' && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-950">
                          <strong>Hồ sơ đã được duyệt.</strong> Văn phòng tuyển sinh{' '}
                          {lookupCampus.name} sẽ liên hệ hẹn nộp bản giấy, hoàn tất thủ tục nhập học
                          và thông báo lịch khai giảng.
                        </div>
                      )}

                      {foundLookup.status === 'ENROLLED' && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-950">
                          Đã tiếp nhận chính thức vào{' '}
                          <strong>
                            {foundLookup.course_name ||
                              foundLookup.course_code ||
                              foundLookup.intake_code}
                          </strong>
                          . Mã học viên:{' '}
                          <strong className="font-mono">{foundLookup.student_code}</strong>.
                        </div>
                      )}

                      {foundLookup.status === 'REJECTED' && (
                        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-950">
                          <strong>Hồ sơ chưa đủ điều kiện tiếp nhận:</strong>{' '}
                          {foundLookup.rejection_reason || foundLookup.review_note}. Vui lòng gọi{' '}
                          <a
                            href={`tel:${digitsOnly(lookupCampus.phone.split('·')[0])}`}
                            className="font-mono font-bold underline"
                          >
                            {lookupCampus.phone}
                          </a>{' '}
                          để được hướng dẫn chi tiết.
                        </div>
                      )}

                      {foundLookup.can_supplement &&
                        foundLookup.status !== 'NEED_SUPPLEMENT' &&
                        !showOptionalSupplementBox && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6e4dc] bg-[#f7faf8] px-3.5 py-2.5 text-xs text-[#314c42]">
                            <span>
                              Bạn muốn gửi thêm Giấy khám sức khoẻ, Đơn đề nghị hoặc cập nhật lại
                              ảnh giấy tờ?
                            </span>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setShowOptionalSupplementBox(true)}
                            >
                              <Upload size={13} />
                              Xem &amp; bổ sung giấy tờ
                            </Button>
                          </div>
                        )}

                      {showSupplementForm && (
                        <div
                          className={cn(
                            'space-y-4 rounded-xl border p-4',
                            foundLookup.status === 'NEED_SUPPLEMENT'
                              ? 'border-amber-300 bg-amber-50/40'
                              : 'border-[#cfe0d7] bg-[#f9fbfa]',
                          )}
                        >
                          <form
                            onSubmit={(e) => void handleSendSupplement(e, foundLookup)}
                            className="space-y-4"
                          >
                            <div className="adm-doc-grid">
                              {lookupDocSlots.map(({ slot, serverDoc }) => (
                                <DocumentUploadSlot
                                  key={slot}
                                  slot={slot}
                                  label={serverDoc.label}
                                  required={false}
                                  hint={serverDoc.hint || 'Chọn ảnh hoặc PDF mới để cập nhật'}
                                  localFile={supplementFiles[slot]}
                                  serverPreviewUrl={serverDoc.preview_url}
                                  serverFileName={serverDoc.file_name}
                                  alreadyOnServer={serverDoc.uploaded}
                                  maxUploadMB={maxUploadMB}
                                  busy={busySlot === slot || supplementMutation.isPending}
                                  onSelectFile={(s, file) =>
                                    void handlePickDocFile(s, file, 'supplement')
                                  }
                                  onClear={(s) => clearSlotFile(s, 'supplement')}
                                  onPreview={handlePreviewFile}
                                />
                              ))}
                            </div>

                            <Field label="Ghi chú gửi bộ phận tuyển sinh">
                              <textarea
                                rows={2}
                                value={supplementNote}
                                onChange={(e) => setSupplementNote(e.target.value)}
                                placeholder="Ví dụ: Em đã chụp lại mặt sau căn cước rõ nét và bổ sung đơn đề nghị, giấy khám sức khoẻ..."
                                className="ui-input w-full px-3 py-2 text-sm"
                              />
                            </Field>

                            <div className="flex justify-end gap-2">
                              {foundLookup.status !== 'NEED_SUPPLEMENT' && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  onClick={() => setShowOptionalSupplementBox(false)}
                                >
                                  Thu gọn
                                </Button>
                              )}
                              <Button type="submit" disabled={supplementMutation.isPending}>
                                {supplementMutation.isPending ? (
                                  <>
                                    <Loader2 size={16} className="animate-spin" />
                                    Đang gửi bổ sung...
                                  </>
                                ) : (
                                  <>
                                    <FileCheck2 size={16} />
                                    Gửi bổ sung hồ sơ
                                  </>
                                )}
                              </Button>
                            </div>
                          </form>
                        </div>
                      )}

                      <div className="border-t border-[#e3ece7] pt-4">
                        <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                          Lịch sử xử lý
                        </h4>
                        <div>
                          {[...foundLookup.history].reverse().map((entry, idx) => (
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
                  );
                })()}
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
