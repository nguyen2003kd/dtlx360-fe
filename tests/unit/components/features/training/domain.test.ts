import { describe, it, expect } from 'vitest';
import {
  allocate,
  EMPTY_RECORDS,
  investorPoints,
  trainingReady,
  addMonths,
  type Records,
} from '@/components/features/training/domain';
describe('training rules from legacy prototype', () => {
  const records: Records = {
    ...EMPTY_RECORDS,
    investors: [
      { id: 'i1', values: { name: 'I1', carry: '0' } },
      { id: 'i2', values: { name: 'I2', carry: '0' } },
    ],
    vehicles: [
      { id: 'v1', values: { investor: 'i1', permitExpiry: '2027-01-01' } },
      { id: 'v2', values: { investor: 'i2', permitExpiry: '2025-12-31' } },
    ],
    teachers: [
      { id: 't1', values: { vehicle: 'v1', kind: 'Thực hành', status: 'Đang dạy', hang: 'B' } },
      { id: 't2', values: { vehicle: 'v2', kind: 'Thực hành', status: 'Đang dạy', hang: 'B' } },
      { id: 't3', values: { vehicle: 'v1', kind: 'Lý thuyết', status: 'Đang dạy', hang: 'B' } },
    ],
  };
  it('excludes expired vehicles and theory-only teachers', () => {
    expect(investorPoints(records, 'i1', '2026-12-03')).toBe(5);
    expect(investorPoints(records, 'i2', '2026-12-03')).toBe(0);
  });
  it('assigns all available seats to eligible investors only', () =>
    expect(
      allocate(records, { id: 'c', values: { capacity: '9' } }, '2026-12-03').map((r) => r.granted),
    ).toEqual([9, 0]));
  it('checks all training requirements', () => {
    const c = { id: 'c', values: { hang: 'B' } };
    const s = { id: 's', values: { lt: '152', cabin: '2', km: '810', night: '3', automatic: '3' } };
    expect(trainingReady(s, c)).toBe(false);
    expect(trainingReady({ ...s, values: { ...s.values, automatic: '4' } }, c)).toBe(true);
  });
  it('clamps month-end dates', () => expect(addMonths('2024-02-29', 12)).toBe('2025-02-28'));
});
