import { useMemo, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Tabs } from '@/components/ui/premium-controls';
import { Field, Input, Select } from '@/components/shared/Field';
import { EmptyState, Loading } from '@/components/shared/Feedback';
import { ROLE_LABELS } from '@/auth/permissions';
import { toApiError } from '@/lib/api-error';
import { getErrorMessage } from '@/utils/error';
import { queryClient } from '@/lib/query-client';
import { useAuthStore } from '@/stores/auth';
import {
  useGetSetting,
  useListSettings,
  useUpsertSetting,
} from '@/api/endpoints/settings/settings';
import { UserRole, type SettingKey } from '@/api/models';
import { StatusBadge } from './common';
import { fmtDateTime } from './format';

const panel = 'rounded-lg border bg-card p-4 sm:p-5';

const LICENSE_CLASSES = ['B', 'B1', 'C', 'C1', 'CE', 'D', 'D1', 'D2', 'DE', 'E', 'F'];

type JsonMap = Record<string, unknown>;

const KEY_META: Record<SettingKey, { title: string; description: string }> = {
  'center.info': {
    title: 'Thông tin trung tâm',
    description: 'Tên, địa chỉ, liên hệ và giấy phép hoạt động hiển thị trên biểu mẫu.',
  },
  'training.programs': {
    title: 'Định mức chương trình đào tạo',
    description:
      'Giờ lý thuyết, giờ cabin, km DAT và điều kiện đạt theo từng hạng — tự động áp dụng cố định vào khóa học tại thời điểm mở khóa.',
  },
  'fees.schedule': {
    title: 'Biểu phí',
    description: 'Đơn giá chuẩn cho các khoản phí và lệ phí dùng khi lập phiếu nộp hồ sơ và phiếu thu.',
  },
  'spending.limits': {
    title: 'Hạn mức duyệt chi',
    description: 'Số tiền tối đa mỗi vai trò được tự duyệt; vượt ngưỡng phải trình cấp trên.',
  },
  'alerts.config': {
    title: 'Ngưỡng cảnh báo',
    description: 'Số ngày cảnh báo giấy tờ xe/chứng chỉ GV, chu kỳ khám SK, ngưỡng tiền mặt.',
  },
  'quota.config': {
    title: 'Hệ số lưu lượng',
    description:
      'Số học viên tối đa trên mỗi giáo viên thực hành theo hạng, lưu lượng Sở cấp phép và năng lực cơ sở vật chất.',
  },
  'exam.config': {
    title: 'Cấu hình sát hạch',
    description:
      'Điểm đạt từng phần thi, thứ tự phần thi và liên kết mã biểu phí tương ứng.',
  },
  'documents.rules': {
    title: 'Quy tắc hồ sơ giấy tờ',
    description:
      'Danh mục giấy tờ bắt buộc và các loại giấy tờ bắt buộc phải có tệp đính kèm điện tử.',
  },
  'quality.targets': {
    title: 'Chỉ tiêu chất lượng',
    description:
      'Mục tiêu tỷ lệ sát hạch đạt lần đầu và ngưỡng điểm đánh giá mức độ hài lòng của học viên.',
  },
  'ekyc.roadmap': {
    title: 'Mốc định danh điện tử',
    description:
      'Thời hạn áp dụng xác thực định danh điện tử bắt buộc và văn bản pháp lý căn cứ.',
  },
  'instructor.code': {
    title: 'Mã đơn vị (đầu mã giáo viên)',
    description:
      'Tiền tố sinh mã giáo viên nội bộ tự động theo định dạng đơn vị–năm–số thứ tự (khác với mã chứng chỉ do Sở cấp).',
  },
};

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

// ---------- Per-key typed editors ----------

function CenterInfoForm({ initial, onSave, pending, canManage }: FormProps) {
  const [v, setV] = useState<JsonMap>(initial);
  const [err, setErr] = useState('');
  const f = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setV((o) => ({ ...o, [k]: e.target.value }));
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!String(v.name ?? '').trim()) {
          setErr('Tên trung tâm là bắt buộc.');
          return;
        }
        setErr('');
        onSave(stripEmpty(v));
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tên trung tâm" required>
          <Input value={String(v.name ?? '')} onChange={f('name')} disabled={!canManage} />
        </Field>
        <Field label="Đơn vị chủ quản">
          <Input
            value={String(v.parent_org ?? '')}
            onChange={f('parent_org')}
            placeholder="Chưa cấu hình"
            disabled={!canManage}
          />
        </Field>
        <Field label="Mã cơ sở đào tạo">
          <Input
            value={String(v.facility_code ?? '')}
            onChange={f('facility_code')}
            placeholder="Chưa cấu hình"
            disabled={!canManage}
          />
        </Field>
        <Field label="Số GPHĐ đào tạo">
          <Input
            value={String(v.license_no ?? '')}
            onChange={f('license_no')}
            disabled={!canManage}
          />
        </Field>
        <Field label="Giám đốc đứng tên">
          <Input
            value={String(v.director_name ?? '')}
            onChange={f('director_name')}
            disabled={!canManage}
          />
        </Field>
        <Field label="Điện thoại">
          <Input value={String(v.phone ?? '')} onChange={f('phone')} disabled={!canManage} />
        </Field>
        <Field label="Email">
          <Input value={String(v.email ?? '')} onChange={f('email')} disabled={!canManage} />
        </Field>
        <Field label="Địa chỉ">
          <Input value={String(v.address ?? '')} onChange={f('address')} disabled={!canManage} />
        </Field>
        <Field label="Nơi gửi Báo cáo 1">
          <Input
            value={String(v.report1_destination ?? '')}
            onChange={f('report1_destination')}
            placeholder="Chưa cấu hình"
            disabled={!canManage}
          />
        </Field>
        <Field label="Nơi đăng ký sát hạch">
          <Input
            value={String(v.exam_registration_place ?? '')}
            onChange={f('exam_registration_place')}
            placeholder="Chưa cấu hình"
            disabled={!canManage}
          />
        </Field>
        <Field label="Nơi sát hạch">
          <Input
            value={String(v.exam_place ?? '')}
            onChange={f('exam_place')}
            placeholder="Chưa cấu hình"
            disabled={!canManage}
          />
        </Field>
        <Field label="Logo (file key)" hint="Object key trong kho tài liệu — upload qua phân hệ tài liệu.">
          <Input
            value={String(v.logo_file_key ?? '')}
            onChange={f('logo_file_key')}
            placeholder="Chưa cấu hình"
            disabled={!canManage}
          />
        </Field>
      </div>
      <FormFooter err={err} pending={pending} canManage={canManage} />
    </form>
  );
}

