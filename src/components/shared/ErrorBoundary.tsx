import { Component, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="grid min-h-screen place-items-center p-6">
        <div className="space-y-4 text-center">
          <h1 className="text-2xl font-semibold">500 – Đã xảy ra lỗi</h1>
          <p className="text-muted-foreground">Vui lòng tải lại trang để tiếp tục.</p>
          <Button onClick={() => window.location.reload()}>Tải lại</Button>
        </div>
      </main>
    ) : (
      this.props.children
    );
  }
}
