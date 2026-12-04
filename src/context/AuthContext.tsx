import React, { createContext, useContext, useEffect, useState } from 'react';

interface AdminProfile {
  email: string;
  role: 'admin';
}

interface AuthContextValue {
  token: string | null;
  admin: AdminProfile | null;
  initializing: boolean;
  login: (email: string, password: string, remember: boolean) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [initializing, setInitializing] = useState(true);

  // Restore active session on refresh via server-verified HttpOnly cookie
  useEffect(() => {
    let active = true;
    fetch('/api/auth/me', { credentials: 'include' })
      .then(async (res) => {
        if (!active || !res.ok) return;
        const data = (await res.json()) as { token?: string; admin?: AdminProfile };
        if (data.token && data.admin) {
          setToken(data.token);
          setAdmin(data.admin);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setInitializing(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = async (email: string, password: string, remember: boolean) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ email, password, remember }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      token?: string;
      admin?: AdminProfile;
      error?: string;
    };
    if (!res.ok || !data.token || !data.admin) {
      throw new Error(data.error || 'Invalid admin credentials.');
    }
    setToken(data.token);
    setAdmin(data.admin);
  };

  const logout = async () => {
    const current = token;
    setToken(null);
    setAdmin(null);
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        ...(current ? { Authorization: `Bearer ${current}` } : {}),
      },
    }).catch(() => {});
  };

  return (
    <AuthContext.Provider value={{ token, admin, initializing, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
