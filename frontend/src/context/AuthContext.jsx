import { createContext, useContext, useEffect, useState } from 'react';
import {
  fetchCurrentUser,
  loginWithGoogle,
  logoutUser,
  switchDemoRole,
} from '../api/auth';
import {
  checkBackendHealth,
  isMockMode,
  setMockModeOverride,
} from '../api/client';

const AuthContext = createContext(null);

export const ROLE_DEFAULT_ROUTE = {
  applicant: '/apply',
  reviewer: '/review',
  admin: '/admin',
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mockMode, setMockMode] = useState(isMockMode());
  const [backendStatus, setBackendStatus] = useState('checking');

  async function refreshSession() {
    setLoading(true);
    const activeMock = isMockMode();
    setMockMode(activeMock);

    if (!activeMock) {
      checkBackendHealth()
        .then(() => setBackendStatus('online'))
        .catch(() => setBackendStatus('offline'));
    } else {
      setBackendStatus('mock');
    }

    try {
      const current = await fetchCurrentUser();
      setUser(current);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshSession();
  }, []);

  async function selectDemoRole(role) {
    setMockModeOverride(true);
    setMockMode(true);
    setBackendStatus('mock');
    const nextUser = await switchDemoRole(role);
    setUser(nextUser);
    return nextUser;
  }

  async function toggleMockMode(enableMock) {
    setMockModeOverride(enableMock);
    await refreshSession();
  }

  async function signInWithGoogleToken(idToken) {
    setMockModeOverride(false);
    setMockMode(false);
    const res = await loginWithGoogle(idToken);
    setUser(res.user);
    setBackendStatus('online');
    return res.user;
  }

  async function signOut() {
    await logoutUser().catch(() => null);
    if (isMockMode()) {
      setMockModeOverride(false);
      setMockMode(false);
    }
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isMockMode: mockMode,
        backendStatus,
        selectDemoRole,
        toggleMockMode,
        signInWithGoogleToken,
        signOut,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
