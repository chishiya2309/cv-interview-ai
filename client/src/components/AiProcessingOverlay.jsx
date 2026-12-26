import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle, Lightbulb, Sparkle } from '@phosphor-icons/react';

const MODE_CONFIG = {
  analyze: {
    badge: 'AI RUBRIC ENGINE · ĐANG PHÂN TÍCH',
    title: 'Bit đang chấm CV theo 5 tiêu chí BARS...',
    subtitle: 'Quá trình thường mất 15–35 giây. Dữ liệu PII đã được che mờ an toàn trên RAM.',
    steps: [
      'Che mờ SĐT, email & địa chỉ trên RAM (Zero-PII)',
      'Cô lập dữ liệu CV & JD chống Prompt Injection',
      'Chấm 5 tiêu chí C1–C5 (0–5) kèm dẫn chứng thực tế',
      'Tính tổng điểm thang 100 xác định & tạo gợi ý XYZ',
    ],
  },
  parse: {
    badge: 'PDF INGESTION PIPELINE · ĐANG BÓC TÁCH',
    title: 'Bit đang đọc và chuẩn hóa cấu trúc CV...',
    subtitle: 'Tệp PDF chỉ xử lý trên bộ nhớ RAM và sẽ được hủy ngay sau khi bóc tách xong.',
    steps: [
      'Kiểm tra chữ ký nhị phân %PDF- & số trang (≤ 5)',
      'Đánh giá mật độ chữ & bảng mã tiếng Việt',
      'Bóc tách 5 khối chuẩn hóa (Kỹ năng, Dự án, Học vấn...)',
      'Kiểm chứng lược đồ JSON qua tầng Zod',
    ],
  },
  interview_init: {
    badge: 'ADAPTIVE INTERVIEW ENGINE · ĐANG KHỞI TẠO',
    title: 'Bit đang thiết kế 5 chủ đề phỏng vấn riêng cho bạn...',
    subtitle: 'Câu hỏi bám sát trực tiếp các dự án trên CV và những kỹ năng JD đang tìm kiếm.',
    steps: [
      'Đối chiếu dự án trên CV & khoảng trống kỹ năng JD',
      'Chọn 5 chủ đề kỹ thuật chuẩn hóa theo cấp độ mục tiêu',
      'Khởi tạo câu hỏi mở đầu cho chủ đề #1',
      'Kích hoạt bộ đếm cứng DB & khóa phiên an toàn',
    ],
  },
  interview_score: {
    badge: '3-AXIS BARS SCORECARD · ĐANG CHẤM ĐIỂM',
    title: 'Bit đang tổng hợp bảng điểm 3 trục chi tiết...',
    subtitle: 'Mọi nhận xét đều kèm dẫn chứng trực tiếp từ câu trả lời của bạn và dàn ý mẫu.',
    steps: [
      'Thu thập toàn bộ lịch sử hội thoại gốc của các chủ đề đã làm',
      'Chấm 3 trục Kỹ thuật · Cấu trúc · Thực tiễn (thang 0–5)',
      'Backend tính điểm xác định theo bảng trọng số Rubric',
      'Lưu Scorecard bất biến vào lịch sử ứng tuyển của bạn',
    ],
  },
};

const IT_CAREER_TIPS = [
  {
    tag: 'CÔNG THỨC GOOGLE XYZ',
    title: 'Định lượng thành tích thay vì liệt kê tác vụ',
    body: 'Thay vì viết "Làm API đăng nhập", hãy viết: "Xây dựng xác thực JWT (Access/Refresh rotation) phục vụ [N] người dùng với độ trễ P95 dưới [X ms]".',
  },
  {
    tag: 'MẸO ATS CHO INTERN',
    title: 'Đặt đúng từ khóa kỹ thuật cốt lõi của JD',
    body: 'Hệ thống lọc hồ sơ (ATS) và HR thường quét 6–10 giây đầu tiên. Nếu bạn dùng đúng công nghệ JD yêu cầu, hãy đặt rõ trong mục Skills và Tech Stack của từng dự án.',
  },
  {
    tag: 'PHỎNG VẤN DỰ ÁN',
    title: 'Luôn chuẩn bị câu trả lời "Tại sao chọn công nghệ này?"',
    body: 'Nhà tuyển dụng hiếm khi chỉ hỏi lý thuyết sách giáo khoa. Họ sẽ hỏi: "Tại sao dự án của bạn dùng Redis caching thay vì query thẳng DB? Trade-off là gì?"',
  },
  {
    tag: 'CHUẨN BARS 0–5',
    title: 'Vì sao hệ thống chấm từng tiêu chí 0–5 rồi mới nhân trọng số?',
    body: 'Nghiên cứu LLM-as-a-Judge chỉ ra AI chấm thang 100 trực tiếp dễ bị lệch điểm giữa các lần chạy. Chấm BARS 0–5 kèm dẫn chứng rồi để Backend nhân trọng số giúp kết quả nhất quán.',
  },
  {
    tag: 'CẤU TRÚC TRÌNH BÀY STAR',
    title: 'Trả lời câu hỏi xử lý sự cố (Bug / Incident)',
    body: 'Kể ngắn gọn theo 4 ý: Situation (bối cảnh) → Task (nhiệm vụ) → Action (bạn tự tay làm gì) → Result (kết quả đo được hoặc bài học rút ra).',
  },
  {
    tag: 'GITHUB & PORTFOLIO',
    title: 'Biến README thành điểm cộng lớn cho sinh viên',
    body: 'Một dự án có sơ đồ kiến trúc ngắn, ảnh chụp giao diện, hướng dẫn chạy bằng Docker Compose và link Swagger/Demo luôn nổi bật hơn gấp đôi so với repo chỉ có code.',
  },
];

