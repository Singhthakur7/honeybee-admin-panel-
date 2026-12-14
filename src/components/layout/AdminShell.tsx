import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  Bell,
  Bot,
  ChevronLeft,
  ChevronRight,
  Coins,
  Crown,
  Database,
  Gift,
  Heart,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  PhoneCall,
  Settings,
  Smartphone,
  Sun,
  Tags,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import type { ModuleKey } from '../../types/honybee';
import { useAuth } from '../../context/AuthContext';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { BrandMark } from '../ui/BrandMark';

interface NavItem {
  key: ModuleKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  count?: number;
  attentionCount?: number;
}

interface NavGroup {
  groupLabel: string;
  items: NavItem[];
}

interface AdminShellProps {
  activeModule: ModuleKey;
  onSelectModule: (mod: ModuleKey) => void;
  children: React.ReactNode;
}

const MODULE_TITLES: Record<ModuleKey, string> = {
  overview: 'Daily Business Overview',
  users: 'Users, Hosts & Profile Directory',
  categories: 'Room & Mood Categories',
  monetization: 'Coin Pricing, Recharge Packs & WhatsApp Agency',
  giftsStore: 'Chat Gifts & Virtual Store',
  aiChatbots: 'AI Companions & Voice Assistants',
  hosts: 'Hosts, Approvals, Income & Withdrawals',
  chats: 'Live Chats & Photo Moderation',
  likes: 'Likes & Mutual Matches',
  transactions: 'Wallet History & Manual Coin Adjustments',
  calls: 'Voice & Video Call History',
  media: 'In-App Promo Banners & Media Gallery',
  push: 'Send App Push Notifications',
  appUpdate: 'App Update (APK Release)',
  dbExplorer: 'Database Backup & Technical Inspector',
  settings: 'App Settings, Theme & Rules',
};

const THEME_STORAGE_KEY = 'honeybee_admin_theme';

