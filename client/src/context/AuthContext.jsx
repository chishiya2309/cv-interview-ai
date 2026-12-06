import { useCallback, useEffect, useState } from 'react';
import { AuthContext } from './useAuth.js';
import {
  fetchMeApi,
  loginApi,
  logoutApi,
  refreshSessionApi,
  registerApi,
} from '../api/auth.api.js';
import {
  registerForceLogoutHandler,
  setMemoryAccessToken,
} from '../api/axiosClient.js';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [quota, setQuota] = useState(null);
  const [activeInterview, setActiveInterview] = useState(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [lockNotice, setLockNotice] = useState(null);

  const clearAuthState = useCallback((notice = null) => {
    setMemoryAccessToken(null);
    setUser(null);
    setQuota(null);
    setActiveInterview(null);
    if (notice) {
      setLockNotice(notice);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    const profile = await fetchMeApi();
    setUser(profile.user);
    setQuota(profile.quota);
    setActiveInterview(profile.activeInterview);
    return profile;
  }, []);

  useEffect(() => {
    registerForceLogoutHandler((notice) => clearAuthState(notice));
  }, [clearAuthState]);

  // Silent session restore via HttpOnly Refresh Cookie on page reload (FR-G02)
  useEffect(() => {
    let mounted = true;
    async function bootstrapSession() {
      try {
        const refreshed = await refreshSessionApi();
        if (!mounted) return;
        setMemoryAccessToken(refreshed.accessToken);
        await refreshProfile();
      } catch {
        if (!mounted) return;
        clearAuthState(null);
      } finally {
        if (mounted) {
          setIsInitializing(false);
        }
      }
    }
    bootstrapSession();
    return () => {
      mounted = false;
    };
  }, [clearAuthState, refreshProfile]);

  const register = useCallback(
    async (payload) => {
      setLockNotice(null);
      const data = await registerApi(payload);
      setMemoryAccessToken(data.accessToken);
      await refreshProfile();
      return data.user;
    },
    [refreshProfile]
  );

  const login = useCallback(
    async (payload) => {
      setLockNotice(null);
      const data = await loginApi(payload);
      setMemoryAccessToken(data.accessToken);
      await refreshProfile();
      return data.user;
    },
    [refreshProfile]
  );

  const logout = useCallback(async () => {
    try {
      await logoutApi();
    } finally {
      clearAuthState(null);
    }
  }, [clearAuthState]);

  return (
    <AuthContext.Provider
      value={{
        user,
        quota,
        activeInterview,
        isInitializing,
        isAuthenticated: Boolean(user),
        lockNotice,
        clearLockNotice: () => setLockNotice(null),
        register,
        login,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
