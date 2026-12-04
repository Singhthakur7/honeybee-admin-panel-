import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  getRuntimeConfig,
  loadRuntimePublicConfig,
  subscribeRuntimeConfig,
  type RuntimeAppConfig,
} from '../config';

interface AdminProfile {
  email: string;
  role: 'admin';
}

interface AuthContextValue {
  token: string | null;
  admin: AdminProfile | null;
  runtimeConfig: RuntimeAppConfig;
  initializing: boolean;
  login: (email: string, password: string, remember: boolean) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [runtimeConfig, setRuntimeConfig] = useState<RuntimeAppConfig>(() => getRuntimeConfig());
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    const unsub = subscribeRuntimeConfig(setRuntimeConfig);
    void loadRuntimePublicConfig();
    return unsub;
  }, []);

  // Restore active session on refresh via server-verified HttpOnly cookie
  useEffect(() => {
    let active = true;
    fetch('/api/auth/me', {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    })
      .then(async (res) => {
        if (!active || !res.ok) return;
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('application/json')) return;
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
    let res: Response;
    try {
      res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          email: email.trim(),
          password: password.trim(),
          remember,
        }),
      });
    } catch {
      throw new Error('Login API endpoint not reachable on server');
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error('Login API endpoint not reachable on server');
    }

    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      token?: string;
      email?: string;
      admin?: AdminProfile;
      error?: string;
    } | null;

    if (!data) {
      throw new Error('Login API endpoint not reachable on server');
    }

    if (!res.ok) {
      throw new Error(data.error || `Sign in failed (${res.status}).`);
    }

    if (!data.token) {
      throw new Error('Login API endpoint returned an incomplete response.');
    }

    const resolvedAdmin: AdminProfile = data.admin ?? {
      email: data.email || email.trim().toLowerCase(),
      role: 'admin',
    };

    setToken(data.token);
    setAdmin(resolvedAdmin);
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
    <AuthContext.Provider value={{ token, admin, runtimeConfig, initializing, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
