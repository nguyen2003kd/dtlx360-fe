import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
export default function ErrorPage({ code }: { code: 403 | 404 | 500 }) {
  const title = {
    403: 'Không có quyền truy cập',
    404: 'Không tìm thấy trang',
    500: 'Lỗi hệ thống',
  }[code];
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <section className="space-y-4 text-center">
        <p className="text-5xl font-bold text-primary">{code}</p>
        <h1 className="text-xl font-semibold">{title}</h1>
        <Button asChild>
          <Link to="/">Về trang chủ</Link>
        </Button>
      </section>
    </main>
  );
}
