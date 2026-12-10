import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Tabs } from '@/components/ui/premium-controls';
import { EmptyState, Loading } from '@/components/shared/Feedback';
import { getErrorMessage } from '@/utils/error';
import { useListSettings } from '@/api/endpoints/settings/settings';
import { type SettingKey } from '@/api/models';
import { panel, SETTING_TAB_BY_KEY } from '@/components/features/admin/settings/settings-meta';
import { SettingCard } from '@/components/features/admin/settings/SettingCard';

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
