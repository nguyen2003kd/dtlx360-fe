import { Database, ShieldCheck, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
export default function DashboardPage() {
  return (
    <section className="ops-dashboard">
      <header className="ops-page-heading">
        <div>
          <h1>Tổng quan điều hành</h1>
          <p>Quản lý trung tâm đào tạo lái xe DTLX360.</p>
        </div>
      </header>
      <section className="ops-panel">
        <header className="ops-panel-head">
          <div>
            <h2>Trạng thái hệ thống</h2>
            <p>Kết nối dữ liệu nghiệp vụ</p>
          </div>
          <ShieldCheck size={20} className="text-emerald-700" />
        </header>
        <div className="ops-empty">
          <Database size={36} />
          <strong>Chưa kết nối dữ liệu nghiệp vụ</strong>
          <p>Các chỉ số và phân hệ quản lý thực tế sẽ được hiển thị sau khi tích hợp backend.</p>
          <Link to="/preview" className="ops-panel-link mt-2">
            Mở bản xem thử độc lập <ArrowUpRight size={15} />
          </Link>
        </div>
      </section>
    </section>
  );
}
