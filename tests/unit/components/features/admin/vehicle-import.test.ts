import { describe, expect, it } from 'vitest';
import { canConfirmVehicleImport } from '@/components/features/admin/vehicle-import';

describe('vehicle import confirmation', () => {
  it('requires a successful, nonempty preview with explicit zero invalid rows', () => {
    expect(canConfirmVehicleImport({ valid_count: 3, invalid_count: 0 }, false)).toBe(true);
    expect(canConfirmVehicleImport(null, false)).toBe(false);
    expect(canConfirmVehicleImport({ valid_count: 3 }, false)).toBe(false);
    expect(canConfirmVehicleImport({ valid_count: 0, invalid_count: 0 }, false)).toBe(false);
  });
  it('rejects preview errors even with positive valid rows', () => {
    expect(canConfirmVehicleImport({ valid_count: 3, invalid_count: 1 }, false)).toBe(false);
    expect(
      canConfirmVehicleImport(
        { valid_count: 3, invalid_count: 0, errors: [{ row: 2, message: 'Invalid' }] },
        false,
      ),
    ).toBe(false);
  });
  it('rejects nonintegral counts and already confirmed uploads', () => {
    expect(canConfirmVehicleImport({ valid_count: 1.5, invalid_count: 0 }, false)).toBe(false);
    expect(canConfirmVehicleImport({ valid_count: 3, invalid_count: 0 }, true)).toBe(false);
  });
});
