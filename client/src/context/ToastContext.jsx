import { useCallback, useMemo, useRef, useState } from 'react';
import { ToastContext } from './useToast.js';

const DEFAULT_DURATIONS = {
  success: 4000,
  info: 4000,
  warning: 4000,
  error: 6000,
};

const MAX_TOASTS = 4;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idCounterRef = useRef(0);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearAll = useCallback(() => {
    setToasts([]);
  }, []);

  const push = useCallback((type, message, options = {}) => {
    const text = typeof message === 'string' ? message.trim() : '';
    if (!text) return null;

    idCounterRef.current += 1;
    const id = `toast-${Date.now()}-${idCounterRef.current}`;
    const duration =
      typeof options.duration === 'number' && options.duration > 0
        ? options.duration
        : DEFAULT_DURATIONS[type] || 4000;

    const nextToast = {
      id,
      type,
      title: options.title || null,
      message: text,
      duration,
    };

    setToasts((prev) => {
      const deduped = prev.filter(
        (item) => !(item.type === type && item.message === text)
      );
      const next = [...deduped, nextToast];
      return next.length > MAX_TOASTS ? next.slice(next.length - MAX_TOASTS) : next;
    });

    return id;
  }, []);

  const toast = useMemo(
    () => ({
      success: (message, options) => push('success', message, options),
      error: (message, options) => push('error', message, options),
      warning: (message, options) => push('warning', message, options),
      info: (message, options) => push('info', message, options),
    }),
    [push]
  );

  const value = useMemo(
    () => ({ toasts, toast, dismiss, clearAll }),
    [toasts, toast, dismiss, clearAll]
  );

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}