interface ProgramRow {
  cls: string;
  theory_hours: string | number;
  cabin_hours: string | number;
  dat_km: string | number;
  passing_score: string | number;
  // Optional [D] tr.11 structure — '' = chưa cấu hình (không gửi key).
  duration_months: string | number;
  total_hours: string | number;
  practice_hours: string | number;
  dat_night_hours: string | number;
  dat_auto_hours: string | number;
}

const OPT_PROGRAM_FIELDS: Array<[keyof ProgramRow, string]> = [
  ['duration_months', 'Thời lượng (tháng)'],
  ['total_hours', 'Tổng giờ'],
  ['practice_hours', 'Giờ thực hành'],
  ['dat_night_hours', 'Giờ DAT ban đêm'],
  ['dat_auto_hours', 'Giờ DAT số tự động'],
];

function blankProgramRow(): ProgramRow {
  return {
    cls: '',
    theory_hours: 0,
    cabin_hours: 0,
    dat_km: 0,
    passing_score: 0,
    duration_months: '',
    total_hours: '',
    practice_hours: '',
    dat_night_hours: '',
    dat_auto_hours: '',
  };
}

function TrainingProgramsForm({ initial, onSave, pending, canManage }: FormProps) {
  const [rows, setRows] = useState<ProgramRow[]>(() =>
    Object.entries(initial).map(([cls, raw]) => {
      const p = (raw ?? {}) as JsonMap;
      const opt = (k: string) => (p[k] === undefined || p[k] === null ? '' : num(p[k]));
      return {
        cls,
        theory_hours: num(p.theory_hours),
        cabin_hours: num(p.cabin_hours),
        dat_km: num(p.dat_km),
        passing_score: num(p.passing_score),
        duration_months: opt('duration_months'),
        total_hours: opt('total_hours'),
        practice_hours: opt('practice_hours'),
        dat_night_hours: opt('dat_night_hours'),
        dat_auto_hours: opt('dat_auto_hours'),
      };
    }),
  );
  const [err, setErr] = useState('');
  const patch = (i: number, k: keyof ProgramRow, val: string | number) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: val } : r)));
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const filled = rows.filter((r) => r.cls.trim());
        if (!filled.length) {
          setErr('Cần ít nhất một hạng đào tạo.');
          return;
        }
        const value = Object.fromEntries(
          filled.map((r) => {
            const prog: JsonMap = {
              theory_hours: num(r.theory_hours),
              cabin_hours: num(r.cabin_hours),
              dat_km: num(r.dat_km),
              passing_score: num(r.passing_score),
            };
            for (const [k] of OPT_PROGRAM_FIELDS) {
              if (r[k] !== '') prog[k] = num(r[k]);
            }
            return [r.cls.trim().toUpperCase(), prog];
          }),
        );
        setErr('');
        onSave(value);
      }}
    >
      {rows.map((r, i) => (
        <div key={i} className="space-y-3 rounded-md border p-3">
          <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Field label="Hạng" required>
              <Select
                value={r.cls}
                onChange={(e) => patch(i, 'cls', e.target.value)}
                disabled={!canManage}
              >
                <option value="">-- Hạng --</option>
                {LICENSE_CLASSES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Giờ lý thuyết">
              <Input
                type="number"
                min={0}
                step="any"
                value={r.theory_hours}
                disabled={!canManage}
                onChange={(e) => patch(i, 'theory_hours', e.target.value)}
              />
            </Field>
            <Field label="Giờ cabin">
              <Input
                type="number"
                min={0}
                step="any"
                value={r.cabin_hours}
                disabled={!canManage}
                onChange={(e) => patch(i, 'cabin_hours', e.target.value)}
              />
            </Field>
            <Field label="Km DAT">
              <Input
                type="number"
                min={0}
                step="any"
                value={r.dat_km}
                disabled={!canManage}
                onChange={(e) => patch(i, 'dat_km', e.target.value)}
              />
            </Field>
            <Field label="Điểm đạt">
              <Input
                type="number"
                min={0}
                step="any"
                value={r.passing_score}
                disabled={!canManage}
                onChange={(e) => patch(i, 'passing_score', e.target.value)}
              />
            </Field>
            {canManage && (
              <Button
                type="button"
                variant="ghost"
                className="ops-row-action justify-self-end"
                aria-label="Xoá hạng"
                onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            )}
          </div>
          <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {OPT_PROGRAM_FIELDS.map(([k, label]) => (
              <Field key={k} label={label} hint="Để trống = chưa cấu hình">
                <Input
                  type="number"
                  min={0}
                  step="any"
                  value={r[k]}
                  placeholder="Chưa cấu hình"
                  disabled={!canManage}
                  onChange={(e) => patch(i, k, e.target.value)}
                />
              </Field>
            ))}
          </div>
        </div>
      ))}
      {canManage && (
        <Button
          type="button"
          variant="outline"
          onClick={() => setRows((rs) => [...rs, blankProgramRow()])}
        >
          <Plus className="h-4 w-4" /> Thêm hạng
        </Button>
      )}
      <FormFooter err={err} pending={pending} canManage={canManage} />
    </form>
  );
}

interface FeeRow {
  code: string;
  name: string;
  amount: number;
}

function FeeScheduleForm({ initial, onSave, pending, canManage }: FormProps) {
  const [rows, setRows] = useState<FeeRow[]>(() =>
    Object.entries(initial).map(([code, raw]) => {
      const p = (raw ?? {}) as JsonMap;
      return { code, name: String(p.name ?? ''), amount: num(p.amount) };
    }),
  );
  const [err, setErr] = useState('');
  const patch = (i: number, k: keyof FeeRow, val: string | number) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: val } : r)));
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const filled = rows.filter((r) => r.code.trim());
        if (!filled.length) {
          setErr('Cần ít nhất một khoản phí.');
          return;
        }
        if (filled.some((r) => !r.name.trim())) {
          setErr('Tên khoản phí không được để trống.');
          return;
        }
        if (filled.some((r) => num(r.amount) < 0)) {
          setErr('Số tiền phải >= 0.');
          return;
        }
        setErr('');
        onSave(
          Object.fromEntries(
            filled.map((r) => [
              r.code.trim().toUpperCase(),
              { name: r.name.trim(), amount: num(r.amount) },
            ]),
          ),
        );
      }}
    >
      {rows.map((r, i) => (
        <div
          key={i}
          className="grid grid-cols-2 items-end gap-3 rounded-md border p-3 sm:grid-cols-4"
        >
          <Field label="Mã phí" required>
            <Input
              value={r.code}
              placeholder="EXAM_FEE"
              onChange={(e) => patch(i, 'code', e.target.value)}
              disabled={!canManage}
            />
          </Field>
          <Field label="Tên khoản phí" required>
            <Input
              value={r.name}
              onChange={(e) => patch(i, 'name', e.target.value)}
              disabled={!canManage}
            />
          </Field>
          <Field label="Số tiền (đồng)">
            <Input
              type="number"
              min={0}
              value={r.amount}
              onChange={(e) => patch(i, 'amount', e.target.value)}
              disabled={!canManage}
            />
          </Field>
          {canManage && (
            <Button
              type="button"
              variant="ghost"
              className="ops-row-action justify-self-end"
              aria-label="Xoá khoản phí"
              onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
            >
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          )}
        </div>
      ))}
      {canManage && (
        <Button
          type="button"
          variant="outline"
          onClick={() => setRows((rs) => [...rs, { code: '', name: '', amount: 0 }])}
        >
          <Plus className="h-4 w-4" /> Thêm khoản phí
        </Button>
      )}
      <FormFooter err={err} pending={pending} canManage={canManage} />
    </form>
  );
}

