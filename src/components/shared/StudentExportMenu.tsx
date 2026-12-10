import { useState } from 'react';
import { FileSpreadsheet, FolderArchive } from 'lucide-react';
import { toast } from 'sonner';
import { Dropdown } from '@/components/ui/premium-controls';
import type { ExportBundleMode } from '@/api/student-exports';
import { getErrorMessage } from '@/utils/error';

export function StudentExportMenu({
  label = 'Xuất Excel',
  onExport,
}: {
  label?: string;
  onExport: (bundle: ExportBundleMode) => Promise<void>;
}) {
  const [exporting, setExporting] = useState<ExportBundleMode | null>(null);

  const triggerExport = async (bundle: ExportBundleMode) => {
    if (exporting) return;
    setExporting(bundle);
    try {
      await onExport(bundle);
      toast.success(
        bundle === 'zip'
          ? 'Đã xuất gói Excel kèm thư mục ảnh gốc (.zip)'
          : 'Đã xuất tệp Excel (.xlsx) kèm ảnh nhúng và link tải',
      );
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setExporting(null);
    }
  };

  return (
    <Dropdown
      label={exporting ? 'Đang xuất dữ liệu...' : label}
      items={[
        {
          label: 'Tệp Excel (.xlsx) — Nhúng ảnh & Link tải',
          icon: <FileSpreadsheet size={16} />,
          disabled: Boolean(exporting),
          onSelect: () => void triggerExport('xlsx'),
        },
        {
          label: 'Gói Excel + Thư mục ảnh (.zip) — Import offline',
          icon: <FolderArchive size={16} />,
          disabled: Boolean(exporting),
          onSelect: () => void triggerExport('zip'),
        },
      ]}
    />
  );
}
