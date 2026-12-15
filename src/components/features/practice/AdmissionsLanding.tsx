import {
  ArrowRight, ArrowUpRight, Building2, CarFront, ClipboardCheck, FileText,
  MapPin, Search, ShieldCheck, GraduationCap, CheckCircle2,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { appRoutes } from '@/configs/app-routes';
import { PublicSiteShell } from './PublicSiteShell';
import type { Profile } from './learner-storage';
import './admissions-landing.css';

const guest: Profile = { name: '', phone: '', kind: 'B' };
const media = import.meta.env.BASE_URL + 'practice/v16j/img/';

const programs = [
  { title: 'Đào tạo lái xe ô tô', image: 'xe-b.jpg', alt: 'Xe tập lái ô tô', icon: CarFront, description: 'Tìm chương trình đào tạo phù hợp với nhu cầu lái xe cá nhân và công việc.' },
  { title: 'Đào tạo lái xe tải', image: 'xe-c1.jpg', alt: 'Xe tải phục vụ đào tạo', icon: GraduationCap, description: 'Tìm hiểu các hạng giấy phép dành cho phương tiện vận tải và điều kiện đăng ký.' },
  { title: 'Nâng hạng giấy phép', image: 'bg/thithu.webp', alt: 'Sân đào tạo và sát hạch', icon: ShieldCheck, description: 'Lựa chọn chương trình nâng hạng theo giấy phép hiện có và điều kiện tuyển sinh.' },
];

const steps = [
  { title: 'Chọn chương trình', description: 'Chọn cơ sở ghi danh và hạng giấy phép phù hợp.', icon: MapPin },
  { title: 'Điền thông tin', description: 'Khai thông tin cá nhân và cung cấp hồ sơ theo yêu cầu.', icon: FileText },
  { title: 'Gửi hồ sơ', description: 'Kiểm tra thông tin và gửi đăng ký trực tuyến.', icon: ClipboardCheck },
  { title: 'Theo dõi kết quả', description: 'Tra cứu trạng thái và bổ sung giấy tờ khi được yêu cầu.', icon: Search },
];

const questions = [
  { question: 'Tôi có thể đăng ký học lái xe trực tuyến không?', answer: 'Có. Bạn có thể vào mục Tuyển sinh để chọn cơ sở, chương trình đào tạo và gửi hồ sơ trực tuyến.' },
  { question: 'Làm thế nào để biết hạng nào đang tuyển sinh?', answer: 'Danh mục hạng mở tuyển sinh được hiển thị theo cơ sở ghi danh trên trang đăng ký. Hãy kiểm tra danh mục hiện hành trước khi gửi hồ sơ.' },
  { question: 'Cần chuẩn bị giấy tờ gì?', answer: 'Hệ thống hiển thị danh sách giấy tờ cần thiết theo chương trình đã chọn. Bạn có thể chuẩn bị ảnh, căn cước và các giấy tờ liên quan theo hướng dẫn.' },
  { question: 'Tôi theo dõi hoặc bổ sung hồ sơ ở đâu?', answer: 'Sử dụng mục Tra cứu hồ sơ với thông tin tra cứu được cung cấp sau khi đăng ký để xem trạng thái và bổ sung hồ sơ khi có yêu cầu.' },
];

export function AdmissionsLanding() {
  const navigate = useNavigate();
  return (
    <PublicSiteShell
      activeMode="home"
      profile={guest}
      onEnterProfile={() => {}}
      onLogoutProfile={() => {}}
      onNavigateMode={() => navigate(appRoutes.home)}
      shellClassName="public-learning-home"
      mainClassName="site-main-home"
    >
      <div className="landing-page learning-editorial enrollment-landing">
        <section className="ed-hero">
          <div className="ed-hero-visual">
            <img src={media + 'bg/santap.webp'} alt="Sân đào tạo lái xe" loading="eager" />
          </div>
          <div className="ed-wrap ed-hero-grid">
            <div className="ed-hero-content">
              <p className="ed-kicker">DTLX360 · CỔNG TUYỂN SINH TRỰC TUYẾN</p>
              <h1>Vững kiến thức.<br /><em>Tự tin cầm lái.</em></h1>
              <p className="ed-lead">
                Đăng ký học lái xe trực tuyến, lựa chọn hạng giấy phép và cơ sở đào tạo phù hợp.
                Theo dõi hồ sơ tuyển sinh ngay trên DTLX360.
              </p>
              <div className="ed-hero-links">
                <Link className="ed-button ed-primary" to={appRoutes.admissions}>
                  Đăng ký học lái xe <ArrowRight size={20} />
                </Link>
                <Link className="ed-button ed-secondary" to={appRoutes.admissionsLookup}>
                  Tra cứu hồ sơ <ArrowUpRight size={18} />
                </Link>
              </div>
            </div>
          </div>
        </section>

        <div className="ed-wrap enrollment-benefits">
          {[
            { icon: Building2, title: 'Chọn cơ sở phù hợp', text: 'Thông tin cơ sở và chương trình' },
            { icon: FileText, title: 'Đăng ký trực tuyến', text: 'Gửi thông tin và giấy tờ ghi danh' },
            { icon: Search, title: 'Theo dõi hồ sơ', text: 'Tra cứu và bổ sung khi cần' },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title}><span className="enrollment-icon"><Icon size={24} /></span><div><strong>{title}</strong><p>{text}</p></div></div>
          ))}
        </div>

        <section className="ed-wrap ed-section enrollment-about" aria-labelledby="enrollment-about-title">
          <div className="enrollment-about-media">
            <img src={media + 'bg/lythuyet.webp'} alt="Toàn cảnh sân đào tạo lái xe" loading="lazy" />
            <span>Hình ảnh cơ sở đào tạo</span>
          </div>
          <div className="enrollment-copy">
            <p className="ed-kicker">GIỚI THIỆU DTLX360</p>
            <h2 id="enrollment-about-title">Bắt đầu hành trình cầm lái.</h2>
            <p>DTLX360 kết nối người có nhu cầu học lái xe với thông tin tuyển sinh, chương trình đào tạo và các cơ sở ghi danh trên cùng một nền tảng.</p>
            <p>Từ lựa chọn hạng giấy phép đến nộp hồ sơ, bạn có thể chủ động chuẩn bị các bước cần thiết trước khi tham gia đào tạo.</p>
            <ul className="enrollment-checks">
              {['Thông tin tuyển sinh theo từng cơ sở', 'Hướng dẫn chuẩn bị hồ sơ đăng ký', 'Tra cứu và theo dõi quá trình tiếp nhận'].map((text) => <li key={text}><CheckCircle2 size={19} />{text}</li>)}
            </ul>
            <Link className="ed-link" to={appRoutes.admissions}>Xem thông tin tuyển sinh <ArrowRight size={17} /></Link>
          </div>
        </section>

        <section className="enrollment-program-band" aria-labelledby="enrollment-program-title">
          <div className="ed-wrap ed-section">
            <div className="ed-section-heading">
              <div><p className="ed-kicker">CHƯƠNG TRÌNH ĐÀO TẠO</p><h2 id="enrollment-program-title">Lựa chọn phù hợp với bạn.</h2><p>Kiểm tra hạng đang mở tuyển sinh tại cơ sở bạn muốn ghi danh.</p></div>
              <Link className="ed-link" to={appRoutes.admissions}>Xem danh mục tuyển sinh <ArrowUpRight size={18} /></Link>
            </div>
            <div className="enrollment-program-grid">
              {programs.map(({ title, image, alt, icon: Icon, description }) => (
                <article className="enrollment-program" key={title}>
                  <img src={media + image} alt={alt} loading="lazy" />
                  <div><Icon size={23} /><h3>{title}</h3><p>{description}</p><Link className="ed-link" to={appRoutes.admissions}>Thông tin đăng ký <ArrowRight size={16} /></Link></div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="ed-wrap ed-section enrollment-process" aria-labelledby="enrollment-process-title">
          <div className="ed-section-heading">
            <div><p className="ed-kicker">QUY TRÌNH TUYỂN SINH</p><h2 id="enrollment-process-title">Đăng ký trong 4 bước.</h2><p>Chuẩn bị hồ sơ và theo dõi thông tin mà không cần qua nhiều trang khác nhau.</p></div>
          </div>
          <ol className="enrollment-steps">
            {steps.map(({ title, description, icon: Icon }, index) => (
              <li key={title}><div className="enrollment-step-top"><span className="enrollment-icon"><Icon size={24} /></span><span>0{index + 1}</span></div><h3>{title}</h3><p>{description}</p></li>
            ))}
          </ol>
          <Link className="ed-button ed-primary" to={appRoutes.admissions}>Bắt đầu đăng ký <ArrowRight size={18} /></Link>
        </section>

        <section className="enrollment-facilities" aria-labelledby="enrollment-facilities-title">
          <div className="ed-wrap ed-section enrollment-facility-layout">
            <div className="enrollment-copy">
              <p className="ed-kicker">CƠ SỞ VẬT CHẤT</p>
              <h2 id="enrollment-facilities-title">Không gian đào tạo lái xe.</h2>
              <p>Hình ảnh sân tập, khu vực sát hạch và phương tiện phục vụ đào tạo. Xem thông tin cơ sở ghi danh và chương trình tuyển sinh trước khi lựa chọn.</p>
              <Link className="ed-button ed-primary" to={appRoutes.admissions}>Tìm cơ sở ghi danh <ArrowRight size={18} /></Link>
            </div>
            <div className="enrollment-gallery">
              <img src={media + 'bg/santap.webp'} alt="Toàn cảnh khu vực sân tập" loading="lazy" />
              <img src={media + 'bg/thuchanh.webp'} alt="Khu vực đào tạo lái xe" loading="lazy" />
              <img src={media + 'xe-b.jpg'} alt="Phương tiện đào tạo ô tô" loading="lazy" />
            </div>
          </div>
        </section>

        <section className="ed-wrap ed-section enrollment-faq" aria-labelledby="enrollment-faq-title">
          <div className="enrollment-copy"><p className="ed-kicker">HỖ TRỢ TUYỂN SINH</p><h2 id="enrollment-faq-title">Câu hỏi thường gặp.</h2><p>Những thông tin cần biết trước khi gửi hồ sơ đăng ký học lái xe.</p><Link className="ed-link" to={appRoutes.admissions}>Xem trang tuyển sinh <ArrowUpRight size={17} /></Link></div>
          <div className="enrollment-faq-list">{questions.map(({ question, answer }) => <details key={question}><summary>{question}<span aria-hidden="true">+</span></summary><p>{answer}</p></details>)}</div>
        </section>

        <section className="enrollment-final-band">
          <div className="ed-wrap enrollment-final">
            <div><p className="ed-kicker">SẴN SÀNG GHI DANH</p><h2>Hành trình của bạn bắt đầu tại đây.</h2><p>Đăng ký học lái xe hoặc kiểm tra hồ sơ đã gửi trên DTLX360.</p></div>
            <div className="enrollment-final-links"><Link className="ed-button ed-primary" to={appRoutes.admissions}>Đăng ký học lái xe <ArrowRight size={18} /></Link><Link className="ed-button ed-secondary" to={appRoutes.admissionsLookup}>Tra cứu hồ sơ <Search size={18} /></Link></div>
          </div>
        </section>
      </div>
    </PublicSiteShell>
  );
}