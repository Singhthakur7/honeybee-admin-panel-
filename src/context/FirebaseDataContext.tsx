import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onValue, push, ref, remove, set, update } from 'firebase/database';
import { db } from '../firebase';
import type {
  AdminNotificationRecord,
  AiBotConfig,
  AppConfig,
  MediaItem,
  NormalizedCall,
  NormalizedChatThread,
  NormalizedLike,
  NormalizedTransaction,
  NormalizedUser,
  PromoBanner,
  RawNodeMap,
} from '../types/honybee';
import {
  collectMediaItems,
  DEFAULT_APP_CONFIG,
  isRecord,
  normalizeAdminNotifications,
  normalizeAllCalls,
  normalizeAppConfig,
  normalizeChatsAndUserChats,
  normalizeLikes,
  normalizeTransactions,
  normalizeUser,
} from '../utils/adapters';

interface FirebaseDataContextValue {
  connected: boolean;
  loading: boolean;
  nodeErrors: Record<string, string>;
  dbError: string | null;
  rawNodes: RawNodeMap;
  users: NormalizedUser[];
  userMap: Map<string, NormalizedUser>;
  chats: NormalizedChatThread[];
  likes: NormalizedLike[];
  transactions: NormalizedTransaction[];
  calls: NormalizedCall[];
  liveCallsCount: number;
  appConfig: AppConfig;
  notifications: AdminNotificationRecord[];
  mediaItems: MediaItem[];
  updateUserProfile: (uid: string, patch: Record<string, unknown>) => Promise<void>;
  adjustUserCoins: (params: {
    user: NormalizedUser;
    delta: number;
    reason: string;
  }) => Promise<void>;
  setUserBanState: (uid: string, banned: boolean, reason: string) => Promise<void>;
  deleteUser: (uid: string) => Promise<void>;
  deleteMessage: (rawPath: string) => Promise<void>;
  deleteChatThread: (thread: NormalizedChatThread) => Promise<void>;
  deleteLike: (rawPath: string) => Promise<void>;
  forceEndCall: (call: NormalizedCall) => Promise<void>;
  saveAppConfig: (config: Omit<AppConfig, 'raw' | 'banners' | 'aiBot'>) => Promise<void>;
  saveAiBotConfig: (aiBot: AiBotConfig) => Promise<void>;
  saveBanners: (banners: PromoBanner[]) => Promise<void>;
  updateRawJson: (path: string, value: unknown) => Promise<void>;
  deleteNotificationLog: (id: string) => Promise<void>;
}

const FirebaseDataContext = createContext<FirebaseDataContextValue | null>(null);

