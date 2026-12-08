import type { ReactNode } from 'react';
import type { WorkflowLink } from '@/auth/role-workspaces';

interface Props {
  label: string;
  purpose: string;
  steps: readonly WorkflowLink[];
  notice: string;
  renderAction: (item: WorkflowLink) => ReactNode;
}

/** Presentation only; the caller owns navigation and authorization. */
export default function RoleWorkflowView({ label, purpose, steps, notice, renderAction }: Props) {
  return (
    <section className="space-y-5">
      <header className="ops-page-heading">
        <div>
          <p className="ops-eyebrow">KHÔNG GIAN LÀM VIỆC</p>
          <h1>{label}</h1>
          <p>{purpose}</p>
        </div>
      </header>
      <div className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">{notice}</div>
      <div className="ops-section-label">
        <h2>Quy trình xử lý</h2>
        <span>{steps.length} bước công việc</span>
      </div>
      <div className="ops-workflow-grid">
        {steps.map((item, index) => (
          <article key={item.page + ':' + index} className="ops-workflow-step">
            <span className="ops-workflow-index">{String(index + 1).padStart(2, '0')}</span>
            <div className="min-w-0">
              <h2>{item.title}</h2>
              <p>{item.handoff}</p>
            </div>
            <div className="ops-workflow-action">{renderAction(item)}</div>
          </article>
        ))}
      </div>
    </section>
  );
}
