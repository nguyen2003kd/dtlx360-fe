import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { appRoutes } from '@/configs/app-routes';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Bookmark,
  CarFront,
  ChevronRight,
  CircleAlert,
  ClipboardList,
  Flag,
  Gauge,
  HeartHandshake,
  IdCard,
  LibraryBig,
  Lightbulb,
  RotateCcw,
  Route,
  TrafficCone,
  Wrench,
} from 'lucide-react';
import { TOPICS, type Question } from './domain';
import { LICENSES, type License } from './v16j-domain';

type Props = {
  bank: Question[];
  loading: boolean;
  answers: Record<number, number>;
  saved: number;
  answered: number;
  correct: number;
  passed: number;
  attempts: number;
  percent: number;
  kind: License;
  onKindChange: (kind: License) => void;
  onStudy: (topic?: string, filter?: string) => void;
  onContinue: () => void;
  onExam: () => void;
  onHistory: () => void;
  onPractical: () => void;
  onSubjects: () => void;
  onTips: () => void;
  onLicenses: () => void;
  uploadControl: ReactNode;
};
const media = import.meta.env.BASE_URL + 'practice/v16j/img/';
const topicIcons = [Route, HeartHandshake, Gauge, Wrench, TrafficCone, CarFront];

export function LearningHome({
  bank,
  loading,
  answers,
  saved,
  answered,
  correct,
  passed,
  attempts,
  percent,
  kind,
  onKindChange,
  onStudy,
  onContinue,
  onExam,
  onHistory,
  onPractical,
  onSubjects,
  onTips,
  onLicenses,
  uploadControl,
}: Props) {
  const critical = bank.filter((q) => q.l === 1).length;
  const shortcuts = [
    {
      title: 'Câu điểm liệt',
      value: critical + ' câu',
      icon: Flag,
      action: () => onStudy('all', 'critical'),
    },
    {
      title: 'Câu làm sai',
      value: answered - correct + ' câu',
      icon: RotateCcw,
      action: () => onStudy('all', 'wrong'),
    },
    {
      title: 'Câu đã lưu',
      value: saved + ' câu',
      icon: Bookmark,
      action: () => onStudy('all', 'saved'),
    },
  ];
  const paths = [
    {
      title: 'Ôn lý thuyết',
      description: 'Học theo 6 chủ đề, xem đáp án và giải thích từng câu.',
      icon: BookOpen,
      image: 'bg/lythuyet.webp',
      detail: '600 câu hỏi',
      action: () => onStudy(),
      cta: 'Ôn câu hỏi',
    },
    {
      title: 'Thi thử sát hạch',
      description: 'Đề cố định và ngẫu nhiên theo hạng bằng, chấm điểm khi nộp bài.',
      icon: ClipboardList,
      image: 'bg/thithu.webp',
      detail: 'Đề cố định & ngẫu nhiên',
      action: onExam,
      cta: 'Chọn đề thi',
    },
    {
      title: 'Học thực hành',
      description: 'Video, sa hình, kỹ năng lái xe trên đường và tự kiểm tra.',
      icon: Route,
      image: 'bg/thuchanh.webp',
      detail: 'Sa hình & đường trường',
      action: onPractical,
      cta: 'Xem bài thực hành',
    },
  ];
  return (
    <div className="landing-page learning-editorial">
      <section className="ed-hero">
        <div className="ed-hero-visual">
          <img
            src={media + 'bg/santap.webp'}
            alt="Sân tập lái xe trong tài liệu đào tạo"
            loading="eager"
          />
        </div>
        <div className="ed-wrap ed-hero-grid">
          <div className="ed-hero-content">
            <h1>
              Vững kiến thức.
              <br />
              <em>Tự tin cầm lái.</em>
            </h1>
            <p className="ed-lead">
              Chủ động ôn thi giấy phép lái xe với 600 câu hỏi lý thuyết, 60 câu điểm liệt, đề thi
              thử theo hạng GPLX và hướng dẫn sa hình, đường trường.
            </p>
            <div className="ed-hero-links">
              <button className="ed-button ed-primary" onClick={onContinue}>
                {answered ? 'Tiếp tục học' : 'Bắt đầu ôn tập'}
                <ArrowRight size={20} />
              </button>
              <button className="ed-button ed-secondary" onClick={onExam}>
                Thi thử GPLX
                <ArrowUpRight size={18} />
              </button>
              <Link className="ed-button ed-secondary" to={appRoutes.admissions}>
                Đăng ký học lái xe
                <ArrowUpRight size={18} />
              </Link>
            </div>
          </div>
          <div className="ed-photo-note">
            <span className="ed-photo-index">HỌC ĐỂ LÁI AN TOÀN</span>
            <strong>
              Kiến thức hôm nay.
              <br />
              Kỹ năng ngày mai.
            </strong>
            <span className="ed-photo-caption">Hình ảnh từ tài liệu đào tạo</span>
          </div>
        </div>
      </section>
      <div className="ed-wrap ed-launch-wrap">
        <section className="ed-start" aria-label="Bắt đầu học theo hạng bằng">
          <div className="ed-launch-intro">
            <span className="ed-launch-icon">
              <IdCard size={26} />
            </span>
            <div>
              <h2>Chọn hạng bằng của bạn</h2>
              <p>Ôn tập và thi thử theo hạng GPLX.</p>
            </div>
          </div>
          <div className="ed-start-fields">
            <label htmlFor="home-license">Hạng GPLX đang học</label>
            <select
              id="home-license"
              value={kind}
              onChange={(e) => onKindChange(e.target.value as License)}
            >
              {LICENSES.map((k) => (
                <option key={k} value={k}>
                  Hạng {k}
                </option>
              ))}
            </select>
          </div>
          <button className="ed-button ed-primary ed-launch-button" onClick={onExam}>
            Làm đề thi hạng {kind}
            <ArrowRight size={19} />
          </button>
        </section>
      </div>
      <section className="ed-facts" aria-label="Nội dung học tập">
        <div className="ed-wrap ed-facts-grid">
          <div>
            <strong>600</strong>
            <span>Câu hỏi lý thuyết</span>
          </div>
          <div>
            <strong>60</strong>
            <span>Câu điểm liệt</span>
          </div>
          <div>
            <strong>15</strong>
            <span>Hạng giấy phép</span>
          </div>
          <div>
            <strong>23</strong>
            <span>Bài sa hình và đường trường</span>
          </div>
        </div>
      </section>
      {!bank.length && !loading && (
        <div className="ed-wrap">
          <div className="landing-alert" role="status">
            <CircleAlert size={21} />
            <div>
              <strong>Chưa nạp ngân hàng câu hỏi</strong>
              <p>Nạp dữ liệu để bắt đầu ôn tập và thi thử.</p>
            </div>
            {uploadControl}
          </div>
        </div>
      )}
      <section className="ed-wrap ed-section ed-paths">
        <div className="ed-section-heading">
          <div>
            <p className="ed-kicker">LỘ TRÌNH HỌC TẬP</p>
            <h2>Học chắc từng bước.</h2>
            <p>Chọn nội dung phù hợp với giai đoạn chuẩn bị của bạn.</p>
          </div>
          <button className="ed-link" onClick={onSubjects}>
            Khám phá giáo trình <ArrowUpRight size={18} />
          </button>
        </div>
        <div className="ed-path-grid">
          {paths.map((item, i) => (
            <article key={item.title} className="ed-path">
              <button className="ed-path-media" onClick={item.action} aria-label={item.cta}>
                <img src={media + item.image} alt="" loading="lazy" />
                <span className="ed-path-number">0{i + 1}</span>
                <span className="ed-path-arrow">
                  <ArrowUpRight size={23} />
                </span>
              </button>
              <div className="ed-path-body">
                <div className="ed-path-top">
                  <item.icon size={17} />
                  <span>{item.detail}</span>
                </div>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
                <button className="ed-link" onClick={item.action}>
                  {item.cta}
                  <ArrowRight size={17} />
                </button>
              </div>
            </article>
          ))}
        </div>
        <div className="ed-review-strip">
          <span className="ed-review-heading">Ôn lại nhanh</span>
          {shortcuts.map((item) => (
            <button key={item.title} onClick={item.action}>
              <item.icon size={19} />
              <span>
                {item.title}
                <small>{item.value}</small>
              </span>
              <ChevronRight size={15} />
            </button>
          ))}
        </div>
      </section>
      <section className="ed-topic-section">
        <div className="ed-wrap ed-section ed-topics-layout">
          <div className="ed-topics-intro">
            <p className="ed-kicker">NGÂN HÀNG CÂU HỎI</p>
            <h2>
              Học từng chủ đề,
              <br />
              nắm chắc kiến thức.
            </h2>
            <p>
              Chọn nhóm câu hỏi cần củng cố cho hạng {kind}. Theo dõi những nội dung đã hoàn thành
              trong từng nhóm.
            </p>
            <img
              src={media + 'bg/lythuyet.webp'}
              alt="Tài liệu học lý thuyết lái xe"
              loading="lazy"
            />
            <button className="ed-link" onClick={() => onStudy()}>
              Xem toàn bộ câu hỏi
              <ArrowRight size={17} />
            </button>
          </div>
          <div className="ed-topic-list">
            {Object.entries(TOPICS).map(([key, label], i) => {
              const qs = bank.filter((q) => q.chuong === Number(key)),
                done = qs.filter((q) => answers[q.n] !== undefined).length,
                Icon = topicIcons[i];
              return (
                <button className="ed-topic-row" key={key} onClick={() => onStudy(key)}>
                  <span className="ed-topic-icon">
                    <Icon size={24} />
                  </span>
                  <span className="ed-topic-name">
                    <strong>{label}</strong>
                    <small>
                      {qs.length
                        ? qs.length + ' câu hỏi' + (done ? ' · Đã học ' + done : '')
                        : 'Chưa có dữ liệu'}
                    </small>
                  </span>
                  <ChevronRight size={18} />
                </button>
              );
            })}
          </div>
        </div>
      </section>
      <section className="ed-practical-band">
        <div className="ed-wrap ed-section ed-practical">
          <div className="ed-practical-photo">
            <img
              src={media + 'bg/thuchanh.webp'}
              alt="Hình ảnh hướng dẫn thực hành lái xe"
              loading="lazy"
            />
          </div>
          <div className="ed-practical-copy">
            <p className="ed-kicker">THỰC HÀNH LÁI XE</p>
            <h2>Từ bài học đến tay lái.</h2>
            <p>
              Ôn trình tự thực hiện, kỹ năng xử lý và lỗi trừ điểm trước khi vào sân tập hoặc lái xe
              trên đường.
            </p>
            <div className="ed-practical-points">
              <div>
                <strong>11 bài</strong>
                <span>Sa hình ô tô</span>
              </div>
              <div>
                <strong>12 bài</strong>
                <span>Hướng dẫn đường trường</span>
              </div>
            </div>
            <button className="ed-button ed-primary" onClick={onPractical}>
              Khám phá thực hành
              <ArrowRight size={18} />
            </button>
          </div>
        </div>
      </section>
      <section className="ed-license-band">
        <div className="ed-wrap ed-section ed-license-layout">
          <div>
            <p className="ed-kicker">TRA CỨU GIẤY PHÉP LÁI XE</p>
            <h2>Tìm hiểu 15 hạng GPLX</h2>
            <p>
              Tra cứu loại phương tiện, điều kiện độ tuổi, thời hạn và cấu trúc bài thi theo tài
              liệu đào tạo.
            </p>
            <div className="ed-license-tags">
              {LICENSES.map((k) => (
                <button
                  key={k}
                  aria-label={'Tra cứu hạng ' + k}
                  onClick={() => {
                    onKindChange(k);
                    onLicenses();
                  }}
                >
                  {k}
                </button>
              ))}
            </div>
            <button className="ed-link" onClick={onLicenses}>
              <IdCard size={18} /> Xem tất cả hạng GPLX
              <ArrowRight size={16} />
            </button>
          </div>
          <div className="ed-license-photos">
            <figure>
              <img src={media + 'xe-b.jpg'} alt="Xe tập lái hạng B" loading="lazy" />
              <figcaption>
                <strong>Hạng B</strong>
                <button
                  onClick={() => {
                    onKindChange('B');
                    onLicenses();
                  }}
                  aria-label="Xem thông tin hạng B"
                >
                  <ArrowUpRight size={18} />
                </button>
              </figcaption>
            </figure>
            <figure>
              <img src={media + 'xe-c1.jpg'} alt="Xe tập lái hạng C1" loading="lazy" />
              <figcaption>
                <strong>Hạng C1</strong>
                <button
                  onClick={() => {
                    onKindChange('C1');
                    onLicenses();
                  }}
                  aria-label="Xem thông tin hạng C1"
                >
                  <ArrowUpRight size={18} />
                </button>
              </figcaption>
            </figure>
          </div>
        </div>
      </section>
      <section className="ed-wrap ed-section ed-support">
        <div className="ed-support-heading">
          <h2>Tài liệu hỗ trợ học viên</h2>
          <p>Đọc thêm khi cần ôn sâu hoặc củng cố kiến thức.</p>
        </div>
        <div className="ed-support-links">
          <button onClick={onSubjects}>
            <LibraryBig size={25} />
            <span>
              <strong>Hướng dẫn môn học</strong>
              <small>Giáo trình, hình minh họa và giọng đọc.</small>
            </span>
            <ArrowUpRight size={19} />
          </button>
          <button onClick={onTips}>
            <Lightbulb size={25} />
            <span>
              <strong>Mẹo học và ghi nhớ</strong>
              <small>Ôn nhanh kiến thức và số liệu quan trọng.</small>
            </span>
            <ArrowUpRight size={19} />
          </button>
        </div>
      </section>
      <section className="ed-progress-section">
        <div className="ed-wrap ed-section ed-progress-layout">
          <div>
            <p className="ed-kicker">GÓC HỌC TẬP CỦA BẠN</p>
            <h2>{answered ? 'Tiếp tục phần đang học.' : 'Bắt đầu với câu hỏi đầu tiên.'}</h2>
            <p>Tiến độ bộ 600 câu được lưu trên trình duyệt, kể cả khi bạn không đăng nhập.</p>
            <button className="ed-button ed-primary" onClick={onContinue}>
              {answered ? 'Tiếp tục học' : 'Ôn tập ngay'}
              <ArrowRight size={18} />
            </button>
          </div>
          <div className="ed-progress-panel">
            <div className="ed-progress-title">
              <strong>Tiến độ hạng {kind}</strong>
              <b>{percent}%</b>
            </div>
            <div
              className="ed-progress-track"
              role="progressbar"
              aria-label="Tiến độ lý thuyết"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
            >
              <span style={{ width: percent + '%' }} />
            </div>
            <p>
              Đã học {answered}/{bank.length} câu
            </p>
            <div className="ed-progress-stats">
              <div>
                <strong>{answered ? Math.round((correct / answered) * 100) + '%' : '—'}</strong>
                <span>Độ chính xác</span>
              </div>
              <div>
                <strong>
                  {passed}/{attempts}
                </strong>
                <span>Lượt thi đạt</span>
              </div>
            </div>
            <button className="ed-link" onClick={onHistory}>
              Xem tiến độ học tập
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
