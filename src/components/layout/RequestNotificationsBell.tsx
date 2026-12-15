import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import {
  Bell,
  CheckCheck,
  ChevronRight,
  Coins,
  Crown,
  Inbox,
  Wallet,
  X,
} from 'lucide-react';
import { db } from '../../firebase';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import type {
  HostApplication,
  HostWithdrawal,
  RechargeRequest,
} from '../../types/honybee';
import {
  formatNumber,
  formatTimestamp,
  normalizeHostApplications,
  normalizeHostWithdrawals,
  normalizeRechargeRequests,
} from '../../utils/adapters';

export type RequestNotificationCategory = 'host' | 'payment' | 'withdrawal';

export interface RequestNotificationItem {
  key: string;
  id: string;
  category: RequestNotificationCategory;
  requesterName: string;
  requesterId: string;
  subtitle: string;
  amountLabel?: string;
  timestamp: number;
}

interface RequestNotificationsBellProps {
  onSelectRequest: (category: RequestNotificationCategory) => void;
}

const SEEN_STORAGE_KEY = 'honeybee_admin_seen_request_keys_v1';

function loadSeenKeys(): Set<string> {
  try {
    const raw = window.localStorage.getItem(SEEN_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((v): v is string => typeof v === 'string').slice(-500));
    }
    return new Set();
  } catch {
    return new Set();
  }
}

