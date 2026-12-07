import { useMemo, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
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
      'Giờ lý thuyết, giờ cabin, km DAT và điều kiện đạt theo hạng — snapshot vào khóa học khi tạo.',
  },
  'fees.schedule': {
    title: 'Biểu phí',
    description: 'Các khoản phí/lệ phí (EXAM_FEE, SUBMISSION...) — dùng cho phiếu thu.',
  },
  'spending.limits': {
    title: 'Hạn mức duyệt chi',
    description: 'Số tiền tối đa mỗi vai trò được tự duyệt; vượt ngưỡng phải trình cấp trên.',
  },
  'alerts.config': {
    title: 'Ngưỡng cảnh báo',
    description: 'Số ngày cảnh báo giấy tờ xe/chứng chỉ GV, chu kỳ khám SK, ngưỡng tiền mặt.',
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
      </div>
      <FormFooter err={err} pending={pending} canManage={canManage} />
    </form>
  );
}

interface ProgramRow {
  cls: string;
  theory_hours: number;
  cabin_hours: number;
  dat_km: number;
  passing_score: number;
}

function TrainingProgramsForm({ initial, onSave, pending, canManage }: FormProps) {
  const [rows, setRows] = useState<ProgramRow[]>(() =>
    Object.entries(initial).map(([cls, raw]) => {
      const p = (raw ?? {}) as JsonMap;
      return {
        cls,
        theory_hours: num(p.theory_hours),
        cabin_hours: num(p.cabin_hours),
        dat_km: num(p.dat_km),
        passing_score: num(p.passing_score),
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
          filled.map((r) => [
            r.cls.trim().toUpperCase(),
            {
              theory_hours: num(r.theory_hours),
              cabin_hours: num(r.cabin_hours),
              dat_km: num(r.dat_km),
              passing_score: num(r.passing_score),
            },
          ]),
        );
        setErr('');
        onSave(value);
      }}
    >
      {rows.map((r, i) => (
        <div
          key={i}
          className="grid grid-cols-2 items-end gap-3 rounded-md border p-3 sm:grid-cols-6"
        >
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
      ))}
      {canManage && (
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            setRows((rs) => [
              ...rs,
              { cls: '', theory_hours: 0, cabin_hours: 0, dat_km: 0, passing_score: 0 },
            ])
          }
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
                  {ROLE_LABELS[x]} ({x})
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
      </div>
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
        <span className="text-xs text-muted-foreground">Chỉ xem — cần quyền setting:manage</span>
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

export default function SettingsPage() {
  const list = useListSettings();
  return (
    <section>
      <header className="ops-page-heading">
        <div>
          <h1 className="text-2xl font-semibold">Cài đặt hệ thống</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            5 nhóm cấu hình typed (settings JSONB) — lưu qua PUT /api/v1/settings/&#123;key&#125;.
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
        <div className="space-y-4">
          {(list.data.data ?? []).map((info) => (
            <SettingCard
              key={info.key}
              settingKey={info.key as SettingKey}
              configured={!!info.configured}
            />
          ))}
          {!list.data.data?.length && <EmptyState title="Chưa có key cấu hình nào" />}
        </div>
      )}
    </section>
  );
}
