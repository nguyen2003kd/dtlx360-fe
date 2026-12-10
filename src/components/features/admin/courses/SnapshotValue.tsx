

export function SnapshotValue({ value }: { value: unknown }) {
  if (value === undefined || value === null)
    return <span className="text-xs text-amber-700">Chưa cấu hình</span>;
  return <span className="font-medium">{String(value)}</span>;
}
