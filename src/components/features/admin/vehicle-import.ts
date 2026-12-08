import type { VehicleImportReport } from '@/api/models';

/** Import is explicitly all-valid before the user confirms; never infer a clean preview from missing counts. */
export function canConfirmVehicleImport(
  report: VehicleImportReport | null,
  confirmed: boolean,
): boolean {
  return (
    !!report &&
    !confirmed &&
    Number.isInteger(report.valid_count) &&
    (report.valid_count ?? 0) > 0 &&
    report.invalid_count === 0 &&
    !report.errors?.length
  );
}
