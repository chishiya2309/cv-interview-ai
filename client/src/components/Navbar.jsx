import { Link, useNavigate } from 'react-router-dom';
import {
  Briefcase,
  ChartLineUp,
  ShieldCheck,
  SignOut,
  TerminalWindow,
} from '@phosphor-icons/react';
import { useAuth } from '../context/useAuth.js';

export function Navbar() {
  const { user, quota, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-30 h-16 border-b border-[#E4E4E7] bg-[#FFFFFF] print:hidden">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link
          to={isAuthenticated ? (user.role === 'admin' ? '/admin' : '/workspaces') : '/'}
          className="flex items-center gap-2.5 text-[#09090B] hover:opacity-80"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-[2px] bg-[#09090B] text-white">
            <TerminalWindow size={18} weight="bold" />
          </span>
          <span className="text-base font-bold tracking-tight whitespace-nowrap">
            CV-Interview AI
          </span>
        </Link>

        <nav className="flex items-center gap-3 sm:gap-5">
          {!isAuthenticated ? (
            <>
              <Link
                to="/login"
                className="text-sm font-medium text-[#52525B] transition-colors hover:text-[#09090B] whitespace-nowrap"
              >
                Đăng nhập
              </Link>
              <Link
                to="/register"
                className="rounded-[2px] bg-[#059669] px-4 py-2 text-sm font-semibold text-white transition-transform hover:bg-[#047857] active:scale-[0.98] whitespace-nowrap"
              >
                Bắt đầu ngay
              </Link>
            </>
          ) : (
            <>
              {user.role === 'candidate' && quota && (
                <div
                  className="hidden items-center gap-3 border-r border-[#E4E4E7] pr-4 font-mono text-xs text-[#52525B] md:flex"
                  title="Làm mới lúc 00:00 (GMT+7)"
                >
                  <span>
                    CV: <strong className="text-[#09090B]">{quota.cvAnalyze.remaining}/{quota.cvAnalyze.limit}</strong>
                  </span>
                  <span>
                    PV: <strong className="text-[#09090B]">{quota.interview.remaining}/{quota.interview.limit}</strong>
                  </span>
                </div>
              )}

              {user.role === 'candidate' ? (
                <div className="flex items-center gap-4">
                  <Link
                    to="/workspaces"
                    className="flex items-center gap-1.5 text-sm font-medium text-[#09090B] hover:text-[#059669] whitespace-nowrap"
                  >
                    <Briefcase size={16} />
                    <span>Workspaces</span>
                  </Link>
                  <Link
                    to="/dashboard"
                    className="flex items-center gap-1.5 text-sm font-medium text-[#09090B] hover:text-[#059669] whitespace-nowrap"
                  >
                    <ChartLineUp size={16} />
                    <span>Tiến độ</span>
                  </Link>
                </div>
              ) : (
                <Link
                  to="/admin"
                  className="flex items-center gap-1.5 text-sm font-medium text-[#059669] whitespace-nowrap"
                >
                  <ShieldCheck size={16} />
                  <span>Admin</span>
                </Link>
              )}

              <Link
                to="/profile"
                className="hidden text-sm font-medium text-[#52525B] transition-colors hover:text-[#09090B] hover:underline sm:inline whitespace-nowrap"
                title="Xem hồ sơ, hạn mức ngày & đổi mật khẩu"
              >
                {user.fullName}
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-1.5 rounded-[2px] border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#09090B] transition-colors hover:border-[#09090B] active:scale-[0.98] whitespace-nowrap"
              >
                <SignOut size={15} />
                <span>Đăng xuất</span>
              </button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
