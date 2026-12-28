import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  ChartLineUp,
  House,
  ShieldCheck,
  SignIn,
  TerminalWindow,
  UserCircle,
} from '@phosphor-icons/react';
import { useAuth } from '../context/useAuth.js';

function SearchingBitMascot() {
  return (
    <div className="relative flex flex-col items-center">
      <svg
        width="164"
        height="132"
        viewBox="0 0 164 132"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Missing file silhouette on the right */}
        <g opacity="0.9">
          <rect
            x="108"
            y="28"
            width="38"
            height="48"
            rx="2"
            fill="#FFFFFF"
            stroke="#A1A1AA"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
          <line x1="116" y1="42" x2="138" y2="42" stroke="#D4D4D8" strokeWidth="2" />
          <line x1="116" y1="50" x2="134" y2="50" stroke="#D4D4D8" strokeWidth="2" />
          <line x1="116" y1="58" x2="128" y2="58" stroke="#D4D4D8" strokeWidth="2" />
          <text
            x="127"
            y="71"
            textAnchor="middle"
            fill="#DC2626"
            fontFamily="JetBrains Mono, monospace"
            fontSize="10"
            fontWeight="700"
          >
            ?
          </text>
        </g>

        {/* Ground shadow */}
        <ellipse cx="62" cy="116" rx="34" ry="4" fill="#E4E4E7" />

        {/* Bit Robot Body */}
        <g className="animate-mascot-bob">
          {/* Antenna */}
          <line x1="62" y1="16" x2="62" y2="28" stroke="#09090B" strokeWidth="2.5" />
          <rect x="57" y="10" width="10" height="7" rx="1" fill="#059669" />

          {/* Floating question mark badge */}
          <rect x="82" y="10" width="18" height="18" rx="2" fill="#ECFDF5" stroke="#059669" strokeWidth="1.5" />
          <text
            x="91"
            y="23"
            textAnchor="middle"
            fill="#047857"
            fontFamily="JetBrains Mono, monospace"
            fontSize="12"
            fontWeight="700"
          >
            ?
          </text>

          {/* Terminal Head / Torso */}
          <rect
            x="32"
            y="28"
            width="60"
            height="48"
            rx="2"
            fill="#09090B"
            stroke="#09090B"
            strokeWidth="2"
          />

          {/* Inner Screen */}
          <rect x="38" y="34" width="48" height="30" rx="1" fill="#18181B" />

          {/* Blinking Emerald Eyes */}
          <g className="animate-mascot-eye">
            <rect x="47" y="43" width="8" height="8" rx="1" fill="#059669" />
            <rect x="69" y="43" width="8" height="8" rx="1" fill="#059669" />
          </g>

          {/* Subtle curious mouth line */}
          <line x1="57" y1="57" x2="67" y2="57" stroke="#34D399" strokeWidth="2" strokeLinecap="square" />

          {/* Status indicator dots on chassis */}
          <rect x="38" y="68" width="14" height="3" fill="#27272A" />
          <rect x="78" y="68" width="8" height="3" fill="#059669" />

          {/* Left Arm */}
          <path d="M32 48 L22 56 L26 62" stroke="#09090B" strokeWidth="3.5" strokeLinecap="square" />

          {/* Right Arm holding Magnifying Glass toward missing file */}
          <path d="M92 48 L104 52" stroke="#09090B" strokeWidth="3.5" strokeLinecap="square" />
          <circle
            cx="114"
            cy="52"
            r="11"
            fill="#ECFDF5"
            fillOpacity="0.72"
            stroke="#059669"
            strokeWidth="2.5"
          />
          <line x1="106" y1="60" x2="99" y2="67" stroke="#09090B" strokeWidth="3" strokeLinecap="square" />
          <line x1="110" y1="47" x2="114" y2="45" stroke="#059669" strokeWidth="1.5" strokeLinecap="round" />

          {/* Legs */}
          <rect x="46" y="78" width="7" height="18" rx="1" fill="#09090B" />
          <rect x="43" y="95" width="13" height="5" rx="1" fill="#27272A" />
          <rect x="71" y="78" width="7" height="18" rx="1" fill="#09090B" />
          <rect x="68" y="95" width="13" height="5" rx="1" fill="#27272A" />
        </g>
      </svg>

      <div className="mt-2 inline-flex items-center gap-2 rounded-[2px] border border-[#E4E4E7] bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-[#52525B]">
        <span className="h-2 w-2 rounded-full bg-[#059669]" />
        <span>BIT_SCAN · 0 KẾT QUẢ</span>
      </div>
    </div>
  );
}

