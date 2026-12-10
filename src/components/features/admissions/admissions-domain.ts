export type CampusId = 'TA' | 'BL';
export type AdmissionClass = 'B' | 'C1' | 'D';
export type DocSlot = 'anh' | 'cccdT' | 'cccdS' | 'suckhoe';

export type OnlineApplicationStatus =
  | 'Mới nộp'
  | 'Đang xem xét'
  | 'Cần bổ sung'
  | 'Đã bổ sung'
  | 'Đã duyệt'
  | 'Đã tiếp nhận'
  | 'Từ chối';

export interface AdmissionCampus {
  id: CampusId;
  shortName: string;
  name: string;
  address: string;
  phone: string;
}

export interface AdmissionIntake {
  campus: CampusId;
  licenseClass: AdmissionClass;
  code: string;
  openingDate: string;
}

export interface AdmissionProgram {
  id: AdmissionClass;
  label: string;
  shortLabel: string;
  vehicle: string;
  duration: string;
  curriculum: string;
}

export interface ApplicationHistoryEntry {
  at: string;
  actor: string;
  action: string;
}

export interface OnlineApplication {
  id: string;
  submittedAt: string;
  fullName: string;
  birthDate: string;
  gender: 'Nam' | 'Nữ';
  cccd: string;
  cccdIssueDate: string;
  phone: string;
  email: string;
  address: string;
  campus: CampusId;
  licenseClass: AdmissionClass;
  intakeCode: string;
  existingLicense: string;
  existingLicenseDate: string;
  healthCheckDate: string;
  referrer: string;
  note: string;
  status: OnlineApplicationStatus;
  supplementRequest: string;
  rejectionReason: string;
  studentCode: string;
  courseName: string;
  docSlots: DocSlot[];
  history: ApplicationHistoryEntry[];
}

export interface AdmissionFormInput {
  campus: CampusId;
  licenseClass: AdmissionClass;
  intakeCode: string;
  existingLicense: string;
  existingLicenseDate: string;
  fullName: string;
  birthDate: string;
  gender: 'Nam' | 'Nữ';
  cccd: string;
  cccdIssueDate: string;
  phone: string;
  email: string;
  healthCheckDate: string;
  address: string;
  referrer: string;
  note: string;
  committed: boolean;
}

export interface ParsedCccdQr {
  cccd: string;
  oldCmnd: string;
  fullName: string;
  birthDate: string;
  gender: 'Nam' | 'Nữ';
  address: string;
  issueDate: string;
}

export const ADMISSIONS_STORAGE_KEY = 'dtlx360:online-admissions:v1';
export const ADMISSIONS_IMAGES_PREFIX = 'dtlx360:online-admissions-img:';

export const CENTER_ADMISSION_INFO = {
  parentOrg: 'Trường Cao đẳng Long An',
  centerName: 'Trung tâm Đào tạo và Sát hạch lái xe – Trường Cao đẳng Long An',
  slogan: 'Tận tâm – Tin tưởng – Thực tài',
  admissionPhones: '02723 641 313 · 02723 871 242',
  hotlinePrimary: '0393 121 280',
  email: 'cdla@lac.edu.vn',
  note: 'Văn phòng tuyển sinh nhận hồ sơ hằng ngày. Có hợp đồng đào tạo chính quy, thời gian học linh hoạt. Mô tô hạng A1: liên hệ phòng tuyển sinh.',
  legalBases: [
    'Luật Trật tự, an toàn giao thông đường bộ 36/2024/QH15',
    'Nghị định 94/2026/NĐ-CP',
    'Thông tư 17/2026/TT-BXD',
    'Thông tư 108/2026/TT-BCA',
  ],
} as const;

export const ADMISSION_CAMPUSES: readonly AdmissionCampus[] = [
  {
    id: 'TA',
    shortName: 'Phường Long An',
    name: 'Trường Cao đẳng Long An – Trung tâm đào tạo lái xe',
    address: 'Số 740, đường Đỗ Trình Thoại, Phường Long An, tỉnh Tây Ninh',
    phone: '0393 121 280',
  },
  {
    id: 'BL',
    shortName: 'Cơ sở Bến Lức',
    name: 'Trường Cao đẳng Long An – Cơ sở Bến Lức',
    address: 'Số 277, Quốc lộ 1A, xã Bến Lức, tỉnh Tây Ninh',
    phone: '02723 871 242 · 02723 641 313',
  },
] as const;

