import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChartLineUp,
  FileMagnifyingGlass,
  Microphone,
} from '@phosphor-icons/react';
import { useAuth } from '../context/useAuth.js';
import { SampleReportPreview } from '../components/SampleReportPreview.jsx';

const WORKFLOW_STEPS = [
  {
    number: '01',
    icon: FileMagnifyingGlass,
    title: 'Bóc tách & Rà soát lỗ hổng CV–JD',
    desc: 'Tải PDF hoặc dán text, tự rẽ nhánh Vision AI cho CV Canva, kiểm tra dữ liệu trước khi chấm theo thang BARS 0–5.',
  },
  {
    number: '02',
    icon: Microphone,
    title: 'Phỏng vấn thích ứng xoáy sâu dự án',
    desc: 'Hỏi đào sâu vào chính dự án trên CV, hỗ trợ gõ phím hoặc giọng nói (Web Speech API) và lưu phiên bền vững.',
  },
  {
    number: '03',
    icon: ChartLineUp,
    title: 'Đo lường tiến bộ qua từng phiên bản',
    desc: 'Đối chiếu v1 vs v2 trên cùng JD, nhận Scorecard 3 trục và danh sách Top 5 chủ đề kỹ thuật cần ôn tập.',
  },
];

export function LandingPage() {
  const { isAuthenticated, user } = useAuth();
  const primaryTarget = isAuthenticated
    ? user.role === 'admin'
      ? '/admin'
      : '/workspaces'
    : '/register';

  return (
    <main className="mx-auto max-w-7xl px-4 sm:px-6">
      <section className="grid min-h-[calc(100dvh-64px)] grid-cols-1 items-center gap-10 py-10 lg:grid-cols-12 lg:py-12">
        <div className="space-y-6 lg:col-span-5">
          <p className="font-mono text-xs font-semibold tracking-[0.14em] text-[#059669] uppercase">
            INTERN · FRESHER · JUNIOR CNTT
          </p>
          <h1 className="text-4xl leading-[1.12] font-bold tracking-tight text-[#09090B] md:text-5xl">
            Chấm CV chuẩn Rubric &amp; luyện phỏng vấn phản biện dự án.
          </h1>
          <p className="max-w-[52ch] text-base leading-relaxed text-[#52525B]">
            Phát hiện chính xác lỗ hổng kỹ năng theo từng JD, sửa CV không bịa số liệu và tập trả lời câu hỏi đào sâu trước khi vào vòng tuyển dụng thật.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to={primaryTarget}
              className="inline-flex items-center gap-2 rounded-[2px] bg-[#059669] px-5 py-3 text-sm font-semibold text-white transition-transform hover:bg-[#047857] active:scale-[0.98] whitespace-nowrap"
            >
              <span>{isAuthenticated ? 'Mở Workspace' : 'Bắt đầu miễn phí'}</span>
              <ArrowRight size={16} weight="bold" />
            </Link>
            {!isAuthenticated && (
              <Link
                to="/login"
                className="inline-flex items-center rounded-[2px] border border-[#09090B] bg-white px-5 py-3 text-sm font-semibold text-[#09090B] transition-colors hover:bg-[#09090B] hover:text-white whitespace-nowrap"
              >
                Đăng nhập
              </Link>
            )}
          </div>
        </div>

        <div className="lg:col-span-7">
          <SampleReportPreview />
        </div>
      </section>

      <section className="border-t border-[#E4E4E7] py-16">
        <h2 className="text-2xl font-bold tracking-tight text-[#09090B]">
          Vòng lặp chuẩn bị ứng tuyển khép kín 3 bước
        </h2>
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          {WORKFLOW_STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <article
                key={step.number}
                className="rounded-[2px] border border-[#E4E4E7] bg-white p-6"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-[#059669]">
                    BƯỚC {step.number}
                  </span>
                  <Icon size={22} className="text-[#09090B]" />
                </div>
                <h3 className="mt-4 text-base font-bold text-[#09090B]">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#52525B]">
                  {step.desc}
                </p>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