interface LimitRow {
  role: string;
  amount: number;
}

function SpendingLimitsForm({ initial, onSave, pending, canManage }: FormProps) {
  const [rows, setRows] = useState<LimitRow[]>(() =>
    Object.entries(initial).map(([role, raw]) => ({ role, amount: num(raw) })),
  );
  const [err, setErr] = useState('');
  const roles = Object.values(UserRole);
  const patch = (i: number, k: keyof LimitRow, val: string | number) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: val } : r)));
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const filled = rows.filter((r) => r.role);
        if (!filled.length) {
          setErr('Cần ít nhất một quy tắc hạn mức.');
          return;
        }
        if (filled.some((r) => num(r.amount) < 0)) {
          setErr('Hạn mức phải >= 0.');
          return;
        }
        setErr('');
        onSave(Object.fromEntries(filled.map((r) => [r.role, num(r.amount)])));
      }}
    >
      {rows.map((r, i) => (
        <div
          key={i}
          className="grid grid-cols-2 items-end gap-3 rounded-md border p-3 sm:grid-cols-3"
        >
          <Field label="Vai trò" required>
            <Select
              value={r.role}
              onChange={(e) => patch(i, 'role', e.target.value)}
              disabled={!canManage}
            >
              <option value="">-- Vai trò --</option>
              {roles.map((x) => (
                <option key={x} value={x}>
                  {ROLE_LABELS[x]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Hạn mức tự duyệt (đồng)">
            <Input
              type="number"
              min={0}
              value={r.amount}
              onChange={(e) => patch(i, 'amount', e.target.value)}
              disabled={!canManage}
            />
          </Field>
          {canManage && (
            <Button
              type="button"
              variant="ghost"
              className="ops-row-action justify-self-end"
              aria-label="Xoá hạn mức"
              onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
            >
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          )}
        </div>
      ))}
      {canManage && (
        <Button
          type="button"
          variant="outline"
          onClick={() => setRows((rs) => [...rs, { role: '', amount: 0 }])}
        >
          <Plus className="h-4 w-4" /> Thêm hạn mức
        </Button>
      )}
      <FormFooter err={err} pending={pending} canManage={canManage} />
    </form>
  );
}

function AlertsConfigForm({ initial, onSave, pending, canManage }: FormProps) {
  const [v, setV] = useState<JsonMap>(initial);
  const [err, setErr] = useState('');
  const f = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setV((o) => ({ ...o, [k]: Number(e.target.value) }));
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fields = [
          'vehicle_expiry_warn_days',
          'cert_expiry_warn_days',
          'health_check_months',
          'cash_warn_amount',
          'bc1_submit_before_days',
          'deferment_months',
          'deferment_warn_days',
        ];
        if (fields.some((k) => num(v[k]) < 0)) {
          setErr('Các ngưỡng phải >= 0.');
          return;
        }
        setErr('');
        onSave(Object.fromEntries(fields.map((k) => [k, num(v[k])])));
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Cảnh báo giấy tờ xe (ngày)"
          hint="GP tập lái, đăng kiểm, bảo hiểm, hợp đồng thuê"
        >
          <Input
            type="number"
            min={0}
            value={num(v.vehicle_expiry_warn_days)}
            onChange={f('vehicle_expiry_warn_days')}
            disabled={!canManage}
          />
        </Field>
        <Field label="Cảnh báo chứng chỉ GV (ngày)">
          <Input
            type="number"
            min={0}
            value={num(v.cert_expiry_warn_days)}
            onChange={f('cert_expiry_warn_days')}
            disabled={!canManage}
          />
        </Field>
        <Field label="Chu kỳ khám sức khoẻ (tháng)">
          <Input
            type="number"
            min={0}
            value={num(v.health_check_months)}
            onChange={f('health_check_months')}
            disabled={!canManage}
          />
        </Field>
        <Field label="Ngưỡng cảnh báo tiền mặt (đồng)">
          <Input
            type="number"
            min={0}
            value={num(v.cash_warn_amount)}
            onChange={f('cash_warn_amount')}
            disabled={!canManage}
          />
        </Field>
        <Field label="Gửi BC1 trước khai giảng (ngày)" hint="0 = chưa cấu hình">
          <Input
            type="number"
            min={0}
            value={num(v.bc1_submit_before_days)}
            onChange={f('bc1_submit_before_days')}
            disabled={!canManage}
          />
        </Field>
        <Field label="Thời hạn bảo lưu (tháng)" hint="0 = chưa cấu hình">
          <Input
            type="number"
            min={0}
            value={num(v.deferment_months)}
            onChange={f('deferment_months')}
            disabled={!canManage}
          />
        </Field>
        <Field label="Cảnh báo hết bảo lưu trước (ngày)" hint="0 = chưa cấu hình">
          <Input
            type="number"
            min={0}
            value={num(v.deferment_warn_days)}
            onChange={f('deferment_warn_days')}
            disabled={!canManage}
          />
        </Field>
      </div>
      <FormFooter err={err} pending={pending} canManage={canManage} />
    </form>
  );
}

interface CoeffRow {
  cls: string;
  coef: string | number;
}

interface KvRow {
  key: string;
  value: string;
}

function QuotaConfigForm({ initial, onSave, pending, canManage }: FormProps) {
  const coef = (initial.coefficients ?? {}) as JsonMap;
  const evidence = (initial.facility_evidence ?? {}) as JsonMap;
  const [rows, setRows] = useState<CoeffRow[]>(() =>
    Object.entries(coef).map(([cls, raw]) => ({ cls, coef: num(raw) })),
  );
  const [kvRows, setKvRows] = useState<KvRow[]>(() =>
    Object.entries(evidence).map(([key, raw]) => ({ key, value: String(raw ?? '') })),
  );
  const [deptMax, setDeptMax] = useState<string | number>(
    initial.dept_max_quota === undefined || initial.dept_max_quota === null
      ? ''
      : num(initial.dept_max_quota),
  );
  // [Alignment-02 §6/HDSD Hình 18] 3 chỉ số CSVC typed — capacity =
  // min(phòng LT×500, phòng kỹ thuật×500, sân tập×1.000).
  const numInit = (v: unknown) =>
    v === undefined || v === null ? '' : num(v);
  const [theoryRooms, setTheoryRooms] = useState<string | number>(
    numInit(initial.facility_theory_rooms),
  );
  const [techRooms, setTechRooms] = useState<string | number>(
    numInit(initial.facility_tech_rooms),
  );
  const [yards, setYards] = useState<string | number>(
    numInit(initial.facility_yards),
  );
  const [err, setErr] = useState('');
  const patch = (i: number, k: keyof CoeffRow, val: string | number) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: val } : r)));
  const patchKv = (i: number, k: keyof KvRow, val: string) =>
    setKvRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: val } : r)));
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const filled = rows.filter((r) => r.cls.trim());
        if (filled.some((r) => num(r.coef) <= 0)) {
          setErr('Hệ số phải > 0.');
          return;
        }
        if (deptMax !== '' && num(deptMax) < 0) {
          setErr('Lưu lượng Sở phải >= 0.');
          return;
        }
        for (const [label, v] of [
          ['Phòng học lý thuyết', theoryRooms],
          ['Phòng kỹ thuật ô tô', techRooms],
          ['Sân tập lái ô tô', yards],
        ] as const) {
          if (v !== '' && num(v) < 0) {
            setErr(`${label} phải >= 0.`);
            return;
          }
        }
        const value: JsonMap = {
          coefficients: Object.fromEntries(
            filled.map((r) => [r.cls.trim().toUpperCase(), num(r.coef)]),
          ),
        };
        if (deptMax !== '') value.dept_max_quota = num(deptMax);
        if (theoryRooms !== '') value.facility_theory_rooms = num(theoryRooms);
        if (techRooms !== '') value.facility_tech_rooms = num(techRooms);
        if (yards !== '') value.facility_yards = num(yards);
        const ev = Object.fromEntries(
          kvRows.filter((r) => r.key.trim()).map((r) => [r.key.trim(), r.value]),
        );
        if (Object.keys(ev).length) value.facility_evidence = ev;
        setErr('');
        onSave(value);
      }}
    >
      <p className="text-xs text-muted-foreground">
        Hệ số học viên trên mỗi giáo viên <strong>thực hành</strong> theo hạng — chưa ảnh hưởng công
        thức phân bổ hiện hành (chờ Gate G1).
      </p>
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3">
          <Field label="Hạng đào tạo" required>
            <Select
              value={r.cls}
              onChange={(e) => patch(i, 'cls', e.target.value)}
              disabled={!canManage}
            >
              <option value="">-- Hạng --</option>
              {LICENSE_CLASSES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Hệ số HV/GV thực hành">
            <Input
              type="number"
              min={0}
              step="any"
              value={r.coef}
              onChange={(e) => patch(i, 'coef', e.target.value)}
              disabled={!canManage}
            />
          </Field>
          {canManage && (
            <Button
              type="button"
              variant="ghost"
              className="ops-row-action justify-self-end"
              aria-label="Xoá hệ số"
              onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
            >
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          )}
        </div>
      ))}
      {canManage && (
        <Button
          type="button"
          variant="outline"
          onClick={() => setRows((rs) => [...rs, { cls: '', coef: '' }])}
        >
          <Plus className="h-4 w-4" /> Thêm hệ số
        </Button>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Lưu lượng tối đa theo Sở (HV)"
          hint="Để trống = chưa khai báo — đối chiếu phân bổ nội bộ"
        >
          <Input
            type="number"
            min={0}
            step="any"
            value={deptMax}
            placeholder="Chưa cấu hình"
            onChange={(e) => setDeptMax(e.target.value)}
            disabled={!canManage}
          />
        </Field>
      </div>
      <fieldset className="space-y-2 rounded-md border p-3">
        <legend className="px-1 text-xs font-medium text-muted-foreground">
          Cơ sở vật chất — đối chiếu năng lực lưu lượng
        </legend>
        <p className="text-xs text-muted-foreground">
          Năng lực = min(phòng LT × 500, phòng kỹ thuật × 500, sân tập × 1.000) HV.
          Để trống = chưa khai báo → trang Phân bổ báo chưa đủ cấu hình.
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Phòng học lý thuyết">
            <Input
              type="number"
              min={0}
              step="any"
              value={theoryRooms}
              placeholder="Chưa khai báo"
              onChange={(e) => setTheoryRooms(e.target.value)}
              disabled={!canManage}
            />
          </Field>
          <Field label="Phòng kỹ thuật ô tô">
            <Input
              type="number"
              min={0}
              step="any"
              value={techRooms}
              placeholder="Chưa khai báo"
              onChange={(e) => setTechRooms(e.target.value)}
              disabled={!canManage}
            />
          </Field>
          <Field label="Sân tập lái ô tô">
            <Input
              type="number"
              min={0}
              step="any"
              value={yards}
              placeholder="Chưa khai báo"
              onChange={(e) => setYards(e.target.value)}
              disabled={!canManage}
            />
          </Field>
        </div>
      </fieldset>
      <fieldset className="space-y-2 rounded-md border p-3">
        <legend className="px-1 text-xs font-medium text-muted-foreground">
          Dữ liệu đối chiếu CSVC khác (tuỳ ý)
        </legend>
        {kvRows.map((r, i) => (
          <div key={i} className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3">
            <Field label="Chỉ số">
              <Input
                value={r.key}
                placeholder="vd: yard_area_m2"
                onChange={(e) => patchKv(i, 'key', e.target.value)}
                disabled={!canManage}
              />
            </Field>
            <Field label="Giá trị">
              <Input
                value={r.value}
                onChange={(e) => patchKv(i, 'value', e.target.value)}
                disabled={!canManage}
              />
            </Field>
            {canManage && (
              <Button
                type="button"
                variant="ghost"
                className="ops-row-action justify-self-end"
                aria-label="Xoá chỉ số"
                onClick={() => setKvRows((rs) => rs.filter((_, j) => j !== i))}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            )}
          </div>
        ))}
        {canManage && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setKvRows((rs) => [...rs, { key: '', value: '' }])}
          >
            <Plus className="h-4 w-4" /> Thêm chỉ số
          </Button>
        )}
      </fieldset>
      <FormFooter err={err} pending={pending} canManage={canManage} />
    </form>
  );
}

