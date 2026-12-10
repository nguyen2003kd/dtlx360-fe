import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ExamSessionsPage } from '@/components/features/admin/examination/ExamSessionsPage';
import { SessionDetail } from '@/components/features/admin/examination/SessionDetail';
import type { ExamSession } from '@/api/models';

export function GraduationResultsPage() {
  const [session, setSession] = useState<ExamSession | null>(null);
  return (
    <div className="space-y-4">
      <header className="ops-page-heading">
        <div>
          <h1>Kết quả tốt nghiệp</h1>
          <p>
            Chọn kỳ xét tốt nghiệp để nhập điểm từng môn kiểm tra, tổng hợp kết quả và chốt kỳ.
          </p>
        </div>
      </header>
      {session ? (
        <div className="space-y-3">
          <Button variant="outline" onClick={() => setSession(null)}>
            ← Chọn kỳ khác
          </Button>
          <SessionDetail session={session} />
        </div>
      ) : (
        <ExamSessionsPage type="GRADUATION" onPick={setSession} hideHeader />
      )}
    </div>
  );
}

// ============================ Báo cáo 2 ================================
