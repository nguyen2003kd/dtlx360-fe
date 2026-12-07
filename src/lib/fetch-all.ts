import type { PageMeta } from '@/api/models';

/**
 * Trần an toàn cho thao tác "toàn bộ kết quả lọc" — HDSD §20.2
 * yêu cầu sao chép/in toàn bộ kết quả chứ không chỉ trang hiện
 * tại, nhưng không được tải vô hạn dữ liệu về trình duyệt.
 */
export const FETCH_ALL_LIMIT = 2000;
const PAGE_SIZE = 100; // PerPageParamParameter max = 100

interface ListPage<T> {
  data?: T[];
  meta?: PageMeta;
}

/**
 * Gọi list-endpoint theo trang cho tới khi hết kết quả lọc hoặc
 * chạm FETCH_ALL_LIMIT. Trả { rows, truncated } — caller PHẢI
 * báo cho người dùng khi truncated=true.
 */
export async function fetchAllFiltered<T>(
  fetchPage: (params: { page: number; per_page: number }) => Promise<ListPage<T>>,
  limit = FETCH_ALL_LIMIT,
): Promise<{ rows: T[]; truncated: boolean }> {
  const rows: T[] = [];
  let page = 1;
  for (;;) {
    const res = await fetchPage({ page, per_page: PAGE_SIZE });
    const batch = res.data ?? [];
    rows.push(...batch);
    const total = res.meta?.total;
    const totalPages = res.meta?.total_pages;
    const done =
      rows.length >= limit ||
      batch.length < PAGE_SIZE ||
      (total !== undefined && rows.length >= total) ||
      (totalPages !== undefined && page >= totalPages);
    if (done) break;
    page += 1;
  }
  return { rows: rows.slice(0, limit), truncated: rows.length > limit };
}