interface ScoreRow {
  part: string;
  score: string | number;
}

interface FeeCodeRow {
  purpose: string;
  code: string;
}

// ORM-006 — exam.config.parts: catalog phần thi theo loại kỳ với
// điểm tối đa/điểm đạt (HDSD §4 "30/27").
interface PartRow {
  code: string;
  label: string;
  fee_code: string;
  max_score: string | number;
  pass_score: string | number;
}
interface PartGroup {
  key: string;
  rows: PartRow[];
}

function ExamConfigForm({ initial, onSave, pending, canManage }: FormProps) {
  const scores = (initial.passing_scores ?? {}) as JsonMap;
  const fees = (initial.fee_codes ?? {}) as JsonMap;
  const parts = (initial.parts ?? {}) as Record<string, PartRow[]>;
  const [scoreRows, setScoreRows] = useState<ScoreRow[]>(() =>
    Object.entries(scores).map(([part, raw]) => ({ part, score: num(raw) })),
  );
  const [feeRows, setFeeRows] = useState<FeeCodeRow[]>(() =>
    Object.entries(fees).map(([purpose, raw]) => ({ purpose, code: String(raw ?? '') })),
  );
  const [partGroups, setPartGroups] = useState<PartGroup[]>(() =>
    Object.entries(parts).map(([key, rows]) => ({
      key,
      rows: (rows ?? []).map((p) => ({
        code: String(p.code ?? ''),
        label: String(p.label ?? ''),
        fee_code: String(p.fee_code ?? ''),
        max_score: p.max_score ?? '',
        pass_score: p.pass_score ?? '',
      })),
    })),
  );
  const [err, setErr] = useState('');
  const patchScore = (i: number, k: keyof ScoreRow, val: string | number) =>
    setScoreRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: val } : r)));
  const patchFee = (i: number, k: keyof FeeCodeRow, val: string) =>
    setFeeRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: val } : r)));
  const patchGroup = (gi: number, k: keyof PartGroup, val: string) =>
    setPartGroups((gs) => gs.map((g, j) => (j === gi ? { ...g, [k]: val } : g)));
  const patchPart = (gi: number, pi: number, k: keyof PartRow, val: string | number) =>
    setPartGroups((gs) =>
      gs.map((g, j) =>
        j === gi
          ? { ...g, rows: g.rows.map((r, x) => (x === pi ? { ...r, [k]: val } : r)) }
          : g,
      ),
    );
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const filledScores = scoreRows.filter((r) => r.part.trim());
        if (filledScores.some((r) => num(r.score) < 0 || num(r.score) > 100)) {
          setErr('Điểm đạt phải trong khoảng 0–100.');
          return;
        }
        const filledFees = feeRows.filter((r) => r.purpose.trim() || r.code.trim());
        if (filledFees.some((r) => !r.purpose.trim() || !r.code.trim())) {
          setErr('Mục đích và mã phí không được để trống.');
          return;
        }
        // ORM-006 — validate parts catalog: code/label/fee_code bắt
        // buộc; điểm đạt không vượt điểm tối đa.
        for (const g of partGroups) {
          if (!g.key.trim()) {
            setErr('Khóa catalog phần thi không được để trống.');
            return;
          }
          for (const p of g.rows) {
            if (!p.code.trim() || !p.label.trim() || !p.fee_code.trim()) {
              setErr(`Phần thi trong "${g.key}" cần đủ mã/tên/mã phí.`);
              return;
            }
            const mx = num(p.max_score);
            const ps = num(p.pass_score);
            if (mx < 0 || ps < 0) {
              setErr(`Điểm phần thi "${p.code}" phải >= 0.`);
              return;
            }
            if (p.max_score !== '' && p.pass_score !== '' && ps > mx) {
              setErr(`Điểm đạt "${p.code}" vượt điểm tối đa.`);
              return;
            }
          }
        }
        setErr('');
        onSave({
          passing_scores: Object.fromEntries(
            filledScores.map((r) => [r.part.trim(), num(r.score)]),
          ),
          fee_codes: Object.fromEntries(
            filledFees.map((r) => [r.purpose.trim(), r.code.trim().toUpperCase()]),
          ),
          parts: Object.fromEntries(
            partGroups.map((g) => [
              g.key.trim(),
              g.rows.map((p) => ({
                code: p.code.trim(),
                label: p.label.trim(),
                fee_code: p.fee_code.trim(),
                ...(p.max_score !== '' ? { max_score: num(p.max_score) } : {}),
                ...(p.pass_score !== '' ? { pass_score: num(p.pass_score) } : {}),
              })),
            ]),
          ),
        });
      }}
    >
      <p className="text-xs text-muted-foreground">
        Cấu trúc điểm đạt từng phần thi + trỏ mã phí trong <code>fees.schedule</code> — không đổi
        cách tính điểm/thu phí hiện hành (chờ Gate G3).
      </p>
      <fieldset className="space-y-2 rounded-md border p-3">
        <legend className="px-1 text-xs font-medium text-muted-foreground">
          Điểm đạt theo phần thi
        </legend>
        {scoreRows.map((r, i) => (
          <div key={i} className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3">
            <Field label="Phần thi" required>
              <Input
                value={r.part}
                placeholder="LT / H / Đ"
                onChange={(e) => patchScore(i, 'part', e.target.value)}
                disabled={!canManage}
              />
            </Field>
            <Field label="Điểm đạt">
              <Input
                type="number"
                min={0}
                max={100}
                step="any"
                value={r.score}
                onChange={(e) => patchScore(i, 'score', e.target.value)}
                disabled={!canManage}
              />
            </Field>
            {canManage && (
              <Button
                type="button"
                variant="ghost"
                className="ops-row-action justify-self-end"
                aria-label="Xoá phần thi"
                onClick={() => setScoreRows((rs) => rs.filter((_, j) => j !== i))}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            )}
          </div>
        ))}
        {canManage && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setScoreRows((rs) => [...rs, { part: '', score: '' }])}
          >
            <Plus className="h-4 w-4" /> Thêm phần thi
          </Button>
        )}
      </fieldset>
      <fieldset className="space-y-2 rounded-md border p-3">
        <legend className="px-1 text-xs font-medium text-muted-foreground">
          Mapping mã phí (trỏ fees.schedule)
        </legend>
        {feeRows.map((r, i) => (
          <div key={i} className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3">
            <Field label="Mục đích" required>
              <Input
                value={r.purpose}
                placeholder="exam_LH / absent / yard"
                onChange={(e) => patchFee(i, 'purpose', e.target.value)}
                disabled={!canManage}
              />
            </Field>
            <Field label="Mã phí" required>
              <Input
                value={r.code}
                placeholder="EXAM_LH"
                onChange={(e) => patchFee(i, 'code', e.target.value)}
                disabled={!canManage}
              />
            </Field>
            {canManage && (
              <Button
                type="button"
                variant="ghost"
                className="ops-row-action justify-self-end"
                aria-label="Xoá liên kết phí"
                onClick={() => setFeeRows((rs) => rs.filter((_, j) => j !== i))}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            )}
          </div>
        ))}
        {canManage && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setFeeRows((rs) => [...rs, { purpose: '', code: '' }])}
          >
            <Plus className="h-4 w-4" /> Thêm liên kết phí
          </Button>
        )}
      </fieldset>
      {/* ORM-006 — catalog phần thi + thứ tự thi: mã/tên/mã phí/
          điểm tối đa/điểm đạt ("30/27" theo HDSD §4). */}
      <fieldset className="space-y-3 rounded-md border p-3">
        <legend className="px-1 text-xs font-medium text-muted-foreground">
          Danh mục phần thi — thứ tự hiển thị là thứ tự thi
        </legend>
        {partGroups.map((g, gi) => (
          <div key={gi} className="space-y-2 rounded border p-2">
            <div className="flex items-end gap-2">
              <Field label="Loại kỳ" required className="w-56">
                <Input
                  value={g.key}
                  placeholder="OFFICIAL_EXAM / OFFICIAL_EXAM:C1 / GRADUATION"
                  onChange={(e) => patchGroup(gi, 'key', e.target.value)}
                  disabled={!canManage}
                />
              </Field>
              {canManage && (
                <Button
                  type="button"
                  variant="ghost"
                  aria-label="Xoá nhóm"
                  onClick={() => setPartGroups((gs) => gs.filter((_, j) => j !== gi))}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              )}
            </div>
            {g.rows.map((p, pi) => (
              <div
                key={pi}
                className="grid grid-cols-1 items-end gap-2.5 sm:grid-cols-3 lg:grid-cols-6"
              >
                <Field label="Mã phần" required>
                  <Input
                    value={p.code}
                    placeholder="LT"
                    onChange={(e) => patchPart(gi, pi, 'code', e.target.value)}
                    disabled={!canManage}
                  />
                </Field>
                <Field label="Tên" required>
                  <Input
                    value={p.label}
                    placeholder="Lý thuyết"
                    onChange={(e) => patchPart(gi, pi, 'label', e.target.value)}
                    disabled={!canManage}
                  />
                </Field>
                <Field label="Mã phí" required>
                  <Input
                    value={p.fee_code}
                    placeholder="L"
                    onChange={(e) => patchPart(gi, pi, 'fee_code', e.target.value)}
                    disabled={!canManage}
                  />
                </Field>
                <Field label="Điểm tối đa">
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    value={p.max_score}
                    placeholder="30"
                    onChange={(e) => patchPart(gi, pi, 'max_score', e.target.value)}
                    disabled={!canManage}
                  />
                </Field>
                <Field label="Điểm đạt">
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    value={p.pass_score}
                    placeholder="27"
                    onChange={(e) => patchPart(gi, pi, 'pass_score', e.target.value)}
                    disabled={!canManage}
                  />
                </Field>
                {canManage && (
                  <Button
                    type="button"
                    variant="ghost"
                    className="ops-row-action justify-self-end"
                    aria-label="Xoá phần"
                    onClick={() =>
                      setPartGroups((gs) =>
                        gs.map((x, j) =>
                          j === gi
                            ? { ...x, rows: x.rows.filter((_, y) => y !== pi) }
                            : x,
                        ),
                      )
                    }
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                )}
              </div>
            ))}
            {canManage && (
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setPartGroups((gs) =>
                    gs.map((x, j) =>
                      j === gi
                        ? {
                            ...x,
                            rows: [
                              ...x.rows,
                              { code: '', label: '', fee_code: '', max_score: '', pass_score: '' },
                            ],
                          }
                        : x,
                    ),
                  )
                }
              >
                <Plus className="h-4 w-4" /> Thêm phần
              </Button>
            )}
          </div>
        ))}
        {canManage && (
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              setPartGroups((gs) => [...gs, { key: '', rows: [] }])
            }
          >
            <Plus className="h-4 w-4" /> Thêm nhóm kỳ
          </Button>
        )}
      </fieldset>
      <FormFooter err={err} pending={pending} canManage={canManage} />
    </form>
  );
}