function saveSeenKeys(keys: Set<string>) {
  try {
    const arr = Array.from(keys).slice(-500);
    window.localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(arr));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function RequestNotificationsBell({ onSelectRequest }: RequestNotificationsBellProps) {
  const { userMap } = useFirebaseData();
  const { toast } = useToast();

  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | RequestNotificationCategory>('all');

  const [pendingHosts, setPendingHosts] = useState<HostApplication[]>([]);
  const [pendingPayments, setPendingPayments] = useState<RechargeRequest[]>([]);
  const [pendingWithdrawals, setPendingWithdrawals] = useState<HostWithdrawal[]>([]);
  const [seenKeys, setSeenKeys] = useState<Set<string>>(() => loadSeenKeys());

  const containerRef = useRef<HTMLDivElement | null>(null);
  const userMapRef = useRef(userMap);
  const toastRef = useRef(toast);

  // Per-node initial hydration guards so existing pending requests never trigger false login toasts
  const hostHydratedRef = useRef(false);
  const paymentHydratedRef = useRef(false);
  const withdrawalHydratedRef = useRef(false);

  const knownHostIdsRef = useRef<Set<string>>(new Set());
  const knownPaymentIdsRef = useRef<Set<string>>(new Set());
  const knownWithdrawalIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    userMapRef.current = userMap;
  }, [userMap]);

  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  // Read-only real-time Firebase listeners for Host, Payment/Recharge, and Withdrawal requests
  useEffect(() => {
    const resolveName = (uid: string, fallbackName: string) => {
      const fromUsers = uid ? userMapRef.current.get(uid)?.name : undefined;
      if (fromUsers && fromUsers !== 'Unnamed User') return fromUsers;
      if (fallbackName && fallbackName.trim()) return fallbackName.trim();
      return uid ? `User ${uid.slice(0, 8)}` : 'App Member';
    };

    const unsubHost = onValue(
      ref(db, 'hostApplications'),
      (snap) => {
        const list = normalizeHostApplications(snap.val()).filter((a) => a.status === 'pending');
        setPendingHosts(list);

        if (!hostHydratedRef.current) {
          hostHydratedRef.current = true;
          list.forEach((item) => knownHostIdsRef.current.add(item.id));
          return;
        }

        const fresh = list.filter((item) => !knownHostIdsRef.current.has(item.id));
        list.forEach((item) => knownHostIdsRef.current.add(item.id));

        fresh.slice(0, 3).forEach((item) => {
          const name = resolveName(item.uid, item.userName);
          const actionLabel = item.type === 'tier_upgrade' ? 'Host Upgrade Request' : 'Host Request';
          toastRef.current(
            'info',
            `New ${actionLabel} from ${name}`,
            item.amountInr > 0
              ? `Fee ₹${formatNumber(item.amountInr)} · Tap the bell to review.`
              : 'Tap the notification bell to review and approve.'
          );
        });
      },
      () => {
        // Read-only listener: silently ignore permission/network errors here (handled globally)
      }
    );

    const unsubPayment = onValue(
      ref(db, 'rechargeRequests'),
      (snap) => {
        const list = normalizeRechargeRequests(snap.val()).filter((r) => r.status === 'pending');
        setPendingPayments(list);

        if (!paymentHydratedRef.current) {
          paymentHydratedRef.current = true;
          list.forEach((item) => knownPaymentIdsRef.current.add(item.id));
          return;
        }

        const fresh = list.filter((item) => !knownPaymentIdsRef.current.has(item.id));
        list.forEach((item) => knownPaymentIdsRef.current.add(item.id));

        fresh.slice(0, 3).forEach((item) => {
          const name = resolveName(item.uid, item.userName);
          const totalCoins = (item.coins || 0) + (item.bonusCoins || 0);
          toastRef.current(
            'info',
            `New Payment Request from ${name}`,
            `₹${formatNumber(item.amountInr)} for ${formatNumber(totalCoins)} coins.`
          );
        });
      },
      () => {
        // Read-only listener
      }
    );

    const unsubWithdrawal = onValue(
      ref(db, 'hostWithdrawals'),
      (snap) => {
        const list = normalizeHostWithdrawals(snap.val()).filter((w) => w.status === 'pending');
        setPendingWithdrawals(list);

        if (!withdrawalHydratedRef.current) {
          withdrawalHydratedRef.current = true;
          list.forEach((item) => knownWithdrawalIdsRef.current.add(item.id));
          return;
        }

        const fresh = list.filter((item) => !knownWithdrawalIdsRef.current.has(item.id));
        list.forEach((item) => knownWithdrawalIdsRef.current.add(item.id));

        fresh.slice(0, 3).forEach((item) => {
          const name = resolveName(item.uid, item.userName);
          toastRef.current(
            'info',
            `New Withdrawal Request from ${name}`,
            `Payout of ₹${formatNumber(item.amountInr)} awaiting approval.`
          );
        });
      },
      () => {
        // Read-only listener
      }
    );

    return () => {
      unsubHost();
      unsubPayment();
      unsubWithdrawal();
    };
  }, []);

  // Close dropdown on outside click or Escape key
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const notifications = useMemo<RequestNotificationItem[]>(() => {
    const items: RequestNotificationItem[] = [];

    pendingHosts.forEach((app) => {
      const userObj = app.uid ? userMap.get(app.uid) : undefined;
      const name =
        (userObj?.name && userObj.name !== 'Unnamed User' ? userObj.name : '') ||
        app.userName ||
        'Applicant';
      items.push({
        key: `host:${app.id}`,
        id: app.id,
        category: 'host',
        requesterName: name,
        requesterId: app.uid || app.id,
        subtitle:
          app.type === 'tier_upgrade'
            ? `Host tier upgrade (${app.targetTier || app.requestedTier || 'Upgrade'})`
            : 'New host registration application',
        amountLabel: app.amountInr > 0 ? `₹${formatNumber(app.amountInr)}` : undefined,
        timestamp: app.createdAt ?? app.updatedAt ?? 0,
      });
    });

    pendingPayments.forEach((req) => {
      const userObj = req.uid ? userMap.get(req.uid) : undefined;
      const name =
        (userObj?.name && userObj.name !== 'Unnamed User' ? userObj.name : '') ||
        req.userName ||
        'Member';
      const totalCoins = (req.coins || 0) + (req.bonusCoins || 0);
      items.push({
        key: `payment:${req.id}`,
        id: req.id,
        category: 'payment',
        requesterName: name,
        requesterId: req.uid || req.id,
        subtitle:
          totalCoins > 0
            ? `${req.packTitle || 'Coin Pack'} · ${formatNumber(totalCoins)} coins`
            : req.packTitle || 'Coin recharge request',
        amountLabel: req.amountInr > 0 ? `₹${formatNumber(req.amountInr)}` : undefined,
        timestamp: req.createdAt ?? req.updatedAt ?? 0,
      });
    });

    pendingWithdrawals.forEach((w) => {
      const userObj = w.uid ? userMap.get(w.uid) : undefined;
      const name =
        (userObj?.name && userObj.name !== 'Unnamed User' ? userObj.name : '') ||
        w.userName ||
        'Host';
      items.push({
        key: `withdrawal:${w.id}`,
        id: w.id,
        category: 'withdrawal',
        requesterName: name,
        requesterId: w.uid || w.id,
        subtitle: w.upiId ? `UPI: ${w.upiId}` : w.bankDetails ? 'Bank transfer payout' : 'Host payout request',
        amountLabel: `₹${formatNumber(w.amountInr)}`,
        timestamp: w.createdAt ?? w.updatedAt ?? 0,
      });
    });

    return items.sort((a, b) => b.timestamp - a.timestamp);
  }, [pendingHosts, pendingPayments, pendingWithdrawals, userMap]);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !seenKeys.has(item.key)).length,
    [notifications, seenKeys]
  );

  const totalPendingCount = notifications.length;

  const filteredItems = useMemo(() => {
    if (filter === 'all') return notifications;
    return notifications.filter((item) => item.category === filter);
  }, [notifications, filter]);

  const markItemSeen = (key: string) => {
    setSeenKeys((prev) => {
      if (prev.has(key)) return prev;
      const next = new Set(prev);
      next.add(key);
      saveSeenKeys(next);
      return next;
    });
  };

  const markAllSeen = () => {
    setSeenKeys((prev) => {
      const next = new Set(prev);
      notifications.forEach((item) => next.add(item.key));
      saveSeenKeys(next);
      return next;
    });
  };

  const handleItemClick = (item: RequestNotificationItem) => {
    markItemSeen(item.key);
    setOpen(false);
    onSelectRequest(item.category);
  };

  const badgeCount = unreadCount > 0 ? unreadCount : totalPendingCount;
  const hasUnread = unreadCount > 0;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={
          totalPendingCount > 0
            ? `Notifications: ${unreadCount} unread, ${totalPendingCount} pending requests`
            : 'Notifications: no pending requests'
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`relative inline-flex min-h-[40px] min-w-[40px] md:min-h-[36px] md:min-w-[36px] items-center justify-center rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
          open
            ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
            : 'border-white/[0.08] bg-[#121216] text-zinc-300 hover:border-amber-500/40 hover:text-amber-400'
        }`}
      >
        <Bell className={`h-4 w-4 ${hasUnread ? 'text-amber-400' : ''}`} />
        {badgeCount > 0 && (
          <span
            className={`absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold tabular-nums shadow-sm ${
              hasUnread
                ? 'bg-rose-500 text-white ring-2 ring-[#090B10]'
                : 'bg-amber-500 text-zinc-950 ring-2 ring-[#090B10]'
            }`}
          >
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Pending request notifications"
          className="fixed inset-x-3 top-[60px] z-[85] flex max-h-[76dvh] flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0F121A]/98 shadow-2xl backdrop-blur-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+10px)] sm:w-[410px]"
        >
          {/* Dropdown Header */}
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-sm font-semibold text-zinc-100">
                  Pending Requests
                </h2>
                {totalPendingCount > 0 && (
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                    {totalPendingCount}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                {unreadCount > 0
                  ? `${unreadCount} unread alert${unreadCount === 1 ? '' : 's'} · Tap any item to open`
                  : totalPendingCount > 0
                    ? 'All pending items viewed · Tap to review'
                    : 'All caught up'}
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllSeen}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:bg-white/[0.1] hover:text-zinc-100 transition-colors"
                >
                  <CheckCheck className="h-3.5 w-3.5 text-amber-400" />
                  Mark read
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Category Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto border-b border-white/[0.06] px-3 py-2">
            {(
              [
                { key: 'all' as const, label: 'All', count: totalPendingCount },
                { key: 'host' as const, label: 'Hosts', count: pendingHosts.length },
                { key: 'payment' as const, label: 'Payments', count: pendingPayments.length },
                { key: 'withdrawal' as const, label: 'Withdrawals', count: pendingWithdrawals.length },
              ] as const
            ).map((chip) => {
              const active = filter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setFilter(chip.key)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-amber-500 text-zinc-950'
                      : 'bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08] hover:text-zinc-100'
                  }`}
                >
                  <span>{chip.label}</span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      active ? 'text-zinc-950/80' : 'text-zinc-400'
                    }`}
                  >
                    {chip.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Notification Feed */}
          <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
            {filteredItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/[0.04] text-zinc-500">
                  <Inbox className="h-5 w-5" />
                </div>
                <p className="text-sm font-medium text-zinc-300">No pending requests</p>
                <p className="text-xs text-zinc-500">
                  New Host, Payment, and Withdrawal requests will appear here live.
                </p>
              </div>
            ) : (
              filteredItems.map((item) => {
                const isUnread = !seenKeys.has(item.key);
                const categoryMeta =
                  item.category === 'host'
                    ? {
                        label: 'Host Request',
                        icon: Crown,
                        badgeClass: 'bg-amber-500/15 text-amber-300 border border-amber-500/25',
                        iconWrap: 'bg-amber-500/15 text-amber-300',
                      }
                    : item.category === 'payment'
                      ? {
                          label: 'Payment',
                          icon: Coins,
                          badgeClass:
                            'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25',
                          iconWrap: 'bg-emerald-500/15 text-emerald-300',
                        }
                      : {
                          label: 'Withdrawal',
                          icon: Wallet,
                          badgeClass: 'bg-rose-500/15 text-rose-300 border border-rose-500/25',
                          iconWrap: 'bg-rose-500/15 text-rose-300',
                        };
                const Icon = categoryMeta.icon;

                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={`group flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.04] ${
                      isUnread ? 'bg-amber-500/[0.04]' : ''
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${categoryMeta.iconWrap}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${categoryMeta.badgeClass}`}
                          >
                            {categoryMeta.label}
                          </span>
                          {isUnread && (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full bg-rose-500"
                              aria-label="Unread"
                            />
                          )}
                        </div>
                        {item.amountLabel && (
                          <span className="font-mono text-xs font-bold text-zinc-100 tabular-nums">
                            {item.amountLabel}
                          </span>
                        )}
                      </div>

                      <p className="truncate text-sm font-semibold text-zinc-100 group-hover:text-amber-300 transition-colors">
                        {item.requesterName}
                      </p>

                      <p className="truncate text-xs text-zinc-400">{item.subtitle}</p>

                      <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] text-zinc-500">
                        <span className="truncate font-mono">
                          ID: {item.requesterId.slice(0, 12)}
                        </span>
                        <span className="shrink-0 tabular-nums">
                          {item.timestamp ? formatTimestamp(item.timestamp) : 'Just now'}
                        </span>
                      </div>
                    </div>

                    <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-zinc-600 group-hover:text-amber-400 transition-colors" />
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
