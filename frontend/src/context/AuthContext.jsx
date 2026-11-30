import { createContext, useContext, useEffect, useState } from 'react';
import { fetchCurrentUser, switchDemoRole } from '../api/auth';
import { USE_MOCKS } from '../api/client';

const AuthContext = createContext(null);

export const ROLE_DEFAULT_ROUTE = {
  applicant: '/apply',
  officer: '/review',
  reviewer: '/review',
  admin: '/admin',
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchCurrentUser()
      .then((u) => {
        if (active) setUser(u);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function selectDemoRole(role) {
    const nextUser = await switchDemoRole(role);
    setUser(nextUser);
    return nextUser;
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isMockMode: USE_MOCKS,
        selectDemoRole,
        setUser,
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
