import { ArrowRight } from 'lucide-react';
export function PipelineOverview({
  title,
  labels,
  counts,
}: {
  title: string;
  labels: readonly string[];
  counts?: Record<string, number | undefined>;
}) {
  const values = labels.map((_, index) => counts?.[String(index + 1)]);
  const max = Math.max(1, ...values.map((v) => v ?? 0));
  return (
    <section className="ops-pipeline">
      <header>
        <div>
          <h2>{title}</h2>
          <p>{counts ? 'Số hồ sơ theo bước hiện tại' : 'Chưa có dữ liệu thống kê trong Preview'}</p>
        </div>
        <span>{labels.length} bước</span>
      </header>
      <ol className="ops-pipeline-list">
        {labels.map((label, index) => {
          const count = values[index];
          return (
            <li key={label}>
              <span className="ops-pipeline-index">{String(index + 1).padStart(2, '0')}</span>
              <div className="ops-pipeline-label">
                <span>{label}</span>
                <div
                  className="ops-pipeline-track"
                  role={count === undefined ? undefined : 'progressbar'}
                  aria-label={count === undefined ? undefined : label}
                  aria-valuemin={count === undefined ? undefined : 0}
                  aria-valuemax={count === undefined ? undefined : max}
                  aria-valuenow={count}
                >
                  <i style={{ width: (count === undefined ? 0 : (count / max) * 100) + '%' }} />
                </div>
              </div>
              <strong>{count ?? '—'}</strong>
              {index < labels.length - 1 && (
                <ArrowRight className="ops-pipeline-arrow" size={14} aria-hidden="true" />
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
