import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { toSafeErrorMessage } from '../../utils/apiError';
import { applyAdminTheme, getStoredAdminTheme } from '../../utils/theme';
import { BrandMark } from '../ui/BrandMark';

export function LoginGate() {
  const { initializing, runtimeConfig, login } = useAuth();
  const [email, setEmail] = useState<string>(runtimeConfig.adminEmail);
  const [emailTouched, setEmailTouched] = useState(false);
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    applyAdminTheme(getStoredAdminTheme());
  }, []);

  useEffect(() => {
    if (!emailTouched && runtimeConfig.adminEmail) {
      setEmail(runtimeConfig.adminEmail);
    }
  }, [runtimeConfig.adminEmail, emailTouched]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password.trim(), remember);
    } catch (err) {
      setError(toSafeErrorMessage(err, 'Sign in failed. Please check your email and password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-[#090B10] px-4 py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 h-[380px] w-[620px] -translate-x-1/2 rounded-full bg-amber-500/[0.08] blur-[120px]"
      />

      <div className="relative w-full max-w-md rounded-3xl border border-white/[0.08] bg-[#121216]/90 p-6 sm:p-8 shadow-2xl backdrop-blur-xl">
        <div className="flex items-center gap-3.5">
          <BrandMark className="h-12 w-12 shrink-0" />
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-zinc-100">
              {runtimeConfig.brandName} Admin
            </h1>
            <p className="text-xs text-zinc-400">Management &amp; Moderation Dashboard</p>
          </div>
        </div>

        <div className="mt-6 border-t border-white/[0.07] pt-6">
          {initializing ? (
            <div className="space-y-4 py-4">
              <div className="h-4 w-36 animate-pulse rounded bg-white/[0.06]" />
              <div className="h-11 w-full animate-pulse rounded-xl bg-white/[0.05]" />
              <div className="h-11 w-full animate-pulse rounded-xl bg-white/[0.05]" />
            </div>
          ) : (
            <>
              <div className="mb-5">
                <h2 className="font-display text-lg font-semibold text-zinc-100">
                  Admin Sign In
                </h2>
                <p className="mt-1 text-sm text-zinc-400 leading-relaxed">
                  Sign in with your {runtimeConfig.brandName} administrator account to continue.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="admin-email"
                    className="mb-1.5 block text-xs font-medium text-zinc-300"
                  >
                    Admin Email
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                    <input
                      id="admin-email"
                      type="email"
                      required
                      autoComplete="username"
                      value={email}
                      onChange={(e) => {
                        setEmailTouched(true);
                        setEmail(e.target.value);
                      }}
                      placeholder={runtimeConfig.adminEmail}
                      className="min-h-[46px] w-full rounded-xl border border-white/[0.08] bg-[#09090B] py-2.5 pl-10 pr-4 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="admin-password"
                    className="mb-1.5 block text-xs font-medium text-zinc-300"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                    <input
                      id="admin-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter admin password"
                      className="min-h-[46px] w-full rounded-xl border border-white/[0.08] bg-[#09090B] py-2.5 pl-10 pr-12 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-300"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <label className="inline-flex min-h-[40px] items-center gap-2.5 text-xs text-zinc-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="h-4 w-4 rounded border-white/20 bg-[#09090B] accent-amber-500"
                  />
                  Keep me signed in
                </label>

                {error && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300 leading-relaxed">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-2 min-h-[48px] w-full rounded-xl bg-amber-500 px-4 py-3 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
                >
                  {submitting ? 'Signing in...' : 'Sign In'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