function RunningBitMascot() {
  return (
    <div className="relative flex flex-col items-center">
      <svg
        width="120"
        height="96"
        viewBox="0 0 120 96"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Speed lines */}
        <line x1="8" y1="36" x2="22" y2="36" stroke="#059669" strokeWidth="2" strokeLinecap="square" opacity="0.6" />
        <line x1="4" y1="48" x2="18" y2="48" stroke="#0A0A0A" strokeWidth="1.5" strokeLinecap="square" opacity="0.3" />
        <line x1="12" y1="58" x2="22" y2="58" stroke="#059669" strokeWidth="1.5" strokeLinecap="square" opacity="0.45" />

        {/* Running Bit Robot Body */}
        <g className="animate-mascot-bob">
          {/* Antenna */}
          <line x1="50" y1="10" x2="50" y2="20" stroke="#0A0A0A" strokeWidth="2.5" />
          <rect x="46" y="6" width="8" height="6" fill="#059669" />

          {/* Terminal Head / Torso */}
          <rect
            x="28"
            y="20"
            width="44"
            height="38"
            rx="2"
            fill="#0A0A0A"
            stroke="#0A0A0A"
            strokeWidth="2"
          />
          {/* Inner Screen */}
          <rect x="33" y="25" width="34" height="24" rx="1" fill="#171717" />

          {/* Blinking Emerald Eyes */}
          <rect className="animate-mascot-eye" x="40" y="33" width="6" height="7" rx="1" fill="#10B981" />
          <rect className="animate-mascot-eye" x="54" y="33" width="6" height="7" rx="1" fill="#10B981" />

          {/* Tiny terminal smile / cursor */}
          <rect x="47" y="43" width="6" height="2" fill="#A7F3D0" />

          {/* Holding Mini CV Document */}
          <g transform="translate(74, 30) rotate(8)">
            <rect x="0" y="0" width="18" height="22" rx="1" fill="#FFFFFF" stroke="#0A0A0A" strokeWidth="2" />
            <line x1="4" y1="6" x2="14" y2="6" stroke="#059669" strokeWidth="2" />
            <line x1="4" y1="11" x2="12" y2="11" stroke="#525252" strokeWidth="1.5" />
            <line x1="4" y1="16" x2="10" y2="16" stroke="#525252" strokeWidth="1.5" />
          </g>

          {/* Arms */}
          <line x1="72" y1="44" x2="77" y2="42" stroke="#0A0A0A" strokeWidth="3" strokeLinecap="square" />
          <line x1="28" y1="44" x2="21" y2="50" stroke="#0A0A0A" strokeWidth="3" strokeLinecap="square" />
        </g>

        {/* Running Legs */}
        <g className="animate-mascot-leg-l">
          <line x1="42" y1="58" x2="42" y2="75" stroke="#0A0A0A" strokeWidth="3.5" strokeLinecap="square" />
          <rect x="39" y="74" width="9" height="4" fill="#059669" />
        </g>
        <g className="animate-mascot-leg-r">
          <line x1="58" y1="58" x2="58" y2="75" stroke="#0A0A0A" strokeWidth="3.5" strokeLinecap="square" />
          <rect x="55" y="74" width="9" height="4" fill="#0A0A0A" />
        </g>

        {/* Scrolling Ground Track */}
        <line
          x1="10"
          y1="84"
          x2="110"
          y2="84"
          stroke="#D4D4D4"
          strokeWidth="2"
          strokeDasharray="10 6"
          className="animate-track-scroll"
        />
      </svg>
    </div>
  );
}