export function NotFoundState({
  code = '404',
  badge = 'HTTP 404 · KHÔNG TÌM THẤY',
  title = 'Bit không tìm thấy trang bạn yêu cầu',
  description = 'Liên kết này có thể đã bị gõ nhầm, thay đổi địa chỉ hoặc dữ liệu đã được xóa vĩnh viễn trước đó.',
  detail = null,
  primaryAction = null,
  onRetry = null,
  showBackButton = true,
  showQuickLinks = true,
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();

  const resolvedPrimary =
    primaryAction ||
    (isAuthenticated && user?.role === 'admin'
      ? { label: 'Về Admin Console', to: '/admin' }
      : isAuthenticated
        ? { label: 'Về Không gian ứng tuyển', to: '/workspaces' }
        : { label: 'Về trang chủ', to: '/' });

  const quickLinks =
    isAuthenticated && user?.role === 'admin'
      ? [
          { label: 'Admin Console', to: '/admin', icon: ShieldCheck },
          { label: 'Hồ sơ tài khoản', to: '/profile', icon: UserCircle },
        ]
      : isAuthenticated
        ? [
            { label: 'Workspaces', to: '/workspaces', icon: Briefcase },
            { label: 'Tiến độ luyện tập', to: '/dashboard', icon: ChartLineUp },
            { label: 'Hồ sơ & Quyền riêng tư', to: '/profile', icon: UserCircle },
          ]
        : [
            { label: 'Trang chủ', to: '/', icon: House },
            { label: 'Đăng nhập', to: '/login', icon: SignIn },
          ];

  return (
    <main className="mx-auto flex min-h-[calc(100dvh-64px)] max-w-5xl items-center px-4 py-10 sm:px-6">
      <section className="w-full overflow-hidden rounded-[2px] border border-[#09090B] bg-white shadow-[6px_6px_0_0_rgba(9,9,11,0.08)]">
        {/* Top editorial diagnostic bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E7] bg-[#FAFAFA] px-5 py-2.5">
          <div className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold text-[#09090B]">
            <TerminalWindow size={14} weight="bold" className="text-[#059669]" />
            <span>{badge}</span>
          </div>
          <span className="font-mono text-[11px] text-[#71717A]">
            CV-INTERVIEW AI · STATUS {code}
          </span>
        </div>

        {/* Asymmetric 12-col content */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Stage: Bit Mascot + Big Monospace Code */}
          <div
            className="flex flex-col items-center justify-center border-b border-[#E4E4E7] bg-[#FAFAFA] px-6 py-10 lg:col-span-5 lg:border-r lg:border-b-0"
            style={{
              backgroundImage: 'radial-gradient(#D4D4D8 1px, transparent 1px)',
              backgroundSize: '16px 16px',
            }}
          >
            <p className="font-mono text-5xl font-bold tracking-tighter text-[#09090B] select-none sm:text-6xl">
              {code}
            </p>
            <div className="mt-4">
              <SearchingBitMascot />
            </div>
          </div>

          {/* Right Panel: Friendly Copy + Path + Clear Actions */}
          <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-7">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-[#09090B] sm:text-2xl">
                {title}
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-[#52525B]">
                {description}
              </p>

              {detail && detail !== description && (
                <p className="mt-3 rounded-[2px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#B91C1C]">
                  Chi tiết hệ thống: {detail}
                </p>
              )}

              {/* Path readout */}
              <div className="mt-5 rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] px-3.5 py-2.5">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
                  Đường dẫn đang truy cập
                </p>
                <p
                  className="mt-0.5 truncate font-mono text-xs font-medium text-[#09090B]"
                  title={location.pathname}
                >
                  {location.pathname}
                </p>
              </div>

              {/* Action buttons */}
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <Link
                  to={resolvedPrimary.to}
                  className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#059669] px-4 py-2.5 text-xs font-semibold text-white transition-transform hover:bg-[#047857] active:scale-[0.98] whitespace-nowrap"
                >
                  <span>{resolvedPrimary.label}</span>
                  <ArrowRight size={14} weight="bold" />
                </Link>

                {showBackButton && (
                  <button
                    type="button"
                    onClick={() => navigate(-1)}
                    className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#09090B] bg-white px-4 py-2.5 text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#09090B] hover:text-white active:scale-[0.98] whitespace-nowrap"
                  >
                    <ArrowLeft size={14} weight="bold" />
                    <span>Quay lại</span>
                  </button>
                )}

                {onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#E4E4E7] bg-white px-4 py-2.5 text-xs font-semibold text-[#52525B] transition-colors hover:border-[#09090B] hover:text-[#09090B] whitespace-nowrap"
                  >
                    <ArrowCounterClockwise size={14} weight="bold" />
                    <span>Thử lại</span>
                  </button>
                )}
              </div>
            </div>

            {/* Quick navigation links */}
            {showQuickLinks && quickLinks.length > 0 && (
              <div className="mt-8 border-t border-[#E4E4E7] pt-4">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
                  Lối đi nhanh
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {quickLinks.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-1.5 text-xs font-medium text-[#09090B] transition-colors hover:border-[#059669] hover:bg-[#ECFDF5] hover:text-[#047857]"
                      >
                        <Icon size={14} />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
