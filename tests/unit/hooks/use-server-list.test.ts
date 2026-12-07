import { describe, expect, it } from 'vitest';
import { buildListParams, nextSort } from '@/hooks/use-server-list';

describe('buildListParams', () => {
  it('always includes page/per_page and omits empty search/sort', () => {
    const params = buildListParams({
      page: 2,
      perPage: 25,
      search: '',
      order: 'asc',
      filters: {},
    });
    expect(params).toEqual({ page: 2, per_page: 25 });
  });

  it('passes search, sort/order and filters through to the API shape', () => {
    const params = buildListParams({
      page: 1,
      perPage: 10,
      search: 'nguyen',
      sort: 'code',
      order: 'desc',
      filters: { status: 'ACTIVE', is_active: true },
    });
    expect(params).toEqual({
      page: 1,
      per_page: 10,
      search: 'nguyen',
      sort: 'code',
      order: 'desc',
      status: 'ACTIVE',
      is_active: true,
    });
  });

  it('forwards undefined filter values so they serialize empty (cleared filter)', () => {
    const params = buildListParams({
      page: 1,
      perPage: 10,
      search: '',
      order: 'asc',
      filters: { status: undefined, role: 'DIRECTOR' },
    });
    expect(params.role).toBe('DIRECTOR');
    expect('status' in params).toBe(true);
    expect(params.status).toBeUndefined();
  });
});

describe('nextSort', () => {
  it('cycles asc → desc → cleared for the same key', () => {
    expect(nextSort(undefined, 'asc', 'code')).toEqual({ sort: 'code', order: 'asc' });
    expect(nextSort('code', 'asc', 'code')).toEqual({ sort: 'code', order: 'desc' });
    expect(nextSort('code', 'desc', 'code')).toEqual({ order: 'asc' });
  });

  it('switching columns restarts at asc', () => {
    expect(nextSort('code', 'desc', 'full_name')).toEqual({ sort: 'full_name', order: 'asc' });
  });
});