import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  Bell,
  Bot,
  ChevronLeft,
  ChevronRight,
  Coins,
  Crown,
  FolderKanban,
  Gift,
  Heart,
  Image as ImageIcon,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  PhoneCall,
  Scale,
  Settings,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Tags,
  TrendingUp,
  Users,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import type { ModuleKey } from '../../types/honybee';
import { useAuth } from '../../context/AuthContext';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { applyAdminTheme, getStoredAdminTheme, type AdminThemeMode } from '../../utils/theme';
import { BrandMark } from '../ui/BrandMark';
import {
  RequestNotificationsBell,
  type RequestNotificationCategory,
} from './RequestNotificationsBell';

interface NavItem {
  id: string;
  key: ModuleKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  count?: number;
  attentionCount?: number;
  requestShortcut?: RequestNotificationCategory;
}

interface NavGroup {
  groupLabel: string;
  items: NavItem[];
}

interface AdminShellProps {
  activeModule: ModuleKey;
  activeHostsSubTab?: string;
  onSelectModule: (mod: ModuleKey) => void;
  onJumpToRequest: (category: RequestNotificationCategory) => void;
  children: React.ReactNode;
}

const MODULE_TITLES: Record<ModuleKey, string> = {
  overview: 'Dashboard Overview',
  users: 'Users & Profiles',
  categories: 'Room Categories',
  monetization: 'Coins & Recharge Packs',
  economySettings: 'Coin & Economy Settings',
  meetingAudit: 'Meeting Coin Audit',
  withdrawals: 'Withdrawals',
  giftsStore: 'Gifts & Store',
  aiChatbots: 'AI Companions',
  hosts: 'Hosts & Payouts',
  communities: 'Communities & Broadcasts',
  chats: 'Live Chats & Photos',
  likes: 'Likes & Matches',
  transactions: 'Wallet History',
  calls: 'Voice & Video Calls',
  liveMeetings: 'Live & Meetings',
  media: 'Promo Banners & Media',
  push: 'Push Notifications',
  appUpdate: 'App Updates',
  dbExplorer: 'Live Records Summary',
  settings: 'App Settings',
};

const PRIMARY_BOTTOM_KEYS: ModuleKey[] = ['overview', 'users', 'hosts', 'appUpdate'];