function AiProcessingOverlayContent({ mode }) {
  const config = MODE_CONFIG[mode] || MODE_CONFIG.analyze;
  const [activeStep, setActiveStep] = useState(0);
  const [tipIndex, setTipIndex] = useState(() => Math.floor(Math.random() * IT_CAREER_TIPS.length));
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    const stepTimer = setInterval(() => {
      setActiveStep((prev) => (prev < config.steps.length - 1 ? prev + 1 : prev));
    }, 4500);

    const tipTimer = setInterval(() => {
      setTipIndex((prev) => (prev + 1) % IT_CAREER_TIPS.length);
    }, 5500);

    const clockTimer = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);

    return () => {
      clearInterval(stepTimer);
      clearInterval(tipTimer);
      clearInterval(clockTimer);
    };
  }, [config.steps.length]);

  const currentTip = IT_CAREER_TIPS[tipIndex];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      role="status"
      aria-live="polite"
    >
      <div className="w-full max-w-xl rounded-[2px] border border-[#0A0A0A] bg-white shadow-xl">
        {/* Top Header with Running Mascot */}
        <div className="flex flex-col items-center gap-3 border-b border-[#E5E5E5] bg-[#FAFAFA] px-6 py-5 text-center sm:flex-row sm:text-left">
          <RunningBitMascot />
          <div className="flex-1">
            <div className="flex items-center justify-center gap-2 sm:justify-start">
              <span className="font-mono text-[11px] font-semibold tracking-wider text-[#059669]">
                {config.badge}
              </span>
              <span className="rounded-[2px] border border-[#E5E5E5] bg-white px-1.5 py-0.5 font-mono text-[11px] text-[#525252]">
                {elapsedSec}s
              </span>
            </div>
            <h2 className="mt-1 text-lg font-bold tracking-tight text-[#0A0A0A]">{config.title}</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#525252]">{config.subtitle}</p>
          </div>
        </div>

        {/* Live Pipeline Stepper */}
        <div className="border-b border-[#E5E5E5] px-6 py-4">
          <div className="space-y-2">
            {config.steps.map((label, idx) => {
              const isDone = idx < activeStep;
              const isCurrent = idx === activeStep;
              return (
                <div key={label} className="flex items-center gap-2.5 text-xs">
                  {isDone ? (
                    <CheckCircle size={15} weight="fill" className="shrink-0 text-[#059669]" />
                  ) : isCurrent ? (
                    <Sparkle size={15} weight="fill" className="shrink-0 animate-pulse text-[#059669]" />
                  ) : (
                    <span className="inline-block h-3.5 w-3.5 shrink-0 rounded-full border border-[#D4D4D4]" />
                  )}
                  <span
                    className={
                      isDone
                        ? 'text-[#525252] line-through'
                        : isCurrent
                          ? 'font-semibold text-[#0A0A0A]'
                          : 'text-[#A3A3A3]'
                    }
                  >
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Rotating IT Career Knowledge Card */}
        <div className="bg-white px-6 py-4">
          <div className="rounded-[2px] border border-[#A7F3D0] bg-[#ECFDF5]/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-wider text-[#047857]">
                <Lightbulb size={14} weight="fill" />
                KIẾN THỨC BỔ ÍCH · {currentTip.tag}
              </span>
              <button
                type="button"
                onClick={() => setTipIndex((prev) => (prev + 1) % IT_CAREER_TIPS.length)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#047857] hover:underline"
              >
                Mẹo khác <ArrowRight size={11} />
              </button>
            </div>
            <p className="mt-1.5 text-sm font-semibold text-[#0A0A0A]">{currentTip.title}</p>
            <p className="mt-1 text-xs leading-relaxed text-[#404040]">{currentTip.body}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AiProcessingOverlay({ isOpen = true, mode = 'analyze' }) {
  if (!isOpen) return null;
  return <AiProcessingOverlayContent mode={mode} />;
}

const THINKING_STAGES = [
  'Đã ghi nhận câu trả lời · Đang đọc ngữ cảnh dự án...',
  'Bit đang đánh giá chiều sâu kỹ thuật & độ khớp câu hỏi...',
  'Đang soạn nhận xét ngắn & câu hỏi thích ứng tiếp theo...',
];

/**
 * Compact inline mascot bubble used inside the interview chat stream while AI evaluates a turn.
 */
export function BitThinkingBubble({ label = null }) {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [stageIdx, setStageIdx] = useState(0);

  useEffect(() => {
    const clock = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    const stageTimer = setInterval(() => {
      setStageIdx((prev) => (prev < THINKING_STAGES.length - 1 ? prev + 1 : prev));
    }, 3500);
    return () => {
      clearInterval(clock);
      clearInterval(stageTimer);
    };
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-start gap-3 rounded-[2px] border border-[#A7F3D0] bg-[#ECFDF5]/60 px-4 py-3"
    >
      <svg
        width="36"
        height="32"
        viewBox="0 0 120 96"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <g className="animate-mascot-bob">
          <line x1="60" y1="10" x2="60" y2="20" stroke="#0A0A0A" strokeWidth="4" />
          <rect x="54" y="4" width="12" height="8" fill="#059669" />
          <rect x="28" y="20" width="64" height="52" rx="4" fill="#0A0A0A" />
          <rect x="36" y="28" width="48" height="34" rx="2" fill="#171717" />
          <rect className="animate-mascot-eye" x="46" y="39" width="9" height="10" rx="1" fill="#10B981" />
          <rect className="animate-mascot-eye" x="65" y="39" width="9" height="10" rx="1" fill="#10B981" />
        </g>
      </svg>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-[11px] font-semibold tracking-wider text-[#047857]">
            NGƯỜI PHỎNG VẤN AI · ĐANG PHẢN HỒI
          </p>
          <span className="rounded-[2px] border border-[#A7F3D0] bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#047857]">
            {elapsedSec}s
          </span>
        </div>
        <p className="mt-0.5 text-sm text-[#09090B]">
          {label || THINKING_STAGES[stageIdx]}
        </p>
      </div>
    </div>
  );
}
