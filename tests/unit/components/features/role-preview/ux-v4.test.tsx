import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { sanitizeTablePreferences } from '@/components/shared/table-preferences';
import { ContextToolbar, TableTools } from '@/components/shared/TableTools';
import { monthCells } from '@/components/ui/calendar-utils';
import { CalendarDatePicker } from '@/components/ui/calendar-date-picker';
import {
  beginActionProgress,
  endActionProgress,
  getActiveActionCount,
  subscribeActionProgress,
} from '@/lib/action-progress';
describe('DTLX360 UI UX V4', () => {
  it('sanitizes stale columns, protects actions and rejects invalid layout or size', () => {
    const result = sanitizeTablePreferences(
      {
        hidden: ['license', 'actions', 'invalid', 'license'],
        layout: 'cards',
        pageSize: 500,
        sorting: [
          { id: 'bad', desc: true },
          { id: 'name', desc: false },
        ],
        query: 'PRIVATE',
      },
      ['name', 'license', 'actions'],
    );
    expect(result.hidden).toEqual(['license']);
    expect(result.layout).toBe('cards');
    expect(result.pageSize).toBeUndefined();
    expect(result.sorting).toEqual([{ id: 'name', desc: false }]);
    expect(result).not.toHaveProperty('query');
  });
  it('prevents hiding every data column', () => {
    expect(sanitizeTablePreferences({ hidden: ['a', 'b'] }, ['a', 'b']).hidden).toEqual([]);
  });
  it('validates malformed storage without throwing', () => {
    expect(sanitizeTablePreferences({ hidden: 22, sorting: [null, 3, {}] }, ['a']).hidden).toEqual(
      [],
    );
  });
  it('renders a real filter trigger and contextual clear action', () => {
    const html = renderToStaticMarkup(
      <>
        <TableTools
          columns={[{ id: 'name', label: 'Tên' }]}
          preferences={{ hidden: [], layout: 'auto' }}
          onChange={() => {}}
          onReset={() => {}}
        />
        <ContextToolbar onClear={() => {}}>Xem hồ sơ</ContextToolbar>
      </>,
    );
    expect(html).toContain('Bộ lọc và hiển thị');
    expect(html).toContain('Bỏ chọn');
    expect(html).toContain('Xem hồ sơ');
  });
  it('uses ISO dates and handles leap years and month start', () => {
    expect(monthCells(2024, 1).filter(Boolean)).toHaveLength(29);
    expect(monthCells(2026, 1).filter(Boolean)).toHaveLength(28);
    expect(monthCells(2026, 11)).toContain('2026-12-31');
  });
  it('preserves native date input constraints for API payloads', () => {
    const html = renderToStaticMarkup(
      <CalendarDatePicker
        name="date"
        value="2026-12-07"
        min="2026-12-01"
        max="2026-12-31"
        onValueChange={() => {}}
        required
      />,
    );
    expect(html).toContain('type="date"');
    expect(html).toContain('value="2026-12-07"');
    expect(html).toContain('min="2026-12-01"');
    expect(html).toContain('required=""');
  });
  it('tracks concurrent actions and clears each token exactly once', () => {
    const values: number[] = [];
    const unsubscribe = subscribeActionProgress(() => values.push(getActiveActionCount()));
    const a = beginActionProgress(),
      b = beginActionProgress();
    endActionProgress(a);
    endActionProgress(a);
    endActionProgress(b);
    unsubscribe();
    expect(values).toEqual([1, 2, 1, 0]);
    expect(getActiveActionCount()).toBe(0);
  });
});
