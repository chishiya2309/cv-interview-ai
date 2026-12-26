import { Component } from 'react';
import { ArrowsClockwise, WarningCircle } from '@phosphor-icons/react';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    // Keep error logging minimal and safe without leaking user CV content
    console.error('[UI ErrorBoundary]', error?.message || 'Unexpected render error');
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 py-12 text-center">
          <div className="w-full rounded-[2px] border border-[#09090B] bg-white p-8">
            <WarningCircle size={36} weight="fill" className="mx-auto text-[#DC2626]" />
            <h1 className="mt-4 text-lg font-bold text-[#09090B]">
              Giao diện vừa gặp sự cố ngoài ý muốn
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#52525B]">
              Dữ liệu tài khoản và các bản nháp của bạn vẫn an toàn. Hãy tải lại trang hoặc quay về trang chủ để tiếp tục.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857]"
              >
                <ArrowsClockwise size={14} weight="bold" />
                <span>Tải lại trang</span>
              </button>
              <a
                href="/"
                className="rounded-[2px] border border-[#E4E4E7] bg-white px-4 py-2 text-xs font-semibold text-[#09090B] hover:border-[#09090B]"
              >
                Về trang chủ
              </a>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
