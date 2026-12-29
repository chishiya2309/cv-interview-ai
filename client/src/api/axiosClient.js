import axios from 'axios';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';

// In-memory Access Token store (never stored in localStorage to mitigate XSS)
let memoryAccessToken = null;
let onForceLogoutCallback = null;
let refreshPromise = null;

export function setMemoryAccessToken(token) {
  memoryAccessToken = token;
}

export function getMemoryAccessToken() {
  return memoryAccessToken;
}

export function registerForceLogoutHandler(handler) {
  onForceLogoutCallback = handler;
}

export const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30_000,
});

axiosClient.interceptors.request.use((config) => {
  if (memoryAccessToken) {
    config.headers.Authorization = `Bearer ${memoryAccessToken}`;
  }
  return config;
});

axiosClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const errorCode = error.response?.data?.error?.code;

    // Immediately force logout when Admin locks the account (EC-QTA-07)
    if (status === 403 && errorCode === 'ACCOUNT_LOCKED') {
      memoryAccessToken = null;
      onForceLogoutCallback?.(
        error.response?.data?.error?.message ||
          'Tài khoản của bạn đã bị tạm khóa.'
      );
      return Promise.reject(error);
    }

    // Broadcast 429 Rate Limit Exceeded with Retry-After to global SystemStatusBanner
    if (status === 429 && typeof window !== 'undefined') {
      const retryHeader = Number(error.response?.headers?.['retry-after']);
      const retryFromBody = Number(
        error.response?.data?.error?.details?.retryAfterSeconds
      );
      const retryAfterSeconds =
        Number.isFinite(retryFromBody) && retryFromBody > 0
          ? Math.ceil(retryFromBody)
          : Number.isFinite(retryHeader) && retryHeader > 0
            ? Math.ceil(retryHeader)
            : 60;

      window.dispatchEvent(
        new CustomEvent('app:rate-limited', {
          detail: {
            code: errorCode || 'RATE_LIMIT_EXCEEDED',
            retryAfterSeconds,
            message:
              error.response?.data?.error?.message ||
              'Tài khoản của bạn đang thao tác quá nhanh. Vui lòng chờ giây lát.',
          },
        })
      );
      return Promise.reject(error);
    }

    // Silent token refresh when Access Token expires (FR-G02)
    if (
      status === 401 &&
      errorCode === 'TOKEN_EXPIRED' &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/refresh')
    ) {
      originalRequest._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = axios
            .post(`${API_BASE_URL}/auth/refresh`, null, {
              withCredentials: true,
            })
            .then((res) => {
              const newToken = res.data?.data?.accessToken || null;
              setMemoryAccessToken(newToken);
              return newToken;
            })
            .finally(() => {
              refreshPromise = null;
            });
        }
        const newToken = await refreshPromise;
        if (newToken) {
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return axiosClient(originalRequest);
        }
      } catch (refreshError) {
        memoryAccessToken = null;
        onForceLogoutCallback?.(null);
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export function extractApiError(err, fallback = 'Đã xảy ra lỗi. Vui lòng thử lại.') {
  const apiErr = err?.response?.data?.error;
  if (apiErr) {
    return {
      code: apiErr.code || 'UNKNOWN_ERROR',
      message: apiErr.message || fallback,
      details: apiErr.details || null,
    };
  }
  if (err?.code === 'ECONNABORTED') {
    return {
      code: 'AI_TIMEOUT',
      message:
        'Hệ thống AI phản hồi quá thời gian cho phép. Dữ liệu của bạn vẫn được giữ nguyên, vui lòng thử lại.',
      details: null,
    };
  }
  return {
    code: 'NETWORK_ERROR',
    message: 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra mạng.',
    details: null,
  };
}
