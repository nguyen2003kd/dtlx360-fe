/**
 * Shared print layout — HDSD "In" trên các trang danh sách/biểu mẫu.
 * Render HTML vào #dtlx-print-host ẩn, chờ ảnh tải xong rồi gọi
 * window.print() — sidebar/header ẩn nhờ body>*:not(#host).
 * Print preview = hộp thoại in của trình duyệt.
 */

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function preloadImages(host: HTMLElement) {
  const imgs = Array.from(host.querySelectorAll('img'));
  await Promise.all(
    imgs.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete) {
            resolve();
            return;
          }
          img.onload = () => resolve();
          img.onerror = () => resolve();
        }),
    ),
  );
}

/** In 1+ trang `.print-page` (page-break giữa các trang, trang cuối không break). */
export async function printPages(html: string) {
  const host = document.createElement('div');
  host.id = 'dtlx-print-host';
  host.innerHTML = html;
  const style = document.createElement('style');
  style.textContent = [
    '#dtlx-print-host{display:none}',
    '@media print{body>*:not(#dtlx-print-host){display:none!important}',
    '#dtlx-print-host{display:block!important}}',
    '.print-page{page-break-after:always;padding:24px;font-family:sans-serif}',
    '.print-page:last-child{page-break-after:auto}',
    '.print-table{border-collapse:collapse;width:100%;font-size:12px}',
    '.print-table th,.print-table td{border:1px solid #999;padding:4px 8px;text-align:left;vertical-align:top}',
    '.print-table th{background:#eee}',
    '.print-meta{color:#555;font-size:12px;margin:0 0 12px}',
  ].join('\n');
  document.body.appendChild(style);
  document.body.appendChild(host);
  await preloadImages(host);
  window.print();
  document.body.removeChild(host);
  document.body.removeChild(style);
}

export interface PrintTableOptions {
  /** Tiêu đề đầu trang. */
  title: string;
  /** Dòng phụ (đơn vị, ngày lọc, phạm vi dữ liệu…). */
  subtitle?: string;
  headers: readonly string[];
  rows: readonly (string | number | null | undefined)[][];
  /** Nhãn "bản in nội bộ" — chỉ nhét khi phôi chưa xác nhận. */
  draftNote?: string;
}

/**
 * In danh sách dạng bảng — một trang in, bảng tự ngắt trang theo
 * trình duyệt (thead lặp lại trên mỗi trang in).
 */
export function printTableHtml(o: PrintTableOptions): string {
  const head = o.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
  const body = o.rows
    .map(
      (r) =>
        '<tr>' +
        r
          .map((c) => `<td>${escapeHtml(c === null || c === undefined ? '' : String(c))}</td>`)
          .join('') +
        '</tr>',
    )
    .join('');
  const draft = o.draftNote
    ? `<p class="print-meta"><i>${escapeHtml(o.draftNote)}</i></p>`
    : '';
  const sub = o.subtitle ? `<p class="print-meta">${escapeHtml(o.subtitle)}</p>` : '';
  return `<div class="print-page">
  <h2 style="margin:0 0 4px;font-size:18px">${escapeHtml(o.title)}</h2>
  ${sub}${draft}
  <table class="print-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
</div>`;
}

/** Dữ liệu thẻ học viên đi đường trường — map từ CertPrintView. */
export interface StudentCardData {
  full_name?: string;
  student_code?: string;
  license_class?: string;
  cccd_number?: string | null;
}

/**
 * Thẻ học viên (HDSD §16 — "in thẻ học viên đi đường trường").
 * Luôn kèm nhãn bản in nội bộ — không giả lập mẫu thẻ chính thức,
 * không cấp số/dấu/chữ ký.
 */
export function studentCardPageHtml(d: StudentCardData, photoUrl?: string): string {
  const img = photoUrl
    ? `<img src="${escapeHtml(photoUrl)}" style="width:90px;height:120px;object-fit:cover;border:1px solid #ccc" alt=""/>`
    : `<div style="width:90px;height:120px;border:1px dashed #999;display:flex;align-items:center;justify-content:center;color:#999;font-size:10px">Chưa có ảnh</div>`;
  return `<div class="print-page">
  <p style="margin:0 0 12px;color:#666">Bản in nội bộ — chưa phải mẫu thẻ học viên chính thức</p>
  <div style="display:flex;gap:16px;border:1px solid #999;padding:16px;width:340px">
    ${img}
    <div style="font-size:14px;line-height:1.7">
      <div><b>${escapeHtml(d.full_name ?? '')}</b></div>
      <div>Mã HV: ${escapeHtml(d.student_code ?? '')}</div>
      <div>Hạng: ${escapeHtml(d.license_class ?? '—')}</div>
      <div>CCCD: ${escapeHtml(d.cccd_number ?? '—')}</div>
    </div>
  </div>
</div>`;
}