export const ADMISSION_PROGRAMS: readonly AdmissionProgram[] = [
  {
    id: 'B',
    label: 'Hạng B số sàn',
    shortLabel: 'B số sàn',
    vehicle: 'Ô tô con đến 8 chỗ ngồi, số sàn',
    duration: '3 tháng · 228 giờ',
    curriculum: '152 giờ lý thuyết · 76 giờ thực hành · 1.050 km',
  },
  {
    id: 'C1',
    label: 'Hạng C1 (tải đến 7,5 tấn)',
    shortLabel: 'Hạng C1',
    vehicle: 'Ô tô tải khối lượng toàn bộ từ 3,5 đến 7,5 tấn',
    duration: '3 tháng · 237 giờ',
    curriculum: '152 giờ lý thuyết · 85 giờ thực hành · 1.050 km',
  },
  {
    id: 'D',
    label: 'Nâng hạng D (ô tô khách trên 29 chỗ)',
    shortLabel: 'Nâng hạng D',
    vehicle: 'Ô tô chở người trên 29 chỗ ngồi (nâng hạng)',
    duration: 'Chương trình nâng hạng',
    curriculum: 'Nâng từ D1, D2 (đủ 02 năm) hoặc từ C (đủ 03 năm)',
  },
] as const;

export const ADMISSION_INTAKES: readonly AdmissionIntake[] = [
  { campus: 'TA', licenseClass: 'B', code: 'BK48-TA', openingDate: '2026-10-04' },
  { campus: 'TA', licenseClass: 'C1', code: 'C1K28-TA', openingDate: '2026-12-04' },
  { campus: 'BL', licenseClass: 'B', code: 'BK47-BL', openingDate: '2026-10-04' },
  { campus: 'BL', licenseClass: 'C1', code: 'C1K27-BL', openingDate: '2026-11-24' },
] as const;

export const ADMISSION_DOC_SLOTS: readonly {
  slot: DocSlot;
  label: string;
  required: boolean;
  hint: string;
}[] = [
  {
    slot: 'anh',
    label: 'Ảnh chân dung (nền trắng)',
    required: true,
    hint: 'Nhìn thẳng, đầu để trần, nền trắng hoặc xanh nhạt',
  },
  {
    slot: 'cccdT',
    label: 'Căn cước – mặt trước',
    required: true,
    hint: 'Rõ số căn cước, họ tên và mã QR góc trên',
  },
  {
    slot: 'cccdS',
    label: 'Căn cước – mặt sau',
    required: true,
    hint: 'Rõ ngày cấp, chip và thông tin mặt sau',
  },
  {
    slot: 'suckhoe',
    label: 'Giấy khám sức khoẻ',
    required: false,
    hint: 'Còn hạn 12 tháng (có thể bổ sung sau khi khám)',
  },
] as const;

export const REQUIRED_DOC_SLOTS: readonly DocSlot[] = ['anh', 'cccdT', 'cccdS'];

const GPLX_ALL = ['A1', 'A', 'B', 'C1', 'C', 'D1', 'D2', 'D'] as const;
const GPLX_RANK: Record<string, number> = {
  A1: 1,
  A: 2,
  B: 3,
  C1: 4,
  C: 5,
  D1: 6,
  D2: 7,
  D: 8,
  BE: 9,
  C1E: 10,
  CE: 11,
  D1E: 12,
  D2E: 13,
  DE: 14,
};

const UPGRADE_CLASSES = new Set([
  'C',
  'D1',
  'D2',
  'D',
  'BE',
  'C1E',
  'CE',
  'D1E',
  'D2E',
  'DE',
]);