// documents.rules — required[] + paper_not_allowed[] là danh sách
// doc_type (`[a-zA-Z0-9_-]{1,50}`); trống cả hai = quy tắc chưa cấu
// hình → dossier-status báo rules_configured=false.
function DocumentsRulesForm({ initial, onSave, pending, canManage }: FormProps) {
  const join = (v: unknown) => (Array.isArray(v) ? v.map(String).join(', ') : '');
  const [required, setRequired] = useState(() => join(initial.required));
  const [paperNot, setPaperNot] = useState(() => join(initial.paper_not_allowed));
  const [err, setErr] = useState('');
  const parseList = (v: string) =>
    v
      .split(/[\n,]/)
      .map((x) => x.trim())
      .filter(Boolean);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const req = parseList(required);
        const notAllowed = parseList(paperNot);
        const bad = [...req, ...notAllowed].find((x) => !/^[a-zA-Z0-9_-]{1,50}$/.test(x));
        if (bad) {
          setErr(`Mã loại giấy tờ không hợp lệ: "${bad}" — chỉ dùng chữ cái không dấu, số, gạch dưới hoặc gạch ngang (tối đa 50 ký tự).`);
          return;
        }
        setErr('');
        onSave({ required: req, paper_not_allowed: notAllowed });
      }}
    >
      <Field
        label="Loại giấy tờ bắt buộc (mỗi dòng một mã, hoặc ngăn cách bằng dấu phẩy)"
        hint="Ví dụ: cccd, giay_kham_sk, anh_the — để trống nếu chưa áp dụng kiểm tra tự động."
      >
        <Input
          value={required}
          onChange={(e) => setRequired(e.target.value)}
          disabled={!canManage}
          placeholder="cccd, giay_kham_sk"
        />
      </Field>
      <Field
        label="Loại giấy tờ bắt buộc có tệp điện tử (không tính bản giấy)"
        hint="Những loại giấy tờ bắt buộc phải tải tệp đính kèm lên hệ thống."
      >
        <Input
          value={paperNot}
          onChange={(e) => setPaperNot(e.target.value)}
          disabled={!canManage}
        />
      </Field>
      <FormFooter err={err} pending={pending} canManage={canManage} />
    </form>
  );
}