export function FirebaseDataProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: React.ReactNode;
}) {
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [nodeErrors, setNodeErrors] = useState<Record<string, string>>({});

  const [rawUsers, setRawUsers] = useState<unknown>(null);
  const [rawChats, setRawChats] = useState<unknown>(null);
  const [rawUserChats, setRawUserChats] = useState<unknown>(null);
  const [rawLikes, setRawLikes] = useState<unknown>(null);
  const [rawTransactions, setRawTransactions] = useState<unknown>(null);
  const [rawCalls, setRawCalls] = useState<unknown>(null);
  const [rawCallLogs, setRawCallLogs] = useState<unknown>(null);
  const [rawCallHistory, setRawCallHistory] = useState<unknown>(null);
  const [rawAppConfig, setRawAppConfig] = useState<unknown>(null);
  const [rawNotifications, setRawNotifications] = useState<unknown>(null);

  const initializedConfigRef = useRef(false);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setNodeErrors({});
    let loadedNodes = 0;
    const totalInitialNodes = 8;
    const markLoaded = () => {
      loadedNodes += 1;
      if (loadedNodes >= totalInitialNodes) {
        setLoading(false);
      }
    };

    const clearNodeError = (nodeName: string) => {
      setNodeErrors((prev) => {
        if (!(nodeName in prev)) return prev;
        const copy = { ...prev };
        delete copy[nodeName];
        return copy;
      });
    };

    const recordNodeError = (nodeName: string, countLoad: boolean) => (err: Error) => {
      const msg = err?.message || 'Permission denied or connection error';
      setNodeErrors((prev) => ({ ...prev, [nodeName]: msg }));
      if (countLoad) markLoaded();
    };

    const unsubs: Array<() => void> = [];

    unsubs.push(
      onValue(ref(db, '.info/connected'), (snap) => {
        setConnected(Boolean(snap.val()));
      })
    );

    unsubs.push(
      onValue(
        ref(db, 'users'),
        (snap) => {
          clearNodeError('users');
          setRawUsers(snap.val());
          markLoaded();
        },
        recordNodeError('users', true)
      )
    );

    unsubs.push(
      onValue(
        ref(db, 'chats'),
        (snap) => {
          clearNodeError('chats');
          setRawChats(snap.val());
          markLoaded();
        },
        recordNodeError('chats', true)
      )
    );

    unsubs.push(
      onValue(
        ref(db, 'userChats'),
        (snap) => {
          clearNodeError('userChats');
          setRawUserChats(snap.val());
          markLoaded();
        },
        recordNodeError('userChats', true)
      )
    );

    unsubs.push(
      onValue(
        ref(db, 'likes'),
        (snap) => {
          clearNodeError('likes');
          setRawLikes(snap.val());
          markLoaded();
        },
        recordNodeError('likes', true)
      )
    );

    unsubs.push(
      onValue(
        ref(db, 'transactions'),
        (snap) => {
          clearNodeError('transactions');
          setRawTransactions(snap.val());
          markLoaded();
        },
        recordNodeError('transactions', true)
      )
    );

    unsubs.push(
      onValue(
        ref(db, 'calls'),
        (snap) => {
          clearNodeError('calls');
          setRawCalls(snap.val());
          markLoaded();
        },
        recordNodeError('calls', true)
      )
    );

    unsubs.push(
      onValue(
        ref(db, 'callLogs'),
        (snap) => {
          clearNodeError('callLogs');
          setRawCallLogs(snap.val());
        },
        recordNodeError('callLogs', false)
      )
    );

    unsubs.push(
      onValue(
        ref(db, 'callHistory'),
        (snap) => {
          clearNodeError('callHistory');
          setRawCallHistory(snap.val());
        },
        recordNodeError('callHistory', false)
      )
    );

    unsubs.push(
      onValue(
        ref(db, 'appConfig'),
        (snap) => {
          clearNodeError('appConfig');
          const val = snap.val();
          setRawAppConfig(val);
          markLoaded();
          if (val === null && !initializedConfigRef.current) {
            initializedConfigRef.current = true;
            void update(ref(db, 'appConfig'), {
              maintenanceMode: DEFAULT_APP_CONFIG.maintenanceMode,
              maintenanceMessage: DEFAULT_APP_CONFIG.maintenanceMessage,
              welcomeBonusCoins: DEFAULT_APP_CONFIG.welcomeBonusCoins,
              referralRewardCoins: DEFAULT_APP_CONFIG.referralRewardCoins,
              voiceCallCoinsPerMin: DEFAULT_APP_CONFIG.voiceCallCoinsPerMin,
              videoCallCoinsPerMin: DEFAULT_APP_CONFIG.videoCallCoinsPerMin,
              minAppVersion: DEFAULT_APP_CONFIG.minAppVersion,
              forceUpdate: DEFAULT_APP_CONFIG.forceUpdate,
              appDownloadUrl: DEFAULT_APP_CONFIG.appDownloadUrl,
              supportEmail: DEFAULT_APP_CONFIG.supportEmail,
              supportWhatsapp: DEFAULT_APP_CONFIG.supportWhatsapp,
              privacyPolicyUrl: DEFAULT_APP_CONFIG.privacyPolicyUrl,
            }).catch(() => {});
          }
        },
        recordNodeError('appConfig', true)
      )
    );

    unsubs.push(
      onValue(
        ref(db, 'adminNotifications'),
        (snap) => {
          clearNodeError('adminNotifications');
          setRawNotifications(snap.val());
          markLoaded();
        },
        recordNodeError('adminNotifications', true)
      )
    );

    const timer = window.setTimeout(() => setLoading(false), 3500);

    return () => {
      window.clearTimeout(timer);
      unsubs.forEach((fn) => fn());
    };
  }, [enabled]);

  const dbError = useMemo(() => {
    const entries = Object.entries(nodeErrors);
    if (entries.length === 0) return null;
    const isPermDenied = entries.some(([, msg]) =>
      msg.toLowerCase().includes('permission_denied') ||
      msg.toLowerCase().includes('permission denied')
    );
    const affected = entries.map(([k]) => `/${k}`).join(', ');
    if (isPermDenied) {
      return `Firebase Permission Denied on ${affected} — Please update your Firebase Realtime Database Rules to allow read/write access.`;
    }
    return `Firebase Realtime Database error on ${affected}: ${entries[0][1]}`;
  }, [nodeErrors]);

  const rawNodes: RawNodeMap = useMemo(
    () => ({
      users: rawUsers,
      chats: rawChats,
      userChats: rawUserChats,
      likes: rawLikes,
      transactions: rawTransactions,
      calls: rawCalls,
      callLogs: rawCallLogs,
      callHistory: rawCallHistory,
      appConfig: rawAppConfig,
      adminNotifications: rawNotifications,
    }),
    [
      rawUsers,
      rawChats,
      rawUserChats,
      rawLikes,
      rawTransactions,
      rawCalls,
      rawCallLogs,
      rawCallHistory,
      rawAppConfig,
      rawNotifications,
    ]
  );

  const users = useMemo(() => {
    if (!isRecord(rawUsers)) return [];
    return Object.entries(rawUsers)
      .map(([uid, val]) => normalizeUser(uid, val))
      .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
  }, [rawUsers]);

  const userMap = useMemo(() => {
    const map = new Map<string, NormalizedUser>();
    for (const u of users) map.set(u.uid, u);
    return map;
  }, [users]);

  const chats = useMemo(
    () => normalizeChatsAndUserChats(rawChats, rawUserChats),
    [rawChats, rawUserChats]
  );

  const likes = useMemo(() => normalizeLikes(rawLikes), [rawLikes]);

  const transactions = useMemo(
    () => normalizeTransactions(rawTransactions),
    [rawTransactions]
  );

  const calls = useMemo(
    () =>
      normalizeAllCalls({
        rawCalls,
        rawCallLogs,
        rawCallHistory,
        chats,
      }),
    [rawCalls, rawCallLogs, rawCallHistory, chats]
  );

  const liveCallsCount = useMemo(() => calls.filter((c) => c.isLive).length, [calls]);

  const appConfig = useMemo(() => normalizeAppConfig(rawAppConfig), [rawAppConfig]);

  const notifications = useMemo(
    () => normalizeAdminNotifications(rawNotifications),
    [rawNotifications]
  );

  const mediaItems = useMemo(() => collectMediaItems(users, chats), [users, chats]);

  const updateUserProfile = async (uid: string, patch: Record<string, unknown>) => {
    await update(ref(db, `users/${uid}`), {
      ...patch,
      updatedAt: Date.now(),
    });
  };

  const adjustUserCoins = async ({
    user,
    delta,
    reason,
  }: {
    user: NormalizedUser;
    delta: number;
    reason: string;
  }) => {
    const nextBalance = Math.max(0, Math.round(user.coins + delta));
    const txRef = push(ref(db, 'transactions'));
    const txKey = txRef.key;
    const isDebit = delta < 0;
    const now = Date.now();

    const updates: Record<string, unknown> = {
      [`users/${user.uid}/${user.coinKey}`]: nextBalance,
      [`users/${user.uid}/updatedAt`]: now,
    };
    if (user.coinKey !== 'coins') {
      updates[`users/${user.uid}/coins`] = nextBalance;
    }

    if (txKey) {
      updates[`transactions/${txKey}`] = {
        uid: user.uid,
        userId: user.uid,
        amount: Math.abs(Math.round(delta)),
        type: isDebit ? 'admin_debit' : 'admin_credit',
        reason: reason.trim() || (isDebit ? 'Admin coin deduction' : 'Admin coin credit'),
        balanceBefore: user.coins,
        balanceAfter: nextBalance,
        timestamp: now,
        createdAt: now,
      };
    }

    await update(ref(db), updates);
  };

  const setUserBanState = async (uid: string, banned: boolean, reason: string) => {
    await update(ref(db, `users/${uid}`), {
      isBanned: banned,
      banned,
      banReason: banned ? reason.trim() || 'Violated community guidelines' : '',
      bannedAt: banned ? Date.now() : null,
      updatedAt: Date.now(),
    });
  };

  const deleteUser = async (uid: string) => {
    await remove(ref(db, `users/${uid}`));
  };

  const deleteMessage = async (rawPath: string) => {
    await remove(ref(db, rawPath));
  };

  const deleteChatThread = async (thread: NormalizedChatThread) => {
    const ops: Promise<void>[] = [];
    if (thread.source === 'chats' || thread.source === 'both') {
      ops.push(remove(ref(db, `chats/${thread.chatId}`)));
    }
    if (thread.source === 'userChats') {
      ops.push(remove(ref(db, thread.rawPath)));
    }
    if (thread.participants.length === 2) {
      const [a, b] = thread.participants;
      ops.push(remove(ref(db, `userChats/${a}/${b}`)).catch(() => {}));
      ops.push(remove(ref(db, `userChats/${b}/${a}`)).catch(() => {}));
      ops.push(remove(ref(db, `userChats/${a}/${thread.chatId}`)).catch(() => {}));
      ops.push(remove(ref(db, `userChats/${b}/${thread.chatId}`)).catch(() => {}));
    }
    await Promise.all(ops);
  };

  const deleteLike = async (rawPath: string) => {
    await remove(ref(db, rawPath));
  };

  const forceEndCall = async (call: NormalizedCall) => {
    await remove(ref(db, call.rawPath));
  };

  const saveAppConfig = async (config: Omit<AppConfig, 'raw' | 'banners' | 'aiBot'>) => {
    await update(ref(db, 'appConfig'), {
      ...config,
      updatedAt: Date.now(),
    });
  };

  const saveAiBotConfig = async (aiBot: AiBotConfig) => {
    await update(ref(db, 'appConfig/aiBot'), {
      enabled: aiBot.enabled,
      autoGreetOnLogin: aiBot.autoGreetOnLogin,
      apiBaseUrl: aiBot.apiBaseUrl.trim(),
      apiKey: aiBot.apiKey.trim(),
      model: aiBot.model.trim(),
      updatedAt: Date.now(),
    });
  };

  const saveBanners = async (banners: PromoBanner[]) => {
    const mapObj: Record<string, PromoBanner> = {};
    banners.forEach((b, idx) => {
      mapObj[b.id] = { ...b, order: idx };
    });
    await set(ref(db, 'appConfig/banners'), mapObj);
  };

  const updateRawJson = async (path: string, value: unknown) => {
    if (!path || path.includes('..') || path.startsWith('/')) {
      throw new Error('Invalid database path');
    }
    await set(ref(db, path), value);
  };

  const deleteNotificationLog = async (id: string) => {
    await remove(ref(db, `adminNotifications/${id}`));
  };

  const value: FirebaseDataContextValue = {
    connected,
    loading,
    nodeErrors,
    dbError,
    rawNodes,
    users,
    userMap,
    chats,
    likes,
    transactions,
    calls,
    liveCallsCount,
    appConfig,
    notifications,
    mediaItems,
    updateUserProfile,
    adjustUserCoins,
    setUserBanState,
    deleteUser,
    deleteMessage,
    deleteChatThread,
    deleteLike,
    forceEndCall,
    saveAppConfig,
    saveAiBotConfig,
    saveBanners,
    updateRawJson,
    deleteNotificationLog,
  };

  return (
    <FirebaseDataContext.Provider value={value}>
      {children}
    </FirebaseDataContext.Provider>
  );
}

export function useFirebaseData(): FirebaseDataContextValue {
  const ctx = useContext(FirebaseDataContext);
  if (!ctx) {
    throw new Error('useFirebaseData must be used inside FirebaseDataProvider');
  }
  return ctx;
}
