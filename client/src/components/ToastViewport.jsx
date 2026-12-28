import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle,
  Info,
  Warning,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { useToast } from '../context/useToast.js';

const VARIANT_STYLES = {
  success: {
    label: 'Thành công',
    borderLeft: 'border-l-[#059669]',
    iconBg: 'bg-[#ECFDF5] text-[#059669]',
    labelText: 'text-[#047857]',
    progressBg: 'bg-[#059669]',
    Icon: CheckCircle,
    role: 'status',
    ariaLive: 'polite',
  },
  error: {
    label: 'Lỗi',
    borderLeft: 'border-l-[#DC2626]',
    iconBg: 'bg-[#FEF2F2] text-[#DC2626]',
    labelText: 'text-[#DC2626]',
    progressBg: 'bg-[#DC2626]',
    Icon: WarningCircle,
    role: 'alert',
    ariaLive: 'assertive',
  },
  warning: {
    label: 'Lưu ý',
    borderLeft: 'border-l-[#D97706]',
    iconBg: 'bg-[#FFFBEB] text-[#D97706]',
    labelText: 'text-[#B45309]',
    progressBg: 'bg-[#D97706]',
    Icon: Warning,
    role: 'status',
    ariaLive: 'polite',
  },
  info: {
    label: 'Thông báo',
    borderLeft: 'border-l-[#09090B]',
    iconBg: 'bg-[#F4F4F5] text-[#09090B]',
    labelText: 'text-[#52525B]',
    progressBg: 'bg-[#09090B]',
    Icon: Info,
    role: 'status',
    ariaLive: 'polite',
  },
};

function ToastItem({ item, onDismiss }) {
  const [isPaused, setIsPaused] = useState(false);
  const remainingRef = useRef(item.duration);
  const startedAtRef = useRef(0);

  useEffect(() => {
    if (isPaused) return undefined;

    startedAtRef.current = Date.now();
    const timer = window.setTimeout(() => {
      onDismiss(item.id);
    }, Math.max(0, remainingRef.current));

    return () => {
      window.clearTimeout(timer);
      const elapsed = Date.now() - startedAtRef.current;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
    };
  }, [isPaused, item.id, onDismiss]);

  const style = VARIANT_STYLES[item.type] || VARIANT_STYLES.info;
  const Icon = style.Icon;

  return (
    <div
      role={style.role}
      aria-live={style.ariaLive}
      aria-atomic="true"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      className={`animate-toast-enter pointer-events-auto relative overflow-hidden rounded-[2px] border border-[#18181B] border-l-4 ${style.borderLeft} bg-white shadow-[4px_4px_0_0_rgba(9,9,11,0.12)]`}
    >
      <div className="flex items-start gap-3 px-3.5 py-3">
        <span
          className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] ${style.iconBg}`}
        >
          <Icon size={16} weight="fill" />
        </span>

        <div className="min-w-0 flex-1">
          <p
            className={`font-mono text-[11px] font-semibold uppercase tracking-wide ${style.labelText}`}
          >
            {item.title || style.label}
          </p>
          <p className="mt-0.5 text-[13px] font-medium leading-snug text-[#09090B] break-words">
            {item.message}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onDismiss(item.id)}
          aria-label="Đóng thông báo"
          className="shrink-0 rounded-[2px] p-1 text-[#52525B] transition-colors hover:bg-[#F4F4F5] hover:text-[#09090B]"
        >
          <X size={15} weight="bold" />
        </button>
      </div>

      <div className="h-[3px] w-full bg-[#F4F4F5]">
        <div
          className={`animate-toast-progress h-full w-full ${style.progressBg}`}
          style={{
            animationDuration: `${item.duration}ms`,
            animationPlayState: isPaused ? 'paused' : 'running',
          }}
        />
      </div>
    </div>
  );
}

export function ToastViewport() {
  const { toasts, dismiss } = useToast();

  if (toasts.length === 0) return null;

  return (
    <aside
      aria-label="Thông báo hệ thống"
      className="pointer-events-none fixed top-[76px] right-4 z-50 flex w-[min(calc(100vw-2rem),380px)] flex-col gap-2.5 sm:right-6"
    >
      {toasts.map((item) => (
        <ToastItem key={item.id} item={item} onDismiss={dismiss} />
      ))}
    </aside>
  );
}
