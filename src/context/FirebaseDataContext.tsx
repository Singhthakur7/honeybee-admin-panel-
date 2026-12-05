import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onValue, push, ref, remove, set, update } from 'firebase/database';
import { db } from '../firebase';
import type {
  AdminNotificationRecord,
  AiBotConfig,
  AppCategory,
  AppConfig,
  AppThemeConfig,
  ChatGift,
  CoinPack,
  HostApplication,
  HostSettingsConfig,
  HostWithdrawal,
  MediaItem,
  MonetizationConfig,
  NormalizedCall,
  NormalizedChatThread,
  NormalizedLike,
  NormalizedTransaction,
  NormalizedUser,
  PersonaPhoto,
  PromoBanner,
  RawNodeMap,
  ReceptionistConfig,
  StoreItem,
  ViolationRecord,
} from '../types/honybee';
import {
  collectMediaItems,
  DEFAULT_APP_CONFIG,
  DEFAULT_CATEGORIES,
  DEFAULT_STARTER_GIFTS,
  isRecord,
  normalizeAdminNotifications,
  normalizeAllCalls,
  normalizeAppConfig,
  normalizeChatsAndUserChats,
  normalizeHostApplications,
  normalizeHostWithdrawals,
  normalizeLikes,
  normalizePersonaGalleries,
  normalizeTransactions,
  normalizeUser,
  normalizeViolations,
} from '../utils/adapters';

type CoreAppConfigInput = Omit<
  AppConfig,
  | 'raw'
  | 'banners'
  | 'aiBot'
  | 'receptionist'
  | 'theme'
  | 'categories'
  | 'monetization'
  | 'coinPacks'
  | 'gifts'
  | 'storeItems'
  | 'hostSettings'