// quality.targets — mục tiêu chất lượng (tỷ lệ 0–1 + ngưỡng 1–5);
// trường trống = chưa xác nhận → dashboard hiển thị thay vì tự
// đặt ngưỡng. Lưu toàn bộ payload kể cả field rỗng bỏ qua.
function QualityTargetsForm({ initial, onSave, pending, canManage }: FormProps) {
  const [first, setFirst] = useState(
    initial.first_attempt_pass_target === undefined
      ? ''
      : String(Number(initial.first_attempt_pass_target) * 100),
  );
  const [sat, setSat] = useState(
    initial.satisfaction_target === undefined
      ? ''
      : String(Number(initial.satisfaction_target) * 100),
  );
  const [th, setTh] = useState(
    initial.satisfied_threshold === undefined
      ? ''
      : String(initial.satisfied_threshold),
  );
  const [err, setErr] = useState('');
  const pct = (v: string): number | undefined =>
    v.trim() === '' ? undefined : Number(v) / 100;
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const f = pct(first);
        const s = pct(sat);
        const t = th.trim() === '' ? undefined : Number(th);
        if ((first.trim() && (f === undefined || f <= 0 || f > 1)) ||
          (sat.trim() && (s === undefined || s <= 0 || s > 1))) {
          setErr('Mục tiêu phải trong khoảng (0, 100]%.');
          return;
        }
        if (t !== undefined && (!Number.isInteger(t) || t < 1 || t > 5)) {
          setErr('Ngưỡng hài lòng phải là số nguyên 1–5.');
          return;
        }
        setErr('');
        onSave(
          stripEmpty({
            first_attempt_pass_target: f,
            satisfaction_target: s,
            satisfied_threshold: t,
          }),
        );
      }}
    >
      <p className="text-xs text-muted-foreground">
        Để trống một trường = chưa xác nhận — Quality Dashboard sẽ hiển thị "chưa cấu hình"
        thay vì tự suy diễn ngưỡng. Tài liệu gốc đề xuất 75% (đạt SH lần đầu) và 90% (hài
        lòng).
      </p>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Mục tiêu đạt SH lần đầu (%)">
          <Input
            type="number"
            min={0}
            max={100}
            step="0.1"
            value={first}
            onChange={(e) => setFirst(e.target.value)}
            disabled={!canManage}
            placeholder="75"
          />
        </Field>
        <Field label="Mục tiêu hài lòng (%)">
          <Input
            type="number"
            min={0}
            max={100}
            step="0.1"
            value={sat}
            onChange={(e) => setSat(e.target.value)}
            disabled={!canManage}
            placeholder="90"
          />
        </Field>
        <Field label="Ngưỡng điểm hài lòng (1–5)" hint="vd 4 = điểm ≥4 tính là hài lòng">
          <Input
            type="number"
            min={1}
            max={5}
            step="1"
            value={th}
            onChange={(e) => setTh(e.target.value)}
            disabled={!canManage}
            placeholder="4"
          />
        </Field>
      </div>
      <FormFooter err={err} pending={pending} canManage={canManage} />
    </form>
  );
}