export function AdminShell({
  activeModule,
  activeHostsSubTab,
  onSelectModule,
  onJumpToRequest,
  children,
}: AdminShellProps) {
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
    liveStreams,
    liveMeetings,
    communities,
    meetingAuditRows,
  } = useFirebaseData();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [adminTheme, setAdminTheme] = useState<AdminThemeMode>(() => getStoredAdminTheme());

  useEffect(() => {
    applyAdminTheme(adminTheme);
  }, [adminTheme]);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen]);

  const pendingHostAppsCount = hostApplications.filter((a) => a.status === 'pending').length;
  const pendingWithdrawalsCount = hostWithdrawals.filter((w) => w.status === 'pending').length;
  const pendingRechargesCount = rechargeRequests.filter((r) => r.status === 'pending').length;
  const totalHostAttentionCount = pendingHostAppsCount + pendingWithdrawalsCount;
  const totalAttentionToday = totalHostAttentionCount + pendingRechargesCount;

  const aiPersonaIds = new Set(aiPersonas.map((p) => p.id));
  const humanUsersCount = users.filter(
    (u) => !u.isAiBot && u.role.toLowerCase() !== 'ai_bot' && !aiPersonaIds.has(u.uid)
  ).length;
  const activeBotsCount =
    aiPersonas.length > 0 ? aiPersonas.length : users.filter((u) => u.isAiBot).length;
  const activeLiveAndMeetingCount =
    liveStreams.filter((s) => s.status === 'live').length +
    liveMeetings.filter((m) => m.status === 'live').length;

  const navGroups: NavGroup[] = [
    {
      groupLabel: 'Overview',
      items: [
        {
          id: 'overview',
          key: 'overview',
          label: 'Dashboard',
          icon: LayoutDashboard,
          attentionCount: totalAttentionToday > 0 ? totalAttentionToday : undefined,
        },
      ],
    },
    {
      groupLabel: 'People',
      items: [
        {
          id: 'hosts',
          key: 'hosts',
          label: 'Hosts & Approvals',
          icon: Crown,
          count: users.filter((u) => u.isHost || u.isVerifiedHost).length,
          attentionCount: pendingHostAppsCount > 0 ? pendingHostAppsCount : undefined,
        },
        {
          id: 'users',
          key: 'users',
          label: 'Users & Profiles',
          icon: Users,
          count: humanUsersCount,
        },
        {
          id: 'aiChatbots',
          key: 'aiChatbots',
          label: 'AI Companions',
          icon: Bot,
          count: activeBotsCount,
        },
      ],
    },
    {
      groupLabel: 'Revenue & Wallet',
      items: [
        {
          id: 'monetization',
          key: 'monetization',
          label: 'Payments & Coins',
          icon: TrendingUp,
          count: appConfig.coinPacks.length,
          attentionCount: pendingRechargesCount > 0 ? pendingRechargesCount : undefined,
        },
        {
          id: 'economySettings',
          key: 'economySettings',
          label: 'Coin & Economy Settings',
          icon: SlidersHorizontal,
        },
        {
          id: 'withdrawals',
          key: 'withdrawals',
          label: 'Withdrawals',
          icon: Wallet,
          count: hostWithdrawals.length,
          attentionCount: pendingWithdrawalsCount > 0 ? pendingWithdrawalsCount : undefined,
        },
        {
          id: 'meetingAudit',
          key: 'meetingAudit',
          label: 'Meeting Coin Audit',
          icon: Scale,
          count: meetingAuditRows.length,
        },
        {
          id: 'transactions',
          key: 'transactions',
          label: 'Wallet History',
          icon: Coins,
          count: transactions.length,
        },
        {
          id: 'giftsStore',
          key: 'giftsStore',
          label: 'Gifts & Store',
          icon: Gift,
          count: appConfig.gifts.length + appConfig.storeItems.length,
        },
      ],
    },
    {
      groupLabel: 'Activity & Moderation',
      items: [
        {
          id: 'communities',
          key: 'communities',
          label: 'Communities & Broadcasts',
          icon: Megaphone,
          count: communities.length,
        },
        {
          id: 'liveMeetings',
          key: 'liveMeetings',
          label: 'Live & Meetings',
          icon: Video,
          count: liveStreams.length + liveMeetings.length,
          attentionCount: activeLiveAndMeetingCount > 0 ? activeLiveAndMeetingCount : undefined,
        },
        { id: 'chats', key: 'chats', label: 'Live Chats & Photos', icon: MessageSquare, count: chats.length },
        { id: 'calls', key: 'calls', label: 'Voice & Video Calls', icon: PhoneCall, count: calls.length },
        { id: 'likes', key: 'likes', label: 'Likes & Matches', icon: Heart, count: likes.length },
      ],
    },
    {
      groupLabel: 'App & Settings',
      items: [
        { id: 'appUpdate', key: 'appUpdate', label: 'App Updates', icon: Smartphone },
        { id: 'push', key: 'push', label: 'Push Notifications', icon: Bell },
        { id: 'media', key: 'media', label: 'Promo Banners & Media', icon: ImageIcon, count: appConfig.banners.length },
        { id: 'categories', key: 'categories', label: 'Room Categories', icon: Tags, count: appConfig.categories.length },
        { id: 'settings', key: 'settings', label: 'App Settings', icon: Settings },
        { id: 'dbExplorer', key: 'dbExplorer', label: 'Live Records Summary', icon: FolderKanban },
      ],
    },
  ];

  const handleNavClick = (key: ModuleKey, shortcut?: RequestNotificationCategory) => {
    if (shortcut) {
      onJumpToRequest(shortcut);
    } else {
      onSelectModule(key);
    }
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNotificationSelect = (category: RequestNotificationCategory) => {
    onJumpToRequest(category);
    setMobileOpen(false);
    if (category !== 'payment') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const isMoreActive = !PRIMARY_BOTTOM_KEYS.includes(activeModule);

  const renderNavList = (isCollapsed: boolean) => (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Main navigation">
      {navGroups.map((group) => (
        <div key={group.groupLabel} className="space-y-1">
          {!isCollapsed && (
            <p className="px-3 pb-1 text-xs font-medium text-zinc-500">
              {group.groupLabel}
            </p>
          )}
          {group.items.map((item) => {
            const Icon = item.icon;
            const active =
              item.id === 'withdrawals'
                ? activeModule === 'withdrawals' ||
                  (activeModule === 'hosts' && activeHostsSubTab === 'payouts')
                : item.id === 'hosts'
                  ? activeModule === 'hosts' && activeHostsSubTab !== 'payouts'
                  : activeModule === item.key;
            const hasAttention = typeof item.attentionCount === 'number' && item.attentionCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.key, item.requestShortcut)}
                title={
                  isCollapsed
                    ? hasAttention
                      ? `${item.label} (${item.attentionCount} pending)`
                      : item.label
                    : undefined
                }
                className={`group relative flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-amber-500/14 text-amber-400'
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
                        title={`${item.attentionCount} pending`}
                        className="rounded-md bg-amber-500 px-2 py-0.5 font-mono text-[11px] font-bold text-zinc-950 tabular-nums"
                      >
                        {item.attentionCount}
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

  const mobileBottomTabs: Array<{
    key: ModuleKey | 'more';
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { key: 'overview', label: 'Home', icon: LayoutDashboard },
    { key: 'users', label: 'Users', icon: Users },
    {
      key: 'hosts',
      label: 'Hosts',
      icon: Crown,
      badge: totalHostAttentionCount > 0 ? totalHostAttentionCount : undefined,
    },
    { key: 'appUpdate', label: 'Updates', icon: Smartphone },
    {
      key: 'more',
      label: 'More',
      icon: LayoutGrid,
      badge: pendingRechargesCount > 0 ? pendingRechargesCount : undefined,
    },
  ];

  return (
    <div className="flex min-h-screen w-full bg-[#090B10] text-zinc-100">
      {/* Desktop & Tablet Collapsible Sidebar (>= 768px) */}
      <aside
        className={`hidden md:flex md:flex-col md:shrink-0 md:sticky md:top-0 md:h-screen border-r border-white/[0.08] bg-[#0E1118] transition-[width] duration-200 ${
          collapsed ? 'w-[74px]' : 'w-[256px]'
        }`}
      >
        <div
          className={`flex h-16 items-center border-b border-white/[0.08] px-4 ${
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
              className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-200 transition-colors"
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
                className="flex h-10 w-full items-center justify-center rounded-xl text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-200 transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                title="Sign Out"
                aria-label="Sign Out"
                className="flex h-10 w-full items-center justify-center rounded-xl text-zinc-500 hover:bg-rose-500/10 hover:text-rose-400 transition-colors"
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
                <p className="text-[11px] text-zinc-500">Administrator</p>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                title="Sign Out"
                aria-label="Sign Out"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-zinc-400 hover:bg-rose-500/10 hover:text-rose-400 transition-colors whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Slide-Over Menu Drawer (< 768px) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[80] flex md:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-[82vw] max-w-[310px] flex-col border-r border-white/[0.08] bg-[#0E1118] shadow-2xl">
            <div className="flex h-14 items-center justify-between border-b border-white/[0.08] px-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <BrandMark className="h-8 w-8 shrink-0" />
                <span className="truncate font-display text-base font-bold tracking-tight text-zinc-100">
                  {runtimeConfig.brandName} Admin
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {renderNavList(false)}

            <div className="border-t border-white/[0.08] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-zinc-400">Appearance</span>
                <button
                  type="button"
                  onClick={() => setAdminTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/[0.08] bg-[#121216] px-3 py-2 text-xs font-medium text-zinc-200"
                >
                  {adminTheme === 'dark' ? (
                    <>
                      <Sun className="h-4 w-4 text-amber-400" />
                      Light Mode
                    </>
                  ) : (
                    <>
                      <Moon className="h-4 w-4 text-amber-400" />
                      Dark Mode
                    </>
                  )}
                </button>
              </div>
              <div className="flex items-center justify-between gap-3 pt-1 border-t border-white/[0.06]">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-zinc-200">{admin?.email}</p>
                  <p className="text-[11px] text-zinc-500">Administrator</p>
                </div>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/[0.08] bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:text-rose-400"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Top Header (Mobile: 52px compact bar | Desktop: 64px bar) */}
        <header className="sticky top-0 z-30 flex h-[54px] md:h-16 items-center justify-between gap-3 border-b border-white/[0.08] bg-[#090B10]/90 px-3 sm:px-6 backdrop-blur-md">
          {/* Left: Brand (mobile) + Page Title */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => handleNavClick('overview')}
              className="flex items-center gap-2 md:hidden shrink-0"
              aria-label="Go to Dashboard"
            >
              <BrandMark className="h-8 w-8 shrink-0" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="hidden md:inline text-sm text-zinc-500 whitespace-nowrap">
                {runtimeConfig.brandName}
              </span>
              <span className="hidden md:inline text-zinc-700" aria-hidden="true">
                /
              </span>
              <h1 className="truncate font-display text-[15px] md:text-base font-semibold text-zinc-100">
                {MODULE_TITLES[activeModule]}
              </h1>
            </div>
          </div>

          {/* Right: Sync label (desktop), Theme toggle, Menu (mobile) / Sign Out (desktop) */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <span
              className={`hidden lg:inline text-xs font-medium whitespace-nowrap ${
                connected ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {connected ? 'Live Sync On' : 'Reconnecting...'}
            </span>

            <RequestNotificationsBell onSelectRequest={handleNotificationSelect} />

            <button
              type="button"
              onClick={() => setAdminTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              title={`Switch to ${adminTheme === 'dark' ? 'Light' : 'Dark'} mode`}
              aria-label={`Switch to ${adminTheme === 'dark' ? 'Light' : 'Dark'} mode`}
              className="inline-flex min-h-[40px] min-w-[40px] md:min-h-[36px] md:min-w-0 items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#121216] px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-amber-500/40 hover:text-amber-400 transition-colors whitespace-nowrap"
            >
              {adminTheme === 'dark' ? (
                <>
                  <Sun className="h-4 w-4 text-amber-400" />
                  <span className="hidden md:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4 text-amber-400" />
                  <span className="hidden md:inline">Dark</span>
                </>
              )}
            </button>

            {/* Mobile Quick Menu Trigger */}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open all admin sections"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/[0.08] bg-[#121216] text-zinc-200 hover:border-amber-500/40 hover:text-amber-400 transition-colors md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Desktop Sign Out */}
            <button
              type="button"
              onClick={() => void logout()}
              className="hidden md:inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#121216] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-white/[0.15] hover:text-zinc-100 transition-colors whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Content */}
        <main className="flex-1 overflow-x-clip px-4 pt-5 pb-24 sm:px-6 md:py-6 lg:px-8">
          <div className="mx-auto max-w-[1360px] space-y-6">
            {/* Friendly Connection Alert */}
            {dbError && (
              <div
                role="alert"
                className="flex flex-col gap-3 rounded-2xl border border-rose-500/35 bg-rose-950/45 px-5 py-4 text-rose-200 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-rose-100">
                      Live Sync Temporarily Interrupted
                    </p>
                    <p className="mt-0.5 text-xs text-rose-200/90 leading-relaxed">
                      Some live app records could not be loaded right now. Check your internet
                      connection or try refreshing the page.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="min-h-[44px] sm:min-h-[36px] shrink-0 self-start rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-100 hover:bg-rose-500/25 transition-colors sm:self-center whitespace-nowrap"
                >
                  Refresh Page
                </button>
              </div>
            )}

            {children}
          </div>
        </main>
      </div>

      {/* Mobile Native-Style Bottom Navigation Bar (< 768px) */}
      <nav
        aria-label="Primary mobile navigation"
        className="fixed bottom-0 inset-x-0 z-40 border-t border-white/[0.08] bg-[#0E1118]/95 backdrop-blur-xl pb-safe md:hidden"
      >
        <div className="grid h-16 grid-cols-5 items-center px-1">
          {mobileBottomTabs.map((tab) => {
            const Icon = tab.icon;
            const active = tab.key === 'more' ? isMoreActive || mobileOpen : activeModule === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  if (tab.key === 'more') {
                    setMobileOpen(true);
                  } else {
                    handleNavClick(tab.key);
                  }
                }}
                className={`relative flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 transition-colors ${
                  active ? 'text-amber-400' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span className="relative flex items-center justify-center">
                  <Icon className="h-5 w-5" />
                  {typeof tab.badge === 'number' && tab.badge > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 font-mono text-[10px] font-bold text-zinc-950 tabular-nums">
                      {tab.badge > 99 ? '99+' : tab.badge}
                    </span>
                  )}
                </span>
                <span className="text-[11px] font-medium leading-none tracking-tight whitespace-nowrap">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