>;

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
  personaGalleries: Record<string, PersonaPhoto[]>;
  hostApplications: HostApplication[];
  hostWithdrawals: HostWithdrawal[];
  violations: ViolationRecord[];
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
  saveAppConfig: (config: CoreAppConfigInput) => Promise<void>;
  saveAiBotConfig: (aiBot: AiBotConfig) => Promise<void>;
  saveReceptionistConfig: (receptionist: ReceptionistConfig) => Promise<void>;
  saveAppTheme: (theme: AppThemeConfig) => Promise<void>;
  saveBanners: (banners: PromoBanner[]) => Promise<void>;
  seedDefaultCategories: () => Promise<void>;
  saveCategory: (category: AppCategory) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  saveMonetization: (config: MonetizationConfig) => Promise<void>;
  saveCoinPack: (pack: CoinPack) => Promise<void>;
  deleteCoinPack: (id: string) => Promise<void>;
  seedStarterGifts: () => Promise<void>;
  saveChatGift: (gift: ChatGift) => Promise<void>;
  deleteChatGift: (id: string) => Promise<void>;
  saveStoreItem: (item: StoreItem) => Promise<void>;
  deleteStoreItem: (id: string) => Promise<void>;
  addPersonaPhoto: (botId: string, url: string, caption?: string) => Promise<void>;
  deletePersonaPhoto: (botId: string, photoId: string) => Promise<void>;
  saveHostSettings: (settings: HostSettingsConfig) => Promise<void>;
  approveHostApplication: (app: HostApplication) => Promise<{ bonusCreditedTo: string | null }>;
  rejectHostApplication: (appId: string, adminNote: string) => Promise<void>;
  updateHostWithdrawalStatus: (
    id: string,
    status: 'paid' | 'rejected',
    adminNote: string
  ) => Promise<void>;
  createViolation: (params: {
    uid: string;
    userName: string;
    role: 'user' | 'host';
    severity: 'warning' | 'strike' | 'ban';
    reason: string;
    actionTaken: string;
    alsoBanUser?: boolean;
  }) => Promise<void>;
  updateViolationStatus: (id: string, status: 'active' | 'resolved') => Promise<void>;
  deleteViolation: (id: string) => Promise<void>;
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
  const [rawAiPersonas, setRawAiPersonas] = useState<unknown>(null);
  const [rawHostApplications, setRawHostApplications] = useState<unknown>(null);
  const [rawHostWithdrawals, setRawHostWithdrawals] = useState<unknown>(null);
  const [rawViolations, setRawViolations] = useState<unknown>(null);

  const initializedConfigRef = useRef(false);
  const seededCategoriesRef = useRef(false);
  const seededGiftsRef = useRef(false);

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

          // Auto-seed default categories if /appConfig/categories is empty
          const cfgObj = isRecord(val) ? val : {};
          const hasCats = isRecord(cfgObj.categories) && Object.keys(cfgObj.categories).length > 0;
          if (!hasCats && !seededCategoriesRef.current) {
            seededCategoriesRef.current = true;
            const catMap: Record<string, AppCategory> = {};
            DEFAULT_CATEGORIES.forEach((c) => {
              catMap[c.id] = c;
            });
            void set(ref(db, 'appConfig/categories'), catMap).catch(() => {});
          }

          // Auto-seed 6 starter gifts if /appConfig/gifts is empty
          const hasGifts = isRecord(cfgObj.gifts) && Object.keys(cfgObj.gifts).length > 0;
          if (!hasGifts && !seededGiftsRef.current) {
            seededGiftsRef.current = true;
            const giftMap: Record<string, ChatGift> = {};
            DEFAULT_STARTER_GIFTS.forEach((g) => {
              giftMap[g.id] = g;
            });
            void set(ref(db, 'appConfig/gifts'), giftMap).catch(() => {});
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

    // HoneyBee v2.0 live nodes
    unsubs.push(
      onValue(
        ref(db, 'aiPersonas'),
        (snap) => {
          clearNodeError('aiPersonas');
          setRawAiPersonas(snap.val());
        },
        recordNodeError('aiPersonas', false)
      )
    );

    unsubs.push(
      onValue(
        ref(db, 'hostApplications'),
        (snap) => {
          clearNodeError('hostApplications');
          setRawHostApplications(snap.val());
        },
        recordNodeError('hostApplications', false)
      )
    );

    unsubs.push(
      onValue(
        ref(db, 'hostWithdrawals'),
        (snap) => {
          clearNodeError('hostWithdrawals');
          setRawHostWithdrawals(snap.val());
        },
        recordNodeError('hostWithdrawals', false)
      )
    );

    unsubs.push(
      onValue(
        ref(db, 'violations'),
        (snap) => {
          clearNodeError('violations');
          setRawViolations(snap.val());
        },
        recordNodeError('violations', false)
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
    const isPermDenied = entries.some(
      ([, msg]) =>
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
      aiPersonas: rawAiPersonas,
      hostApplications: rawHostApplications,
      hostWithdrawals: rawHostWithdrawals,
      violations: rawViolations,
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
      rawAiPersonas,
      rawHostApplications,
      rawHostWithdrawals,
      rawViolations,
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

  const personaGalleries = useMemo(
    () => normalizePersonaGalleries(rawAiPersonas),
    [rawAiPersonas]
  );

  const hostApplications = useMemo(
    () => normalizeHostApplications(rawHostApplications),
    [rawHostApplications]
  );

  const hostWithdrawals = useMemo(
    () => normalizeHostWithdrawals(rawHostWithdrawals),
    [rawHostWithdrawals]
  );

  const violations = useMemo(() => normalizeViolations(rawViolations), [rawViolations]);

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

  const saveAppConfig = async (config: CoreAppConfigInput) => {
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

  const saveReceptionistConfig = async (receptionist: ReceptionistConfig) => {
    await update(ref(db, 'appConfig/receptionist'), {
      enabled: Boolean(receptionist.enabled),
      geminiApiKey: receptionist.geminiApiKey.trim(),
      voiceName: receptionist.voiceName,
      maxSessionSeconds: Math.max(15, Math.round(Number(receptionist.maxSessionSeconds) || 180)),
      customNotes: receptionist.customNotes.trim(),
      updatedAt: Date.now(),
    });
  };

  const saveAppTheme = async (theme: AppThemeConfig) => {
    await update(ref(db, 'appConfig/theme'), {
      defaultTheme: theme.defaultTheme,
      allowUserThemeSwitch: theme.allowUserThemeSwitch,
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

  const seedDefaultCategories = async () => {
    const catMap: Record<string, AppCategory> = {};
    DEFAULT_CATEGORIES.forEach((c) => {
      catMap[c.id] = c;
    });
    await set(ref(db, 'appConfig/categories'), catMap);
  };

  const saveCategory = async (category: AppCategory) => {
    await set(ref(db, `appConfig/categories/${category.id}`), {
      id: category.id,
      name: category.name.trim(),
      emoji: category.emoji.trim() || '✨',
      subtitle: category.subtitle.trim(),
      sortOrder: Math.round(category.sortOrder),
      isActive: category.isActive,
      updatedAt: Date.now(),
    });
  };

  const deleteCategory = async (id: string) => {
    await remove(ref(db, `appConfig/categories/${id}`));
  };

  const saveMonetization = async (config: MonetizationConfig) => {
    await update(ref(db, 'appConfig/monetization'), {
      ...config,
      updatedAt: Date.now(),
    });
    // Also keep legacy root call rates in sync
    await update(ref(db, 'appConfig'), {
      voiceCallCoinsPerMin: config.voiceCallCoinsPerMin,
      videoCallCoinsPerMin: config.videoCallCoinsPerMin,
    });
  };

  const saveCoinPack = async (pack: CoinPack) => {
    await set(ref(db, `appConfig/coinPacks/${pack.id}`), {
      id: pack.id,
      inrPrice: Math.max(0, Number(pack.inrPrice) || 0),
      coins: Math.max(0, Math.round(Number(pack.coins) || 0)),
      bonusCoins: Math.max(0, Math.round(Number(pack.bonusCoins) || 0)),
      badge: pack.badge.trim(),
      isComboVip: Boolean(pack.isComboVip),
      offerEndsAt: pack.offerEndsAt || null,
      isActive: Boolean(pack.isActive),
      updatedAt: Date.now(),
    });
  };

  const deleteCoinPack = async (id: string) => {
    await remove(ref(db, `appConfig/coinPacks/${id}`));
  };

  const seedStarterGifts = async () => {
    const giftMap: Record<string, ChatGift> = {};
    DEFAULT_STARTER_GIFTS.forEach((g) => {
      giftMap[g.id] = g;
    });
    await set(ref(db, 'appConfig/gifts'), giftMap);
  };

  const saveChatGift = async (gift: ChatGift) => {
    await set(ref(db, `appConfig/gifts/${gift.id}`), {
      id: gift.id,
      name: gift.name.trim(),
      emoji: gift.emoji.trim() || '🎁',
      imageUrl: gift.imageUrl.trim(),
      coinPrice: Math.max(1, Math.round(Number(gift.coinPrice) || 1)),
      isActive: Boolean(gift.isActive),
      updatedAt: Date.now(),
    });
  };

  const deleteChatGift = async (id: string) => {
    await remove(ref(db, `appConfig/gifts/${id}`));
  };

  const saveStoreItem = async (item: StoreItem) => {
    await set(ref(db, `appConfig/storeItems/${item.id}`), {
      id: item.id,
      name: item.name.trim(),
      type: item.type,
      coinPrice: Math.max(1, Math.round(Number(item.coinPrice) || 1)),
      durationDays: Math.max(1, Math.round(Number(item.durationDays) || 7)),
      imageUrl: item.imageUrl.trim(),
      forRole: item.forRole,
      isActive: Boolean(item.isActive),
      updatedAt: Date.now(),
    });
  };

  const deleteStoreItem = async (id: string) => {
    await remove(ref(db, `appConfig/storeItems/${id}`));
  };

  const addPersonaPhoto = async (botId: string, url: string, caption = '') => {
    const photoRef = push(ref(db, `aiPersonas/${botId}/gallery`));
    await set(photoRef, {
      url: url.trim(),
      caption: caption.trim(),
      createdAt: Date.now(),
    });
  };

  const deletePersonaPhoto = async (botId: string, photoId: string) => {
    await remove(ref(db, `aiPersonas/${botId}/gallery/${photoId}`));
  };

  const saveHostSettings = async (settings: HostSettingsConfig) => {
    await set(ref(db, 'appConfig/hostSettings'), {
      registrationFeeBaseInr: settings.registrationFeeBaseInr,
      gstInr: settings.gstInr,
      totalRegistrationFeeInr: settings.totalRegistrationFeeInr,
      upiOrPaymentInstructions: settings.upiOrPaymentInstructions.trim(),
      aiHostEngagementEnabled: settings.aiHostEngagementEnabled,
      upgradeTiers: settings.upgradeTiers,
      updatedAt: Date.now(),
    });
  };

  const approveHostApplication = async (
    app: HostApplication
  ): Promise<{ bonusCreditedTo: string | null }> => {
    const now = Date.now();
    const applicant = userMap.get(app.uid);
    const updates: Record<string, unknown> = {
      [`hostApplications/${app.id}/status`]: 'approved',
      [`hostApplications/${app.id}/updatedAt`]: now,
    };

    if (app.uid) {
      updates[`users/${app.uid}/isHost`] = true;
      updates[`users/${app.uid}/isVerifiedHost`] = true;
      updates[`users/${app.uid}/hostTier`] = app.requestedTier || 'Starter';
      updates[`users/${app.uid}/hostLevel`] = applicant?.hostLevel || 'Bronze';
      updates[`users/${app.uid}/starRating`] = applicant?.starRating ?? 5.0;
      updates[`users/${app.uid}/aiAvatarEnabled`] = true;
      updates[`users/${app.uid}/updatedAt`] = now;
    }

    // Credit directHostReferralBonusInr if referred by another Host (on onboarding)
    let bonusCreditedTo: string | null = null;
    const rawReferrer = app.referredByHostUid || applicant?.referredBy || '';
    if (rawReferrer && rawReferrer !== app.uid) {
      const refHost =
        userMap.get(rawReferrer) ||
        users.find(
          (u) =>
            u.uid !== app.uid &&
            u.referralCode &&
            u.referralCode.toLowerCase() === rawReferrer.toLowerCase()
        );

      if (refHost && refHost.isHost) {
        const bonusInr = appConfig.monetization.directHostReferralBonusInr || 100;
        const nextWalletInr = (refHost.hostWalletInr || 0) + bonusInr;
        updates[`users/${refHost.uid}/hostWalletInr`] = nextWalletInr;
        updates[`users/${refHost.uid}/updatedAt`] = now;

        const txKey = push(ref(db, 'transactions')).key;
        if (txKey) {
          updates[`transactions/${txKey}`] = {
            uid: refHost.uid,
            userId: refHost.uid,
            amount: bonusInr,
            amountInr: bonusInr,
            type: 'host_referral_bonus',
            reason: `Direct Host Referral Bonus (₹${bonusInr}) for ${applicant?.name || app.userName || app.uid}`,
            timestamp: now,
            createdAt: now,
          };
        }
        bonusCreditedTo = refHost.name || refHost.uid;
      }
    }

    await update(ref(db), updates);
    return { bonusCreditedTo };
  };

  const rejectHostApplication = async (appId: string, adminNote: string) => {
    await update(ref(db, `hostApplications/${appId}`), {
      status: 'rejected',
      adminNote: adminNote.trim(),
      updatedAt: Date.now(),
    });
  };

  const updateHostWithdrawalStatus = async (
    id: string,
    status: 'paid' | 'rejected',
    adminNote: string
  ) => {
    await update(ref(db, `hostWithdrawals/${id}`), {
      status,
      adminNote: adminNote.trim(),
      updatedAt: Date.now(),
    });
  };

  const createViolation = async (params: {
    uid: string;
    userName: string;
    role: 'user' | 'host';
    severity: 'warning' | 'strike' | 'ban';
    reason: string;
    actionTaken: string;
    alsoBanUser?: boolean;
  }) => {
    const now = Date.now();
    const vRef = push(ref(db, 'violations'));
    await set(vRef, {
      uid: params.uid,
      userName: params.userName,
      role: params.role,
      severity: params.severity,
      reason: params.reason.trim(),
      actionTaken: params.actionTaken.trim(),
      status: 'active',
      createdAt: now,
    });
    if (params.alsoBanUser && params.uid) {
      await setUserBanState(params.uid, true, params.reason.trim());
    }
  };

  const updateViolationStatus = async (id: string, status: 'active' | 'resolved') => {
    await update(ref(db, `violations/${id}`), {
      status,
      updatedAt: Date.now(),
    });
  };

  const deleteViolation = async (id: string) => {
    await remove(ref(db, `violations/${id}`));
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
    personaGalleries,
    hostApplications,
    hostWithdrawals,
    violations,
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
    saveReceptionistConfig,
    saveAppTheme,
    saveBanners,
    seedDefaultCategories,
    saveCategory,
    deleteCategory,
    saveMonetization,
    saveCoinPack,
    deleteCoinPack,
    seedStarterGifts,
    saveChatGift,
    deleteChatGift,
    saveStoreItem,
    deleteStoreItem,
    addPersonaPhoto,
    deletePersonaPhoto,
    saveHostSettings,
    approveHostApplication,
    rejectHostApplication,
    updateHostWithdrawalStatus,
    createViolation,
    updateViolationStatus,
    deleteViolation,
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