function InstructorCodeForm({ initial, onSave, pending, canManage }: FormProps) {
  const [unit, setUnit] = useState(String(initial.unit_code ?? ''));
  const [err, setErr] = useState('');
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const v = unit.trim().toUpperCase();
        if (!v) {
          setErr('Mã đơn vị là bắt buộc — để trống thì xóa key này khỏi cấu hình.');
          return;
        }
        if (v.length > 20 || !/^[A-Z0-9\-_]+$/.test(v)) {
          setErr('Chỉ chữ hoa A–Z, số 0–9, "-" hoặc "_"; tối đa 20 ký tự.');
          return;
        }
        setErr('');
        onSave({ unit_code: v });
      }}
    >
      <p className="text-xs text-muted-foreground">
        Khi đã cấu hình, hệ thống tự sinh <b>mã giáo viên nội bộ</b> dạng
        "{'{'}đơn vị{'}'}-{'{'}năm{'}'}-{'{'}số thứ tự{'}'}" cho giáo viên mới tạo — không thay
        đổi giáo viên cũ và không thay mã giáo viên do Sở cấp (nhập tay ở hồ sơ giáo viên).
        Độ dài số thứ tự và quy tắc reset theo năm đang chờ xác nhận nghiệp vụ.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Mã đơn vị"
          required
          hint="vd: TT01 — chỉ dùng làm tiền tố mã nội bộ, không phải mã cơ sở Sở cấp"
        >
          <Input
            value={unit}
            onChange={(e) => setUnit(e.target.value.toUpperCase())}
            disabled={!canManage}
            placeholder="Chưa cấu hình"
            maxLength={20}
          />
        </Field>
      </div>
      <FormFooter err={err} pending={pending} canManage={canManage} />
    </form>
  );
}

function EkycRoadmapForm({ initial, onSave, pending, canManage }: FormProps) {
  const [deadline, setDeadline] = useState(String(initial.deadline ?? ''));
  const [source, setSource] = useState(String(initial.source ?? ''));
  const [note, setNote] = useState(String(initial.note ?? ''));
  const [err, setErr] = useState('');
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!deadline.trim()) {
          setErr('Hạn xác thực là bắt buộc — để trống thì xóa key này khỏi cấu hình.');
          return;
        }
        setErr('');
        onSave(
          stripEmpty({ deadline: deadline.trim(), source: source.trim(), note: note.trim() }),
        );
      }}
    >
      <p className="text-xs text-muted-foreground">
        Mốc hạn xác thực định danh điện tử hiển thị trên trang Quy định định danh. Chưa cấu
        hình → trang báo "chưa xác nhận" thay vì tự suy diễn ngày hạn.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Hạn xác thực" required>
          <Input
            type="date"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            disabled={!canManage}
          />
        </Field>
        <Field label="Nguồn tham chiếu" hint="vd: văn bản/quyết định — tối đa 300 ký tự">
          <Input
            value={source}
            onChange={(e) => setSource(e.target.value)}
            disabled={!canManage}
            maxLength={300}
          />
        </Field>
      </div>
      <Field label="Ghi chú" hint="tối đa 500 ký tự">
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          disabled={!canManage}
          maxLength={500}
        />
      </Field>
      <FormFooter err={err} pending={pending} canManage={canManage} />
    </form>
  );
}

// ---------- Shared bits ----------

interface FormProps {
  initial: JsonMap;
  onSave: (value: JsonMap) => void;
  pending: boolean;
  canManage: boolean;
}

function stripEmpty(v: JsonMap): JsonMap {
  return Object.fromEntries(
    Object.entries(v).filter(([, x]) => x !== '' && x !== null && x !== undefined),
  );
}