const UPGRADE_2_YEARS = new Set([
  'B-C1',
  'B-C',
  'B-D1',
  'B-BE',
  'C1-C',
  'C1-D1',
  'C1-D2',
  'C1-C1E',
  'C-D1',
  'C-D2',
  'D1-D2',
  'D1-D',
  'D1-D1E',
  'D2-D',
  'D2-D2E',
  'D-CE',
  'D-DE',
]);

const UPGRADE_3_YEARS = new Set(['B-D2', 'D1-CE', 'D2-CE', 'C-CE', 'C-D']);

export function digitsOnly(value: string | undefined | null): string {
  return String(value ?? '').replace(/\D/g, '');
}

export function todayIsoDate(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatVnDate(iso: string | undefined | null): string {
  if (!iso) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
}

export function formatVnDateTime(iso: string | undefined | null): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return formatVnDate(iso);
  return `${formatVnDate(dt.toISOString())} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
}

export function campusById(id: string): AdmissionCampus {
  return ADMISSION_CAMPUSES.find((c) => c.id === id) ?? ADMISSION_CAMPUSES[0];
}

export function programById(id: string): AdmissionProgram {
  return ADMISSION_PROGRAMS.find((p) => p.id === id) ?? ADMISSION_PROGRAMS[0];
}

export function isUpgradeClass(licenseClass: string): boolean {
  return UPGRADE_CLASSES.has(licenseClass);
}

export function upgradeSafeYears(fromClass: string, toClass: string): number | null {
  const key = `${fromClass}-${toClass}`;
  if (UPGRADE_2_YEARS.has(key)) return 2;
  if (UPGRADE_3_YEARS.has(key)) return 3;
  return null;
}

export function allowedExistingLicenses(targetClass: string): string[] {
  if (isUpgradeClass(targetClass)) {
    return [
      ...GPLX_ALL.filter((item) => upgradeSafeYears(item, targetClass) !== null),
      'Hạng khác',
    ];
  }
  const rank = GPLX_RANK[targetClass] ?? 99;
  return ['', ...GPLX_ALL.filter((item) => (GPLX_RANK[item] ?? 99) < rank)];
}

export function existingLicenseHint(targetClass: string): string {
  if (isUpgradeClass(targetClass)) {
    return `Chỉ hiện các hạng được phép nâng lên hạng ${targetClass}.`;
  }
  const allowed = new Set(allowedExistingLicenses(targetClass));
  const hidden = GPLX_ALL.filter((item) => !allowed.has(item));
  if (!hidden.length) return '';
  const label = programById(targetClass).label.replace(/^Hạng\s+/i, 'hạng ');
  return `Không hiện hạng ${hidden.join(', ')}: đã có giấy phép các hạng này thì không cần học ${label}.`;
}

export function intakesForSelection(
  campus: CampusId,
  licenseClass: AdmissionClass,
  today = todayIsoDate(),
): Array<{ value: string; label: string; isOpen: boolean }> {
  const matching = ADMISSION_INTAKES.filter(
    (item) => item.campus === campus && item.licenseClass === licenseClass,
  );
  const options = matching.map((item) => {
    const isOpen = item.openingDate >= today;
    return {
      value: item.code,
      label: `Khoá ${item.code} – khai giảng ${formatVnDate(item.openingDate)}${isOpen ? '' : ' (đã khai giảng)'}`,
      isOpen,
    };
  });
  options.push({
    value: '',
    label: 'Khoá kế tiếp – trung tâm báo lịch',
    isOpen: true,
  });
  return options;
}

export function defaultIntakeForSelection(
  campus: CampusId,
  licenseClass: AdmissionClass,
  today = todayIsoDate(),
): string {
  const open = ADMISSION_INTAKES.find(
    (item) =>
      item.campus === campus &&
      item.licenseClass === licenseClass &&
      item.openingDate >= today,
  );
  return open?.code ?? '';
}

export function addMonthsIso(isoDate: string, months: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return '';
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  dt.setMonth(dt.getMonth() + months);
  return todayIsoDate(dt);
}

export function ageAtOffsetDays(
  birthIso: string,
  plusDays = 0,
  baseDate = new Date(),
): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthIso.trim());
  if (!match) return null;
  const birth = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(birth.getTime())) return null;
  const target = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  target.setDate(target.getDate() + plusDays);
  let age = target.getFullYear() - birth.getFullYear();
  if (
    target.getMonth() < birth.getMonth() ||
    (target.getMonth() === birth.getMonth() && target.getDate() < birth.getDate())
  ) {
    age--;
  }
  return age;
}

function toVietnameseTitleCase(input: string): string {
  return input
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('vi')
    .split(' ')
    .filter(Boolean)
    .map((word) => word.charAt(0).toLocaleUpperCase('vi') + word.slice(1))
    .join(' ');
}

function parseDmyCompact(raw: string | undefined): string {
  const digits = digitsOnly(raw);
  if (digits.length !== 8) return '';
  return `${digits.slice(4, 8)}-${digits.slice(2, 4)}-${digits.slice(0, 2)}`;
}

export function parseCccdQrPayload(raw: string): ParsedCccdQr | null {
  const parts = String(raw ?? '')
    .trim()
    .split('|');
  if (parts.length < 6 || !/^\d{12}$/.test(parts[0].trim())) return null;
  const genderRaw = parts[4].trim().toLocaleLowerCase('vi');
  return {
    cccd: parts[0].trim(),
    oldCmnd: parts[1]?.trim() ?? '',
    fullName: toVietnameseTitleCase(parts[2] ?? ''),
    birthDate: parseDmyCompact(parts[3]),
    gender: genderRaw === 'nữ' || genderRaw === 'nu' ? 'Nữ' : 'Nam',
    address: parts[5]?.trim() ?? '',
    issueDate: parseDmyCompact(parts[6]),
  };
}

export function validateAdmissionApplication(
  input: AdmissionFormInput,
  uploadedSlots: ReadonlySet<DocSlot>,
  existingApplications: readonly OnlineApplication[],
  now = new Date(),
): string | null {
  if (!input.fullName.trim()) {
    return 'Vui lòng nhập họ và tên như trên căn cước.';
  }
  const cccd = digitsOnly(input.cccd);
  if (cccd.length !== 12) {
    return 'Số căn cước gồm đúng 12 chữ số.';
  }
  const phone = digitsOnly(input.phone);
  if (!/^0\d{9}$/.test(phone)) {
    return 'Số điện thoại gồm 10 chữ số và bắt đầu bằng số 0.';
  }
  const ageAtExam = ageAtOffsetDays(input.birthDate, 90, now);
  if (ageAtExam === null || ageAtExam < 18) {
    return 'Người học lái xe ô tô phải đủ 18 tuổi tính đến ngày sát hạch dự kiến.';
  }
  if (!input.address.trim()) {
    return 'Vui lòng nhập nơi cư trú hiện tại.';
  }
  const duplicate = existingApplications.find(
    (app) => digitsOnly(app.cccd) === cccd && app.status !== 'Từ chối',
  );
  if (duplicate) {
    return `Đã có hồ sơ ${duplicate.id} với số căn cước này. Vui lòng chuyển sang mục Tra cứu hồ sơ.`;
  }

  const program = programById(input.licenseClass);
  const today = todayIsoDate(now);
  if (isUpgradeClass(input.licenseClass)) {
    if (!input.existingLicense || /^A/i.test(input.existingLicense)) {
      return `${program.label} là hạng nâng hạng: cần có giấy phép lái xe ô tô hạng thấp hơn và đủ thời gian lái xe an toàn theo Luật 36/2024/QH15.`;
    }
    const years = upgradeSafeYears(input.existingLicense, input.licenseClass);
    if (years === null && input.existingLicense !== 'Hạng khác') {
      return `Không nâng hạng trực tiếp từ ${input.existingLicense} lên ${input.licenseClass} theo khoản 2 Điều 13 Thông tư 14/2025/TT-BXD (sửa bởi Thông tư 17/2026/TT-BXD).`;
    }
    if (years) {
      if (!input.existingLicenseDate) {
        return `Vui lòng nhập ngày cấp giấy phép lái xe hạng ${input.existingLicense} để kiểm tra thời gian lái xe an toàn (${String(years).padStart(2, '0')} năm).`;
      }
      const eligibleFrom = addMonthsIso(input.existingLicenseDate, years * 12);
      if (eligibleFrom && eligibleFrom > today) {
        return `Nâng hạng ${input.existingLicense} lên ${input.licenseClass} cần thời gian lái xe an toàn từ ${String(years).padStart(2, '0')} năm trở lên (Thông tư 17/2026/TT-BXD). Giấy phép cấp ngày ${formatVnDate(input.existingLicenseDate)} – đủ điều kiện từ ngày ${formatVnDate(eligibleFrom)}.`;
      }
    }
  }

  if (!allowedExistingLicenses(input.licenseClass).includes(input.existingLicense)) {
    return `Đã có giấy phép lái xe hạng ${input.existingLicense} thì không cần đăng ký học ${program.label}. Vui lòng kiểm tra lại hạng đăng ký.`;
  }

  const missingDocs = REQUIRED_DOC_SLOTS.filter((slot) => !uploadedSlots.has(slot)).map(
    (slot) => ADMISSION_DOC_SLOTS.find((d) => d.slot === slot)?.label ?? slot,
  );
  if (missingDocs.length > 0) {
    return `Còn thiếu ảnh bắt buộc: ${missingDocs.join(', ')}.`;
  }

  if (!input.committed) {
    return 'Vui lòng đánh dấu xác nhận cam kết thông tin trước khi gửi hồ sơ.';
  }

  return null;
}

export function statusBadgeTone(
  status: OnlineApplicationStatus,
): 'neutral' | 'success' | 'warning' | 'danger' | 'info' {
  switch (status) {
    case 'Đã duyệt':
    case 'Đã tiếp nhận':
      return 'success';
    case 'Cần bổ sung':
      return 'warning';
    case 'Từ chối':
      return 'danger';
    case 'Mới nộp':
    case 'Đã bổ sung':
      return 'info';
    default:
      return 'neutral';
  }
}

function seedDemoApplications(): OnlineApplication[] {
  return [
    {
      id: 'OL-0006',
      submittedAt: '2026-12-03T08:25:00.000Z',
      fullName: 'Thí sinh online 06',
      birthDate: '1995-06-15',
      gender: 'Nam',
      cccd: '079200067895',
      cccdIssueDate: '2022-08-14',
      phone: '0900 000 105',
      email: '',
      address: 'Phường Long An, tỉnh Tây Ninh (hồ sơ minh hoạ)',
      campus: 'BL',
      licenseClass: 'B',
      intakeCode: 'BK47-BL',
      existingLicense: 'A1',
      existingLicenseDate: '',
      healthCheckDate: '2026-11-28',
      referrer: 'Giáo viên 007',
      note: '',
      status: 'Cần bổ sung',
      supplementRequest: 'Ảnh căn cước mặt sau bị mờ và loá sáng, vui lòng chụp lại rõ đủ 4 góc.',
      rejectionReason: '',
      studentCode: '',
      courseName: '',
      docSlots: ['anh', 'cccdT', 'cccdS', 'suckhoe'],
      history: [
        {
          at: '2026-12-03T08:25:00.000Z',
          actor: 'Thí sinh',
          action: 'Nộp hồ sơ đăng ký trực tuyến',
        },
        {
          at: '2026-12-03T13:10:00.000Z',
          actor: 'Bộ phận hồ sơ',
          action:
            'Yêu cầu bổ sung: Ảnh căn cước mặt sau bị mờ và loá sáng, vui lòng chụp lại rõ đủ 4 góc.',
        },
      ],
    },
    {
      id: 'OL-0008',
      submittedAt: '2026-12-07T09:40:00.000Z',
      fullName: 'Thí sinh online 08',
      birthDate: '1998-11-02',
      gender: 'Nữ',
      cccd: '079200094645',
      cccdIssueDate: '2023-04-20',
      phone: '0900 000 107',
      email: '',
      address: 'Phường Long An, tỉnh Tây Ninh (hồ sơ minh hoạ)',
      campus: 'TA',
      licenseClass: 'C1',
      intakeCode: 'C1K28-TA',
      existingLicense: 'B',
      existingLicenseDate: '',
      healthCheckDate: '2026-12-01',
      referrer: '',
      note: 'Có thể nghe máy buổi chiều',
      status: 'Đã duyệt',
      supplementRequest: '',
      rejectionReason: '',
      studentCode: '',
      courseName: 'Khoá C1 kế tiếp – Cơ sở Phường Long An',
      docSlots: ['anh', 'cccdT', 'cccdS', 'suckhoe'],
      history: [
        {
          at: '2026-12-07T09:40:00.000Z',
          actor: 'Thí sinh',
          action: 'Nộp hồ sơ đăng ký trực tuyến',
        },
        {
          at: '2026-12-08T08:15:00.000Z',
          actor: 'Bộ phận tuyển sinh',
          action: 'Đã duyệt hồ sơ – hẹn nộp bản giấy và hoàn tất thủ tục nhập học tại văn phòng',
        },
      ],
    },
  ];
}

export function loadOnlineApplications(): OnlineApplication[] {
  if (typeof window === 'undefined') return seedDemoApplications();
  try {
    const raw = window.localStorage.getItem(ADMISSIONS_STORAGE_KEY);
    if (!raw) {
      const seeded = seedDemoApplications();
      window.localStorage.setItem(ADMISSIONS_STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as OnlineApplication[];
    }
  } catch {
    // Fallback to in-memory seed if storage is unavailable
  }
  return seedDemoApplications();
}

export function saveOnlineApplications(list: readonly OnlineApplication[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ADMISSIONS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors for metadata fallback
  }
}

export function saveApplicationImages(
  appId: string,
  images: Partial<Record<DocSlot, string>>,
): void {
  if (typeof window === 'undefined') return;
  for (const [slot, dataUrl] of Object.entries(images)) {
    if (!dataUrl) continue;
    try {
      window.localStorage.setItem(`${ADMISSIONS_IMAGES_PREFIX}${appId}:${slot}`, dataUrl);
    } catch {
      // If browser localStorage image quota is full, metadata still persists cleanly
    }
  }
}

export function loadApplicationImage(appId: string, slot: DocSlot): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(`${ADMISSIONS_IMAGES_PREFIX}${appId}:${slot}`);
  } catch {
    return null;
  }
}

export function nextApplicationId(existing: readonly OnlineApplication[]): string {
  const maxNum = existing.reduce((max, item) => {
    const num = Number(digitsOnly(item.id));
    return Number.isFinite(num) && num > max ? num : max;
  }, 8);
  return `OL-${String(maxNum + 1).padStart(4, '0')}`;
}

export function findApplicationForLookup(
  list: readonly OnlineApplication[],
  codeInput: string,
  last4Input: string,
): OnlineApplication | null {
  const normalizedCode = codeInput.trim().toUpperCase().replace(/\s+/g, '');
  const compactCode = normalizedCode.replace(/-/g, '');
  const last4 = digitsOnly(last4Input);
  if (!normalizedCode || last4.length !== 4) return null;
  return (
    list.find(
      (item) =>
        (item.id.toUpperCase() === normalizedCode ||
          item.id.toUpperCase().replace(/-/g, '') === compactCode) &&
        digitsOnly(item.cccd).slice(-4) === last4,
    ) ?? null
  );
}

export function compressDocumentImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Tệp đã chọn không phải là hình ảnh hợp lệ.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh đã chọn.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Định dạng ảnh không hỗ trợ xem trước.'));
      img.onload = () => {
        const maxSide = 1280;
        const ratio = Math.min(1, maxSide / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * ratio));
        const height = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.74));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function detectQrFromDataUrl(dataUrl: string): Promise<string | null> {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window)) return null;
  try {
    const Detector = (
      window as unknown as {
        BarcodeDetector: new (opts?: { formats: string[] }) => {
          detect: (source: HTMLImageElement) => Promise<Array<{ rawValue?: string }>>;
        };
      }
    ).BarcodeDetector;
    const detector = new Detector({ formats: ['qr_code'] });
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Invalid image'));
      el.src = dataUrl;
    });
    const results = await detector.detect(img);
    return results[0]?.rawValue ?? null;
  } catch {
    return null;
  }
}