export function AdminShell({ activeModule, onSelectModule, children }: AdminShellProps) {
  const { admin, runtimeConfig, logout } = useAuth();
  const {
    connected,
    dbError,
    users,
    chats,
    calls,
    likes,
    transactions,
    appConfig,
    aiPersonas,
    hostApplications,
    hostWithdrawals,
    rechargeRequests,
  } = useFirebaseData();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [adminTheme, setAdminTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (adminTheme === 'light') {
      root.classList.add('light-mode');
      root.classList.remove('dark');
    } else {
      root.classList.remove('light-mode');
      root.classList.add('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, adminTheme);
    } catch {
      // Ignore storage restrictions
    }
  }, [adminTheme]);

  const pendingHostAppsCount = hostApplications.filter((a) => a.status === 'pending').length;
  const pendingWithdrawalsCount = hostWithdrawals.filter((w) => w.status === 'pending').length;
  const pendingRechargesCount = rechargeRequests.filter((r) => r.status === 'pending').length;
  const totalHostAttentionCount = pendingHostAppsCount + pendingWithdrawalsCount;
  const totalAttentionToday = totalHostAttentionCount + pendingRechargesCount;

  const activeBotsCount =
    aiPersonas.length > 0 ? aiPersonas.length : users.filter((u) => u.isAiBot).length;

  const navGroups: NavGroup[] = [
    {
      groupLabel: 'Overview',
      items: [
        {
          key: 'overview',
          label: 'Daily Dashboard',
          icon: LayoutDashboard,
          attentionCount: totalAttentionToday > 0 ? totalAttentionToday : undefined,
        },
      ],
    },
    {
      groupLabel: 'People (Hosts, Users & AI)',
      items: [
        {
          key: 'hosts',
          label: 'Hosts, Approvals & Payouts',
          icon: Crown,
          count: users.filter((u) => u.isHost || u.isVerifiedHost).length,
          attentionCount: totalHostAttentionCount > 0 ? totalHostAttentionCount : undefined,
        },
        {
          key: 'users',
          label: 'Users & Profiles',
          icon: Users,
          count: users.length,
        },
        {
          key: 'aiChatbots',
          label: 'AI Companions & Voice',
          icon: Bot,
          count: activeBotsCount,
        },
      ],
    },
    {
      groupLabel: 'Money (Coins, Packs & Ledger)',
      items: [
        {
          key: 'monetization',
          label: 'Coin Pricing & Recharges',
          icon: TrendingUp,
          count: appConfig.coinPacks.length,
          attentionCount: pendingRechargesCount > 0 ? pendingRechargesCount : undefined,
        },
        {
          key: 'transactions',
          label: 'Wallet & Coin History',
          icon: Coins,
          count: transactions.length,
        },
        {
          key: 'giftsStore',
          label: 'Gifts & Profile Store',
          icon: Gift,
          count: appConfig.gifts.length + appConfig.storeItems.length,
        },
      ],
    },
    {
      groupLabel: 'Activity & Moderation',
      items: [
        { key: 'chats', label: 'Live Chats & Photos', icon: MessageSquare, count: chats.length },
        { key: 'calls', label: 'Voice & Video Calls', icon: PhoneCall, count: calls.length },
        { key: 'likes', label: 'Likes & Matches', icon: Heart, count: likes.length },
      ],
    },
    {
      groupLabel: 'App Controls & Settings',
      items: [
        { key: 'appUpdate', label: 'App Update (APK Release)', icon: Smartphone },
        { key: 'push', label: 'Send App Notifications', icon: Bell },
        { key: 'media', label: 'Promo Banners & Ads', icon: ImageIcon, count: appConfig.banners.length },
        { key: 'categories', label: 'Room Categories', icon: Tags, count: appConfig.categories.length },
        { key: 'settings', label: 'App Settings & Rules', icon: Settings },
        { key: 'dbExplorer', label: 'Database Inspector', icon: Database },
      ],
    },
  ];

  const handleNavClick = (key: ModuleKey) => {
    onSelectModule(key);
    setMobileOpen(false);
  };

  const renderNavList = (isCollapsed: boolean) => (
    <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4" aria-label="Main navigation">
      {navGroups.map((group) => (
        <div key={group.groupLabel} className="space-y-1">
          {!isCollapsed && (
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              {group.groupLabel}
            </p>
          )}
          {group.items.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.key;
            const hasAttention = typeof item.attentionCount === 'number' && item.attentionCount > 0;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavClick(item.key)}
                title={
                  isCollapsed
                    ? hasAttention
                      ? `${item.label} (${item.attentionCount} pending)`
                      : item.label
                    : undefined
                }
                className={`group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-amber-500/12 text-amber-400'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                } ${isCollapsed ? 'justify-center px-2' : 'justify-between'}`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active
                        ? 'text-amber-400'
                        : hasAttention
                          ? 'text-amber-400'
                          : 'text-zinc-500 group-hover:text-zinc-300'
                    }`}
                  />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!isCollapsed && (
                  <span className="flex items-center gap-1.5 shrink-0">
                    {hasAttention ? (
                      <span
                        title={`${item.attentionCount} pending approval(s)`}
                        className="rounded-full bg-amber-500 px-2 py-0.5 font-mono text-[11px] font-bold text-zinc-950 tabular-nums"
                      >
                        {item.attentionCount} new
                      </span>
                    ) : (
                      typeof item.count === 'number' && (
                        <span
                          className={`font-mono text-xs tabular-nums ${
                            active ? 'text-amber-300' : 'text-zinc-500'
                          }`}
                        >
                          {item.count}
                        </span>
                      )
                    )}
                  </span>
                )}
                {isCollapsed && hasAttention && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-400" />
                )}
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen w-full bg-[#09090B] text-zinc-100">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:shrink-0 border-r border-white/[0.08] bg-[#0D0D11] transition-[width] duration-200 ${
          collapsed ? 'w-[74px]' : 'w-[262px]'
        }`}
      >
        <div
          className={`flex h-14 items-center border-b border-white/[0.08] px-4 ${
            collapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark className="h-9 w-9 shrink-0" />
            {!collapsed && (
              <span className="font-display text-base font-bold tracking-tight text-zinc-100 whitespace-nowrap">
                {runtimeConfig.brandName} Admin
              </span>
            )}
          </div>
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              className="rounded-lg p-1.5 text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-200 transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        {renderNavList(collapsed)}

        <div className="border-t border-white/[0.08] p-3">
          {collapsed ? (
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                aria-label="Expand sidebar"
                className="flex w-full items-center justify-center rounded-xl p-2 text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-200 transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                title="Logout"
                aria-label="Logout"
                className="flex w-full items-center justify-center rounded-xl p-2 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-400 transition-colors"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 px-2 py-1">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-zinc-200">
                  {admin?.email || 'admin@honeybee.com'}
                </p>
                <p className="text-[11px] text-zinc-500">HoneyBee v2.0 Console</p>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                title="Logout"
                aria-label="Logout"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-zinc-400 hover:bg-rose-500/10 hover:text-rose-400 transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Logout</span>
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[80] flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[82vw] flex-col border-r border-white/[0.08] bg-[#0D0D11]">
            <div className="flex h-14 items-center justify-between border-b border-white/[0.08] px-4">
              <div className="flex items-center gap-2.5">
                <BrandMark className="h-9 w-9 shrink-0" />
                <span className="font-display text-base font-bold tracking-tight text-zinc-100">
                  {runtimeConfig.brandName} Admin
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavList(false)}
            <div className="border-t border-white/[0.08] p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-zinc-200">{admin?.email}</p>
                  <p className="text-[11px] text-zinc-500">{runtimeConfig.brandName} v2.0</p>
                </div>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-rose-400"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Logout
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-white/[0.08] bg-[#09090B]/90 px-4 sm:px-6 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-zinc-500 whitespace-nowrap">
                {runtimeConfig.brandName}
              </span>
              <span className="hidden sm:inline text-zinc-700" aria-hidden="true">
                /
              </span>
              <h1 className="truncate font-display text-sm sm:text-base font-semibold text-zinc-100">
                {MODULE_TITLES[activeModule]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div
              className="flex items-center gap-2 text-xs whitespace-nowrap"
              title="Real-time connection status with the HoneyBee Android App"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  connected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              <span
                className={`hidden md:inline ${
                  connected ? 'text-emerald-400 font-medium' : 'text-amber-400'
                }`}
              >
                {connected ? 'Live App Sync Active' : 'Connecting to App...'}
              </span>
            </div>

            {/* Admin Light / Dark Theme Switch */}
            <button
              type="button"
              onClick={() => setAdminTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              title={`Switch to ${adminTheme === 'dark' ? 'Light' : 'Dark'} mode`}
              aria-label={`Switch to ${adminTheme === 'dark' ? 'Light' : 'Dark'} mode`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#121216] px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-amber-500/40 hover:text-amber-400 transition-colors whitespace-nowrap"
            >
              {adminTheme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void logout()}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#121216] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-white/[0.15] hover:text-zinc-100 transition-colors whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-x-hidden px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1400px] space-y-6">
            {/* Global Firebase Error Diagnostic Banner */}
            {dbError && (
              <div
                role="alert"
                className="flex flex-col gap-2 rounded-2xl border border-rose-500/40 bg-rose-950/50 px-5 py-4 text-rose-200 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-rose-100">
                      Database Connection Alert
                    </p>
                    <p className="mt-0.5 text-xs text-rose-200/90 leading-relaxed break-words">
                      {dbError}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectModule('dbExplorer')}
                  className="shrink-0 self-start rounded-xl border border-rose-400/35 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-100 hover:bg-rose-500/25 transition-colors sm:self-center whitespace-nowrap"
                >
                  Open Database Inspector
                </button>
              </div>
            )}

            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