function FormFooter({
  err,
  pending,
  canManage,
}: {
  err: string;
  pending: boolean;
  canManage: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div role="alert" className="text-sm text-destructive">
        {err}
      </div>
      {canManage ? (
        <Button type="submit" disabled={pending}>
          <Save className="h-4 w-4" />
          {pending ? 'Đang lưu...' : 'Lưu cấu hình'}
        </Button>
      ) : (
        <span className="text-xs text-muted-foreground">Chế độ chỉ xem — cần quyền quản trị cài đặt</span>
      )}
    </div>
  );
}

const FORM_BY_KEY: Record<SettingKey, (p: FormProps) => React.ReactNode> = {
  'center.info': (p) => <CenterInfoForm {...p} />,
  'training.programs': (p) => <TrainingProgramsForm {...p} />,
  'fees.schedule': (p) => <FeeScheduleForm {...p} />,
  'spending.limits': (p) => <SpendingLimitsForm {...p} />,
  'alerts.config': (p) => <AlertsConfigForm {...p} />,
  'quota.config': (p) => <QuotaConfigForm {...p} />,
  'exam.config': (p) => <ExamConfigForm {...p} />,
  'documents.rules': (p) => <DocumentsRulesForm {...p} />,
  'quality.targets': (p) => <QualityTargetsForm {...p} />,
  'ekyc.roadmap': (p) => <EkycRoadmapForm {...p} />,
  'instructor.code': (p) => <InstructorCodeForm {...p} />,
};

function SettingCard({ settingKey, configured }: { settingKey: SettingKey; configured: boolean }) {
  const canManage = useAuthStore((s) => s.permissions.has('setting:manage'));
  const detail = useGetSetting(settingKey, {
    query: { enabled: configured, retry: false },
  });
  const upsert = useUpsertSetting();
  const meta = KEY_META[settingKey];

  const detailError = detail.isError ? toApiError(detail.error) : null;
  // 404 = key hợp lệ nhưng chưa cấu hình → trạng thái riêng, không phải lỗi.
  const notConfigured = !configured || detailError?.status === 404;

  const initial = useMemo<JsonMap>(() => {
    const v = detail.data?.data?.value;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as JsonMap) : {};
  }, [detail.data]);

  const save = (value: JsonMap) => {
    if (upsert.isPending) return;
    upsert.mutate(
      { key: settingKey, data: { value } },
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: ['/api/v1/settings'] });
          toast.success(`Đã lưu cấu hình ${meta.title}`);
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    );
  };

  return (
    <section className={panel}>
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            {meta.title}
            {notConfigured ? (
              <StatusBadge label="Chưa cấu hình" tone="warn" />
            ) : (
              <StatusBadge label="Đã cấu hình" tone="good" />
            )}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{meta.description}</p>
        </div>
        <code className="rounded bg-slate-100 px-2 py-1 text-xs">{settingKey}</code>
      </header>

      {configured && detail.isPending && <Loading label="Đang tải cấu hình..." />}
      {detailError && detailError.status !== 404 && (
        <div role="alert" className="flex items-center justify-between gap-3 text-sm">
          <p className="text-destructive">{getErrorMessage(detailError)}</p>
          <Button variant="outline" onClick={() => detail.refetch()}>
            Thử lại
          </Button>
        </div>
      )}
      {notConfigured && (
        <p className="mb-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          Key chưa có giá trị trên hệ thống — form bên dưới bắt đầu trống, không điền sẵn dữ liệu
          mẫu.
        </p>
      )}
      {detail.data?.data?.updated_at && (
        <p className="mb-3 text-xs text-muted-foreground">
          Cập nhật lần cuối: {fmtDateTime(detail.data.data.updated_at)}
          {detail.data.data.description ? ` — ${detail.data.data.description}` : ''}
        </p>
      )}
      {(notConfigured || detail.data) &&
        FORM_BY_KEY[settingKey]({
          initial,
          onSave: save,
          pending: upsert.isPending,
          canManage,
        })}
    </section>
  );
}

const SETTING_TAB_BY_KEY: Record<SettingKey, 'center' | 'training' | 'exam' | 'finance'> = {
  'center.info': 'center',
  'instructor.code': 'center',
  'ekyc.roadmap': 'center',
  'training.programs': 'training',
  'documents.rules': 'training',
  'quota.config': 'training',
  'exam.config': 'exam',
  'quality.targets': 'exam',
  'alerts.config': 'exam',
  'fees.schedule': 'finance',
  'spending.limits': 'finance',
};

export default function SettingsPage() {
  const list = useListSettings();
  const [tab, setTab] = useState<'center' | 'training' | 'exam' | 'finance'>('center');
  const items = list.data?.data ?? [];
  const filteredItems = items.filter(
    (info) => (SETTING_TAB_BY_KEY[info.key as SettingKey] ?? 'center') === tab,
  );
  return (
    <section className="space-y-4">
      <header className="ops-page-heading">
        <div>
          <h1 className="text-2xl font-semibold">Cài đặt hệ thống</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Quản lý các nhóm thiết lập chung của hệ thống: thông tin trung tâm, chương trình đào tạo,
            biểu phí, chỉ tiêu lưu lượng, hạn mức duyệt chi và ngưỡng cảnh báo vận hành.
          </p>
        </div>
      </header>
      {list.isPending && <Loading label="Đang tải danh sách cấu hình..." />}
      {list.isError && (
        <div role="alert" className={`${panel} flex items-center justify-between`}>
          <p className="text-sm text-destructive">{getErrorMessage(list.error)}</p>
          <Button variant="outline" onClick={() => list.refetch()}>
            Thử lại
          </Button>
        </div>
      )}
      {list.data && (
        <>
          <Tabs
            label="Nhóm cài đặt hệ thống"
            value={tab}
            onChange={setTab}
            items={[
              { value: 'center', label: 'Trung tâm & Định danh' },
              { value: 'training', label: 'Đào tạo & Hồ sơ' },
              { value: 'exam', label: 'Thi cử & Cảnh báo' },
              { value: 'finance', label: 'Biểu phí & Hạn mức' },
            ]}
          />
          <div className="space-y-4">
            {filteredItems.map((info) => (
              <SettingCard
                key={info.key}
                settingKey={info.key as SettingKey}
                configured={!!info.configured}
              />
            ))}
            {!items.length && <EmptyState title="Chưa có key cấu hình nào" />}
            {items.length > 0 && !filteredItems.length && (
              <EmptyState title="Không có mục cấu hình trong nhóm này" />
            )}
          </div>
        </>
      )}
    </section>
  );
}