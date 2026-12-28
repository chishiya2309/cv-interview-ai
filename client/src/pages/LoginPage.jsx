import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { loginSchema } from '@cv-ai/shared/schemas/auth.schema.js';
import { useAuth } from '../context/useAuth.js';
import { extractApiError } from '../api/axiosClient.js';
import { PasswordInput } from '../components/PasswordInput.jsx';

export function LoginPage() {
  const { login, lockNotice, clearLockNotice } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [retrySeconds, setRetrySeconds] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (retrySeconds <= 0) return undefined;
    const timer = setInterval(() => {
      setRetrySeconds((prev) => {
        if (prev <= 1) {
          setServerError((err) =>
            err?.code === 'LOGIN_RATE_LIMITED' ? null : err
          );
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [retrySeconds]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    clearLockNotice();
    setFieldErrors({});
    setServerError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const nextErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] || 'form';
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const user = await login(parsed.data);
      navigate(user.role === 'admin' ? '/admin' : '/workspaces', { replace: true });
    } catch (err) {
      const apiErr = extractApiError(err);
      setServerError(apiErr);
      if (apiErr.code === 'LOGIN_RATE_LIMITED') {
        const seconds = Number(apiErr.details?.retryAfterSeconds) || 30;
        setRetrySeconds(Math.max(1, Math.ceil(seconds)));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-[calc(100dvh-64px)] max-w-md items-center px-4 py-12">
      <div className="w-full rounded-[2px] border border-[#E4E4E7] bg-white p-7">
        <h1 className="text-2xl font-bold tracking-tight text-[#09090B]">
          Đăng nhập
        </h1>
        <p className="mt-1 text-sm text-[#52525B]">
          Tiếp tục quản lý Job Workspace và lịch sử luyện phỏng vấn của bạn.
        </p>

        {lockNotice && (
          <div className="mt-4 rounded-[2px] border border-[#DC2626] bg-[#FEF2F2] p-3 text-sm text-[#DC2626]">
            {lockNotice}
          </div>
        )}

        {serverError && (
          <div className="mt-4 rounded-[2px] border border-[#DC2626] bg-[#FEF2F2] p-3 text-sm text-[#DC2626]">
            {serverError.message}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          <div className="space-y-1.5">
            <label
              htmlFor="login-email"
              className="block text-sm font-medium text-[#09090B]"
            >
              Email
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (retrySeconds > 0) setRetrySeconds(0);
                if (serverError?.code === 'LOGIN_RATE_LIMITED') {
                  setServerError(null);
                }
              }}
              placeholder="ban@example.com"
              className="w-full rounded-[2px] border border-[#D4D4D8] bg-white px-3 py-2 text-sm text-[#09090B] focus:border-[#059669] focus:outline-none"
            />
            {fieldErrors.email && (
              <p className="text-xs text-[#DC2626]">{fieldErrors.email}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-[#09090B]"
            >
              Mật khẩu
            </label>
            <PasswordInput
              id="login-password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nhập mật khẩu"
            />
            {fieldErrors.password && (
              <p className="text-xs text-[#DC2626]">{fieldErrors.password}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting || retrySeconds > 0}
            className="w-full rounded-[2px] bg-[#059669] px-4 py-2.5 text-sm font-semibold text-white transition-transform hover:bg-[#047857] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting
              ? 'Đang đăng nhập...'
              : retrySeconds > 0
                ? `Thử lại sau ${retrySeconds}s`
                : 'Đăng nhập'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-[#52525B]">
          Chưa có tài khoản?{' '}
          <Link
            to="/register"
            className="font-semibold text-[#059669] hover:underline"
          >
            Đăng ký ngay
          </Link>
        </p>
      </div>
    </main>
  );
}
