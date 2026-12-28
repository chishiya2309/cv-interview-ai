import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle,
  ClockCountdown,
  WifiSlash,
  X,
} from '@phosphor-icons/react';
import { useAuth } from '../context/useAuth.js';

function formatCountdown(seconds) {
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const secs = String(seconds % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

/**
 * Global non-intrusive status banner handling:
 * 1. Network Disconnected (offline -> amber bar; back online -> brief green confirmation)
 * 2. HTTP 429 Rate Limit Exceeded with live Retry-After countdown
 */
export function SystemStatusBanner() {
  const { user } = useAuth();
  const currentSessionKey = user?.id ?? null;
  const sessionKeyRef = useRef(currentSessionKey);

  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [showReconnected, setShowReconnected] = useState(false);
  const [rateLimit, setRateLimit] = useState(null); // { message, remainingSec, sessionKey }

  useEffect(() => {
    sessionKeyRef.current = currentSessionKey;
  }, [currentSessionKey]);

  const activeRateLimit =
    rateLimit && rateLimit.sessionKey === currentSessionKey ? rateLimit : null;

  useEffect(() => {
    let reconnectTimer = null;

    const handleOffline = () => {
      setIsOnline(false);
      setShowReconnected(false);
    };

    const handleOnline = () => {
      setIsOnline(true);
      setShowReconnected(true);
      reconnectTimer = setTimeout(() => {
        setShowReconnected(false);
      }, 3000);
    };

    const handleRateLimited = (event) => {
      const { message, retryAfterSeconds } = event.detail || {};
      setRateLimit({
        message: message || 'Tài khoản thao tác quá nhanh.',
        remainingSec: Math.max(1, Number(retryAfterSeconds) || 60),
        sessionKey: sessionKeyRef.current,
      });
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    window.addEventListener('app:rate-limited', handleRateLimited);

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('app:rate-limited', handleRateLimited);
      if (reconnectTimer) clearTimeout(reconnectTimer);
    };
  }, []);

  useEffect(() => {
    if (!activeRateLimit || activeRateLimit.remainingSec <= 0) return undefined;
    const timer = setInterval(() => {
      setRateLimit((prev) => {
        if (!prev || prev.remainingSec <= 1) return null;
        return { ...prev, remainingSec: prev.remainingSec - 1 };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [activeRateLimit]);

  if (isOnline && !showReconnected && !activeRateLimit) {
    return null;
  }

  return (
    <div className="print:hidden">
      {!isOnline && (
        <div
          role="alert"
          className="border-b border-[#D97706] bg-[#FFFBEB] px-4 py-2 text-xs font-medium text-[#92400E]"
        >
          <div className="mx-auto flex max-w-7xl items-center gap-2 sm:px-2">
            <WifiSlash size={15} weight="bold" className="shrink-0" />
            <span>
              Mất kết nối Internet — các bản nháp CV và câu trả lời đang soạn vẫn được lưu an toàn trên trình duyệt của bạn.
            </span>
          </div>
        </div>
      )}

      {isOnline && showReconnected && (
        <div
          role="status"
          className="border-b border-[#059669] bg-[#ECFDF5] px-4 py-2 text-xs font-medium text-[#047857]"
        >
          <div className="mx-auto flex max-w-7xl items-center gap-2 sm:px-2">
            <CheckCircle size={15} weight="fill" className="shrink-0" />
            <span>Đã khôi phục kết nối Internet. Bạn có thể tiếp tục thao tác bình thường.</span>
          </div>
        </div>
      )}

      {activeRateLimit && (
        <div
          role="alert"
          className="border-b border-[#DC2626] bg-[#FEF2F2] px-4 py-2 text-xs font-medium text-[#991B1B]"
        >
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 sm:px-2">
            <span className="inline-flex items-center gap-2">
              <ClockCountdown size={15} weight="bold" className="shrink-0 text-[#DC2626]" />
              <span>
                {activeRateLimit.message}{' '}
                <strong className="font-mono text-[#DC2626]">
                  (Thử lại sau {formatCountdown(activeRateLimit.remainingSec)})
                </strong>
              </span>
            </span>
            <button
              type="button"
              onClick={() => setRateLimit(null)}
              aria-label="Đóng cảnh báo giới hạn tốc độ"
              className="rounded-[2px] p-0.5 text-[#991B1B] hover:bg-[#FEE2E2]"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
