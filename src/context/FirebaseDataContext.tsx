import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onValue, push, ref, remove, set, update } from 'firebase/database';
import { db } from '../firebase';
import type {
  AdminNotificationRecord,
  AiBotConfig,
  AiPersona,
  AnshikaVoiceConfig,
  AppCategory,
  AppConfig,
  AppThemeConfig,
  ChatGift,
  CoinPack,
  HostApplication,
  HostDutyLogEntry,
  HostDutyRulesConfig,
  HostEarningEntry,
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
  RechargeRequest,
  ReceptionistConfig,
  ReferralEarningEntry,
  StoreItem,
  UserRatingReview,
  ViolationRecord,
} from '../types/honybee';
import {
  collectMediaItems,
  DEFAULT_APP_CONFIG,
  DEFAULT_CATEGORIES,
  DEFAULT_STARTER_COIN_PACKS,
  DEFAULT_STARTER_GIFTS,
  isRecord,
  normalizeAdminNotifications,
  normalizeAiPersonas,
  normalizeAllCalls,
  normalizeAppConfig,
  normalizeChatsAndUserChats,
  normalizeHostApplications,
  normalizeHostDutyLogs,
  normalizeHostEarnings,
  normalizeHostWithdrawals,
  normalizeLikes,
  normalizePersonaGalleries,
  normalizeRechargeRequests,
  normalizeReferralEarnings,
  normalizeTransactions,
  normalizeUser,
  normalizeUserRatings,
  normalizeViolations,
} from '../utils/adapters';

type CoreAppConfigInput = Omit<
  AppConfig,
  | 'raw'
  | 'groqApiKey'
  | 'banners'
  | 'ads'
  | 'aiBot'
  | 'receptionist'
  | 'anshika'
  | 'theme'
  | 'categories'
  | 'monetization'
  | 'coinPacks'
  | 'gifts'
  | 'storeItems'
  | 'hostSettings'
>;

export interface SaveAiPersonaInput {
  id: string;
  name: string;
  age: number;
  gender: string;
  bio: string;
  personaPrompt: string;
  tags: string[];
  voiceName: AiPersona['voiceName'];
  photoUrl: string;
  isOnline: boolean;
  isActive: boolean;
  isFreeAI?: boolean;
}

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
  aiPersonas: AiPersona[];
  personaGalleries: Record<string, PersonaPhoto[]>;
  hostApplications: HostApplication[];
  hostWithdrawals: HostWithdrawal[];
  hostEarnings: HostEarningEntry[];
  referralEarnings: ReferralEarningEntry[];
  userRatings: Record<string, UserRatingReview[]>;
  violations: ViolationRecord[];
  rechargeRequests: RechargeRequest[];
  hostDutyLogs: Record<string, HostDutyLogEntry[]>;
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
  saveGroqApiKey: (apiKey: string) => Promise<void>;
  saveAiBotConfig: (aiBot: AiBotConfig) => Promise<void>;
  saveReceptionistConfig: (receptionist: ReceptionistConfig) => Promise<void>;
  saveAnshikaConfig: (anshika: AnshikaVoiceConfig) => Promise<void>;
  saveAiPersona: (persona: SaveAiPersonaInput) => Promise<void>;
  toggleAiPersonaFreeMode: (botId: string, isFreeAI: boolean) => Promise<void>;
  deleteAiPersona: (botId: string) => Promise<void>;
  saveAppTheme: (theme: AppThemeConfig) => Promise<void>;
  saveBanners: (banners: PromoBanner[]) => Promise<void>;
  seedDefaultCategories: () => Promise<void>;
  saveCategory: (category: AppCategory) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  saveMonetization: (config: MonetizationConfig) => Promise<void>;
  seedDefaultCoinPacks: () => Promise<void>;
  saveCoinPack: (pack: CoinPack) => Promise<void>;
  deleteCoinPack: (id: string) => Promise<void>;
  approveRechargeRequest: (req: RechargeRequest) => Promise<void>;
  rejectRechargeRequest: (req: RechargeRequest, reason: string) => Promise<void>;
  seedStarterGifts: () => Promise<void>;
  saveChatGift: (gift: ChatGift) => Promise<void>;
  deleteChatGift: (id: string) => Promise<void>;
  saveStoreItem: (item: StoreItem) => Promise<void>;
  deleteStoreItem: (id: string) => Promise<void>;
  addPersonaPhoto: (botId: string, url: string, caption?: string) => Promise<void>;
  deletePersonaPhoto: (botId: string, photoId: string) => Promise<void>;
  saveHostSettings: (settings: HostSettingsConfig) => Promise<void>;
  saveHostDutyRules: (rules: HostDutyRulesConfig) => Promise<void>;
  setHostSalaryLevel: (uid: string, level: number) => Promise<void>;
  adjustHostSalaryBalance: (params: {
    uid: string;
    deltaInr: number;
    type: HostDutyLogEntry['type'];
    note: string;
  }) => Promise<void>;
  approveHostApplication: (app: HostApplication) => Promise<{ bonusCreditedTo: string | null }>;
  rejectHostApplication: (appId: string, adminNote: string) => Promise<void>;
  updateHostWithdrawalStatus: (
    id: string,
    status: 'paid' | 'rejected',
    adminNote: string
  ) => Promise<void>;
  markWithdrawalPaid: (withdrawal: HostWithdrawal, payoutRef: string) => Promise<void>;
  rejectWithdrawal: (withdrawal: HostWithdrawal, rejectionReason: string) => Promise<void>;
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
  const [rawHostEarnings, setRawHostEarnings] = useState<unknown>(null);
  const [rawReferralEarnings, setRawReferralEarnings] = useState<unknown>(null);
  const [rawRatings, setRawRatings] = useState<unknown>(null);
  const [rawViolations, setRawViolations] = useState<unknown>(null);
  const [rawRechargeRequests, setRawRechargeRequests] = useState<unknown>(null);
  const [rawHostDutyLogs, setRawHostDutyLogs] = useState<unknown>(null);

  const initializedConfigRef = useRef(false);
  const seededCategoriesRef = useRef(false);
  const seededGiftsRef = useRef(false);
  const seededCoinPacksRef = useRef(false);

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

          const hasGifts = isRecord(cfgObj.gifts) && Object.keys(cfgObj.gifts).length > 0;
          if (!hasGifts && !seededGiftsRef.current) {
            seededGiftsRef.current = true;
            const giftMap: Record<string, ChatGift> = {};
            DEFAULT_STARTER_GIFTS.forEach((g) => {
              giftMap[g.id] = g;
            });
            void set(ref(db, 'appConfig/gifts'), giftMap).catch(() => {});
          }

          const hasCoinPacks = isRecord(cfgObj.coinPacks) && Object.keys(cfgObj.coinPacks).length > 0;
          if (!hasCoinPacks && !seededCoinPacksRef.current) {
            seededCoinPacksRef.current = true;
            const packMap: Record<string, CoinPack> = {};
            DEFAULT_STARTER_COIN_PACKS.forEach((p) => {
              packMap[p.id] = p;
            });
            void Promise.all([
              set(ref(db, 'appConfig/coinPacks'), packMap),
              set(ref(db, 'coinPacks'), packMap),
            ]).catch(() => {});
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
        ref(db, 'hostEarnings'),
        (snap) => {
          clearNodeError('hostEarnings');
          setRawHostEarnings(snap.val());
        },
        recordNodeError('hostEarnings', false)
      )
    );

    unsubs.push(
      onValue(
        ref(db, 'referralEarnings'),
        (snap) => {
          clearNodeError('referralEarnings');
          setRawReferralEarnings(snap.val());
        },
        recordNodeError('referralEarnings', false)
      )
    );

    unsubs.push(
      onValue(
        ref(db, 'ratings'),
        (snap) => {
          clearNodeError('ratings');
          setRawRatings(snap.val());
        },
        recordNodeError('ratings', false)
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

    unsubs.push(
      onValue(
        ref(db, 'rechargeRequests'),
        (snap) => {
          clearNodeError('rechargeRequests');
          setRawRechargeRequests(snap.val());
        },
        recordNodeError('rechargeRequests', false)
      )
    );

    unsubs.push(
      onValue(
        ref(db, 'hostDutyLogs'),
        (snap) => {
          clearNodeError('hostDutyLogs');
          setRawHostDutyLogs(snap.val());
        },
        recordNodeError('hostDutyLogs', false)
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
      hostEarnings: rawHostEarnings,
      referralEarnings: rawReferralEarnings,
      ratings: rawRatings,
      violations: rawViolations,
      rechargeRequests: rawRechargeRequests,
      hostDutyLogs: rawHostDutyLogs,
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
      rawHostEarnings,
      rawReferralEarnings,
      rawRatings,
      rawViolations,
      rawRechargeRequests,
      rawHostDutyLogs,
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

  const aiPersonas = useMemo(
    () => normalizeAiPersonas(rawAiPersonas, rawUsers),
    [rawAiPersonas, rawUsers]
  );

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

  const hostEarnings = useMemo(
    () => normalizeHostEarnings(rawHostEarnings),
    [rawHostEarnings]
  );

  const referralEarnings = useMemo(
    () => normalizeReferralEarnings(rawReferralEarnings),
    [rawReferralEarnings]
  );

  const userRatings = useMemo(
    () => normalizeUserRatings(rawRatings),
    [rawRatings]
  );

  const violations = useMemo(() => normalizeViolations(rawViolations), [rawViolations]);

  const rechargeRequests = useMemo(
    () => normalizeRechargeRequests(rawRechargeRequests),
    [rawRechargeRequests]
  );

  const hostDutyLogs = useMemo(
    () => normalizeHostDutyLogs(rawHostDutyLogs),
    [rawHostDutyLogs]
  );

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
      status: banned ? 'banned' : 'active',
      isActive: !banned,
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

  const saveGroqApiKey = async (apiKey: string) => {
    const trimmed = apiKey.trim();
    const now = Date.now();
    await update(ref(db), {
      'appConfig/groqApiKey': trimmed,
      'appConfig/ai/groqApiKey': trimmed,
      'appConfig/ai/updatedAt': now,
      'appConfig/aiBot/apiKey': trimmed,
      'appConfig/aiBot/updatedAt': now,
    });
  };

  const saveAiBotConfig = async (aiBot: AiBotConfig) => {
    const trimmedKey = aiBot.apiKey.trim();
    const now = Date.now();
    const updates: Record<string, unknown> = {
      'appConfig/aiBot/enabled': aiBot.enabled,
      'appConfig/aiBot/autoGreetOnLogin': aiBot.autoGreetOnLogin,
      'appConfig/aiBot/apiBaseUrl': aiBot.apiBaseUrl.trim(),
      'appConfig/aiBot/apiKey': trimmedKey,
      'appConfig/aiBot/model': aiBot.model.trim(),
      'appConfig/aiBot/updatedAt': now,
    };
    if (trimmedKey) {
      updates['appConfig/groqApiKey'] = trimmedKey;
      updates['appConfig/ai/groqApiKey'] = trimmedKey;
    }
    await update(ref(db), updates);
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

  const saveAnshikaConfig = async (anshika: AnshikaVoiceConfig) => {
    await update(ref(db, 'appConfig/anshika'), {
      enabled: Boolean(anshika.enabled),
      assistantName: anshika.assistantName.trim() || 'Anshika',
      voiceName: anshika.voiceName,
      customExtraKnowledge: anshika.customExtraKnowledge.trim(),
      updatedAt: Date.now(),
    });
  };

  const saveAiPersona = async (persona: SaveAiPersonaInput) => {
    const botId = persona.id.trim();
    const now = Date.now();
    const cleanName = persona.name.trim() || 'AI Companion';
    const cleanPhoto = persona.photoUrl.trim();
    const cleanBio = persona.bio.trim();
    const cleanPrompt = persona.personaPrompt.trim();
    const cleanTags = persona.tags.map((t) => t.trim()).filter(Boolean);
    const cleanAge = Math.max(18, Math.min(80, Math.round(Number(persona.age) || 22)));
    const cleanGender = persona.gender.trim() || 'Female';

    const isFreeAI = Boolean(persona.isFreeAI);

    // Dual-sync: write to /aiPersonas/{botId} (preserving gallery) AND mirror public fields to /users/{botId}
    const updates: Record<string, unknown> = {
      [`aiPersonas/${botId}/id`]: botId,
      [`aiPersonas/${botId}/uid`]: botId,
      [`aiPersonas/${botId}/name`]: cleanName,
      [`aiPersonas/${botId}/age`]: cleanAge,
      [`aiPersonas/${botId}/gender`]: cleanGender,
      [`aiPersonas/${botId}/bio`]: cleanBio,
      [`aiPersonas/${botId}/personaPrompt`]: cleanPrompt,
      [`aiPersonas/${botId}/tags`]: cleanTags,
      [`aiPersonas/${botId}/voiceName`]: persona.voiceName,
      [`aiPersonas/${botId}/photoUrl`]: cleanPhoto,
      [`aiPersonas/${botId}/photoURL`]: cleanPhoto,
      [`aiPersonas/${botId}/isOnline`]: Boolean(persona.isOnline),
      [`aiPersonas/${botId}/isActive`]: Boolean(persona.isActive),
      [`aiPersonas/${botId}/isFreeAI`]: isFreeAI,
      [`aiPersonas/${botId}/freeChat`]: isFreeAI,
      [`aiPersonas/${botId}/chatCoinCost`]: isFreeAI ? 0 : null,
      [`aiPersonas/${botId}/updatedAt`]: now,

      // Mirror public profile fields to /users/{botId} so it appears in Swipe Deck, Grid, Chats & Voice Calling
      [`users/${botId}/uid`]: botId,
      [`users/${botId}/name`]: cleanName,
      [`users/${botId}/age`]: cleanAge,
      [`users/${botId}/gender`]: cleanGender,
      [`users/${botId}/photoURL`]: cleanPhoto,
      [`users/${botId}/photoUrl`]: cleanPhoto,
      [`users/${botId}/bio`]: cleanBio,
      [`users/${botId}/tags`]: cleanTags,
      [`users/${botId}/personaPrompt`]: cleanPrompt,
      [`users/${botId}/voiceName`]: persona.voiceName,
      [`users/${botId}/isAiBot`]: true,
      [`users/${botId}/role`]: 'ai_bot',
      [`users/${botId}/isOnline`]: Boolean(persona.isOnline),
      [`users/${botId}/isActive`]: Boolean(persona.isActive),
      [`users/${botId}/isFreeAI`]: isFreeAI,
      [`users/${botId}/freeChat`]: isFreeAI,
      [`users/${botId}/chatCoinCost`]: isFreeAI ? 0 : null,
      [`users/${botId}/isVerifiedHost`]: false,
      [`users/${botId}/updatedAt`]: now,
    };

    await update(ref(db), updates);
  };

  const toggleAiPersonaFreeMode = async (botId: string, isFreeAI: boolean) => {
    const cleanId = botId.trim();
    if (!cleanId) return;
    const now = Date.now();
    await update(ref(db), {
      [`aiPersonas/${cleanId}/isFreeAI`]: isFreeAI,
      [`aiPersonas/${cleanId}/freeChat`]: isFreeAI,
      [`aiPersonas/${cleanId}/chatCoinCost`]: isFreeAI ? 0 : null,
      [`aiPersonas/${cleanId}/updatedAt`]: now,
      [`users/${cleanId}/isFreeAI`]: isFreeAI,
      [`users/${cleanId}/freeChat`]: isFreeAI,
      [`users/${cleanId}/chatCoinCost`]: isFreeAI ? 0 : null,
      [`users/${cleanId}/updatedAt`]: now,
    });
  };

  const deleteAiPersona = async (botId: string) => {
    await Promise.all([
      remove(ref(db, `aiPersonas/${botId}`)),
      remove(ref(db, `users/${botId}`)),
    ]);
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
      const link = (b.targetLink || b.actionUrl || '').trim();
      mapObj[b.id] = {
        ...b,
        actionUrl: link,
        targetLink: link,
        order: idx,
      };
    });
    await Promise.all([
      set(ref(db, 'appConfig/banners'), mapObj),
      set(ref(db, 'appConfig/ads'), mapObj),
    ]);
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
    const now = Date.now();
    const cleanAgencyPhone = (config.agencyWhatsappNumber || '').replace(/[^\d+]/g, '').trim();
    const cleanTemplate = (config.agencyWhatsappTemplate || '').trim();
    await update(ref(db, 'appConfig/monetization'), {
      ...config,
      agencyWhatsappNumber: cleanAgencyPhone,
      agencyWhatsappTemplate: cleanTemplate,
      updatedAt: now,
    });
    await update(ref(db, 'appConfig'), {
      voiceCallCoinsPerMin: config.voiceCallCoinsPerMin,
      videoCallCoinsPerMin: config.videoCallCoinsPerMin,
      perMessageCoinCharge: config.perMessageCoinCharge,
      humanHostReplyCoins: config.humanHostReplyCoins,
      aiAvatarReplyCoins: config.aiAvatarReplyCoins,
      followRewardCoins: config.followRewardCoins,
      agencyWhatsapp: cleanAgencyPhone,
      agencyWhatsappNumber: cleanAgencyPhone,
      agencyWhatsappTemplate: cleanTemplate,
      economyRates: {
        perMessageCoinCharge: config.perMessageCoinCharge,
        userChatDeductionRate: config.perMessageCoinCharge,
        humanHostReplyCoins: config.humanHostReplyCoins,
        aiAvatarReplyCoins: config.aiAvatarReplyCoins,
        followRewardCoins: config.followRewardCoins,
        updatedAt: now,
      },
      agency: {
        whatsappNumber: cleanAgencyPhone,
        agencyWhatsappNumber: cleanAgencyPhone,
        messageTemplate: cleanTemplate,
        agencyWhatsappTemplate: cleanTemplate,
        updatedAt: now,
      },
    });
  };

  const seedDefaultCoinPacks = async () => {
    const packMap: Record<string, CoinPack> = {};
    DEFAULT_STARTER_COIN_PACKS.forEach((p) => {
      packMap[p.id] = p;
    });
    await Promise.all([
      set(ref(db, 'appConfig/coinPacks'), packMap),
      set(ref(db, 'coinPacks'), packMap),
    ]);
  };

  const saveCoinPack = async (pack: CoinPack) => {
    const now = Date.now();
    const payload = {
      id: pack.id,
      title: (pack.title || pack.badge || `${pack.coins} Coins Pack`).trim(),
      inrPrice: Math.max(0, Number(pack.inrPrice) || 0),
      priceInr: Math.max(0, Number(pack.inrPrice) || 0),
      coins: Math.max(0, Math.round(Number(pack.coins) || 0)),
      bonusCoins: Math.max(0, Math.round(Number(pack.bonusCoins) || 0)),
      badge: pack.badge.trim(),
      imageUrl: (pack.imageUrl || '').trim(),
      isComboVip: Boolean(pack.isComboVip),
      offerEndsAt: pack.offerEndsAt || null,
      isActive: Boolean(pack.isActive),
      updatedAt: now,
    };
    await Promise.all([
      set(ref(db, `appConfig/coinPacks/${pack.id}`), payload),
      set(ref(db, `coinPacks/${pack.id}`), payload),
    ]);
  };

  const deleteCoinPack = async (id: string) => {
    await Promise.all([
      remove(ref(db, `appConfig/coinPacks/${id}`)),
      remove(ref(db, `coinPacks/${id}`)),
    ]);
  };

  const approveRechargeRequest = async (req: RechargeRequest) => {
    const now = Date.now();
    const targetUser = userMap.get(req.uid);
    const totalCoinsToCredit = Math.max(0, Math.round((req.coins || 0) + (req.bonusCoins || 0)));
    const updates: Record<string, unknown> = {
      [`rechargeRequests/${req.id}/status`]: 'approved',
      [`rechargeRequests/${req.id}/coinsCredited`]: true,
      [`rechargeRequests/${req.id}/approvedAt`]: now,
      [`rechargeRequests/${req.id}/updatedAt`]: now,
    };

    if (!req.coinsCredited && req.uid && totalCoinsToCredit > 0) {
      const currentCoins = targetUser?.coins ?? 0;
      const coinKey = targetUser?.coinKey || 'coins';
      const nextBalance = currentCoins + totalCoinsToCredit;
      updates[`users/${req.uid}/${coinKey}`] = nextBalance;
      if (coinKey !== 'coins') {
        updates[`users/${req.uid}/coins`] = nextBalance;
      }
      updates[`users/${req.uid}/updatedAt`] = now;

      const txKey = push(ref(db, 'transactions')).key;
      if (txKey) {
        updates[`transactions/${txKey}`] = {
          uid: req.uid,
          userId: req.uid,
          amount: totalCoinsToCredit,
          amountInr: req.amountInr,
          type: 'recharge',
          reason: `WhatsApp Agency Recharge Approved: ${req.packTitle} (+${totalCoinsToCredit} Coins / ₹${req.amountInr})`,
          balanceBefore: currentCoins,
          balanceAfter: nextBalance,
          timestamp: now,
          createdAt: now,
        };
      }
    }

    await update(ref(db), updates);
  };

  const rejectRechargeRequest = async (req: RechargeRequest, reason: string) => {
    const cleanReason = reason.trim() || 'Rejected by admin';
    const now = Date.now();
    await update(ref(db, `rechargeRequests/${req.id}`), {
      status: 'rejected',
      adminNote: cleanReason,
      rejectionReason: cleanReason,
      updatedAt: now,
    });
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
    const tiersMap: Record<string, unknown> = {};
    const normalizedTiers = settings.upgradeTiers.map((tier, idx) => {
      const id = (tier.id || `tier_${idx + 1}`).trim();
      const price = Math.max(0, Number(tier.priceInr ?? tier.feeInr) || 0);
      const item = {
        id,
        name: tier.name.trim() || `Tier ${idx + 1}`,
        priceInr: price,
        feeInr: price,
        unlockedReferralLevels: Math.max(1, Math.round(Number(tier.unlockedReferralLevels) || 1)),
        monthlyPayoutCapInr: Math.max(0, Math.round(Number(tier.monthlyPayoutCapInr) || 0)),
        benefits: (tier.benefits || []).map((b) => b.trim()).filter(Boolean),
        isActive: tier.isActive !== false,
      };
      tiersMap[id] = item;
      return item;
    });

    await set(ref(db, 'appConfig/hostSettings'), {
      registrationFeeBaseInr: settings.registrationFeeBaseInr,
      gstInr: settings.gstInr,
      totalRegistrationFeeInr: settings.totalRegistrationFeeInr,
      upiOrPaymentInstructions: settings.upiOrPaymentInstructions.trim(),
      aiHostEngagementEnabled: settings.aiHostEngagementEnabled,
      maxEngagementCoinsPerHost: Math.max(0, Math.round(Number(settings.maxEngagementCoinsPerHost) || 500)),
      tiers: tiersMap,
      upgradeTiers: normalizedTiers,
      dutyRules: settings.dutyRules,
      updatedAt: Date.now(),
    });
  };

  const saveHostDutyRules = async (rules: HostDutyRulesConfig) => {
    const now = Date.now();
    const cleanRules: HostDutyRulesConfig = {
      dailyActiveDutyTargetMinutes: Math.max(
        30,
        Math.round(Number(rules.dailyActiveDutyTargetMinutes) || 330)
      ),
      absentPenaltyPercent: Math.max(
        0,
        Math.min(100, Number(rules.absentPenaltyPercent) || 50)
      ),
      levels: rules.levels.map((lvl, idx) => ({
        level: idx + 1,
        label: (lvl.label || `Level ${idx + 1}`).trim(),
        dailySalaryInr: Math.max(0, Number(lvl.dailySalaryInr) || 50),
        minAttendancePercent: Math.max(0, Math.min(100, Number(lvl.minAttendancePercent) || 0)),
        minStarRating: Math.max(0, Math.min(5, Number(lvl.minStarRating) || 0)),
        minViews: Math.max(0, Math.round(Number(lvl.minViews) || 0)),
        minFollowers: Math.max(0, Math.round(Number(lvl.minFollowers) || 0)),
      })),
    };

    await update(ref(db), {
      'appConfig/hostDutyRules': { ...cleanRules, updatedAt: now },
      'appConfig/hostSettings/dutyRules': { ...cleanRules, updatedAt: now },
    });
  };

  const setHostSalaryLevel = async (uid: string, level: number) => {
    const clamped = Math.max(1, Math.min(5, Math.round(level)));
    const now = Date.now();
    await update(ref(db, `users/${uid}`), {
      salaryLevel: clamped,
      hostSalaryLevel: clamped,
      updatedAt: now,
    });
  };

  const adjustHostSalaryBalance = async (params: {
    uid: string;
    deltaInr: number;
    type: HostDutyLogEntry['type'];
    note: string;
  }) => {
    const { uid, deltaInr, type, note } = params;
    const host = userMap.get(uid);
    const currentSalaryBal = host?.salaryBalanceInr ?? 0;
    const nextSalaryBal = Math.round((currentSalaryBal + deltaInr) * 100) / 100;
    const currentHostWallet = host?.hostWalletInr ?? 0;
    const nextHostWallet = Math.round((currentHostWallet + deltaInr) * 100) / 100;
    const now = Date.now();
    const dateKey = new Date(now).toISOString().slice(0, 10);
    const logKey = push(ref(db, `hostDutyLogs/${uid}`)).key || `log_${now}`;

    const updates: Record<string, unknown> = {
      [`users/${uid}/salaryBalanceInr`]: nextSalaryBal,
      [`users/${uid}/dutySalaryBalanceInr`]: nextSalaryBal,
      [`users/${uid}/hostWalletInr`]: nextHostWallet,
      [`users/${uid}/updatedAt`]: now,
      [`hostDutyLogs/${uid}/${logKey}`]: {
        uid,
        dateKey,
        activeMinutes: host?.todayActiveMinutes ?? 0,
        targetMinutes:
          appConfig.hostSettings.dutyRules?.dailyActiveDutyTargetMinutes ?? 330,
        salaryLevel: host?.salaryLevel ?? 1,
        amountDeltaInr: deltaInr,
        type,
        note: note.trim() || 'Admin salary / penalty override',
        timestamp: now,
        createdAt: now,
      },
    };

    const txKey = push(ref(db, 'transactions')).key;
    if (txKey) {
      updates[`transactions/${txKey}`] = {
        uid,
        userId: uid,
        amount: Math.abs(deltaInr),
        amountInr: deltaInr,
        type: deltaInr < 0 ? 'admin_debit' : 'host_earning',
        reason: `Host Salary Ledger (${type}): ${deltaInr >= 0 ? `+₹${deltaInr}` : `-₹${Math.abs(deltaInr)}`} — ${note.trim() || 'Admin override'}`,
        timestamp: now,
        createdAt: now,
      };
    }

    await update(ref(db), updates);
  };

  const approveHostApplication = async (
    app: HostApplication
  ): Promise<{ bonusCreditedTo: string | null }> => {
    const now = Date.now();
    const todayDateKey = new Date(now).toISOString().slice(0, 10);
    const applicant = userMap.get(app.uid);
    const updates: Record<string, unknown> = {
      [`hostApplications/${app.id}/status`]: 'approved',
      [`hostApplications/${app.id}/approvedAt`]: now,
      [`hostApplications/${app.id}/updatedAt`]: now,
    };

    if (app.type === 'tier_upgrade') {
      const targetTier = app.targetTier || app.requestedTier || 'tier_2';
      if (app.uid) {
        updates[`users/${app.uid}/isHost`] = true;
        updates[`users/${app.uid}/isVerifiedHost`] = true;
        updates[`users/${app.uid}/hostTier`] = targetTier;
        updates[`users/${app.uid}/updatedAt`] = now;
      }
      const txKey = push(ref(db, 'transactions')).key;
      if (txKey) {
        updates[`transactions/${txKey}`] = {
          uid: app.uid,
          userId: app.uid,
          amount: app.amountInr,
          amountInr: app.amountInr,
          type: 'tier_upgrade',
          reason: `Host Tier Upgrade approved to ${targetTier} (₹${app.amountInr})`,
          timestamp: now,
          createdAt: now,
        };
      }
      await update(ref(db), updates);
      return { bonusCreditedTo: null };
    }

    // Onboarding approval (type === 'onboarding')
    if (app.uid) {
      updates[`users/${app.uid}/isHost`] = true;
      updates[`users/${app.uid}/isVerifiedHost`] = true;
      updates[`users/${app.uid}/verifiedHost`] = true;
      updates[`users/${app.uid}/role`] = 'host';
      updates[`users/${app.uid}/hostTier`] = app.targetTier || app.requestedTier || 'tier_1';
      updates[`users/${app.uid}/hostLevel`] = applicant?.hostLevel || 'Bronze';
      updates[`users/${app.uid}/starRating`] = applicant?.starRating ?? 5.0;
      updates[`users/${app.uid}/aiAvatarMode`] = 'auto';
      updates[`users/${app.uid}/aiAvatarEnabled`] = true;
      updates[`users/${app.uid}/updatedAt`] = now;
    }

    // Idempotent direct host referral bonus credit (only if !app.bonusCredited)
    let bonusCreditedTo: string | null = null;
    if (!app.bonusCredited) {
      const rawReferrer =
        app.referredByUid ||
        app.referredByHostUid ||
        app.referredByCode ||
        applicant?.referredByUid ||
        applicant?.referredBy ||
        '';
      if (rawReferrer && rawReferrer !== app.uid) {
        const refUser =
          userMap.get(rawReferrer) ||
          users.find(
            (u) =>
              u.uid !== app.uid &&
              u.referralCode &&
              u.referralCode.toLowerCase() === rawReferrer.toLowerCase()
          );

        if (refUser) {
          const bonusInr = appConfig.monetization.directHostReferralBonusInr || 100;
          const nextReferralInr = (refUser.referralEarnedInr || 0) + bonusInr;
          const nextWalletInr = (refUser.hostWalletInr || 0) + bonusInr;

          updates[`users/${refUser.uid}/referralEarnedInr`] = nextReferralInr;
          updates[`users/${refUser.uid}/hostWalletInr`] = nextWalletInr;
          updates[`users/${refUser.uid}/updatedAt`] = now;
          updates[`hostApplications/${app.id}/bonusCredited`] = true;
          updates[`hostApplications/${app.id}/referredByUid`] = refUser.uid;

          const earnEntryKey = push(ref(db, `referralEarnings/${refUser.uid}/${todayDateKey}`)).key;
          if (earnEntryKey) {
            updates[`referralEarnings/${refUser.uid}/${todayDateKey}/${earnEntryKey}`] = {
              uid: refUser.uid,
              fromUid: app.uid,
              fromName: applicant?.name || app.userName || app.uid,
              level: 1,
              amountInr: bonusInr,
              type: 'referral_bonus',
              reason: `Direct Host Onboarding Bonus (₹${bonusInr}) for ${applicant?.name || app.userName || app.uid}`,
              timestamp: now,
              createdAt: now,
            };
          }

          const txKey = push(ref(db, 'transactions')).key;
          if (txKey) {
            updates[`transactions/${txKey}`] = {
              uid: refUser.uid,
              userId: refUser.uid,
              amount: bonusInr,
              amountInr: bonusInr,
              type: 'referral_bonus',
              reason: `Direct Host Referral Bonus (₹${bonusInr}) for ${applicant?.name || app.userName || app.uid}`,
              timestamp: now,
              createdAt: now,
            };
          }

          bonusCreditedTo = refUser.name || refUser.uid;
        }
      }
    }

    await update(ref(db), updates);
    return { bonusCreditedTo };
  };

  const rejectHostApplication = async (appId: string, adminNote: string) => {
    const clean = adminNote.trim() || 'Rejected by admin';
    await update(ref(db, `hostApplications/${appId}`), {
      status: 'rejected',
      rejectionReason: clean,
      adminNote: clean,
      updatedAt: Date.now(),
    });
  };

  const markWithdrawalPaid = async (w: HostWithdrawal, payoutRef: string) => {
    const now = Date.now();
    const cleanRef = payoutRef.trim() || `UTR_${now}`;
    const host = userMap.get(w.uid);

    const updates: Record<string, unknown> = {
      [`hostWithdrawals/${w.id}/status`]: 'paid',
      [`hostWithdrawals/${w.id}/payoutRef`]: cleanRef,
      [`hostWithdrawals/${w.id}/adminNote`]: cleanRef,
      [`hostWithdrawals/${w.id}/paidAt`]: now,
      [`hostWithdrawals/${w.id}/updatedAt`]: now,
      [`hostWithdrawals/${w.id}/balanceDeducted`]: true,
    };

    // Deduct balance only if not already pre-deducted
    if (host && !w.balanceDeducted) {
      const nextWalletInr = Math.max(0, (host.hostWalletInr || 0) - w.amountInr);
      updates[`users/${host.uid}/hostWalletInr`] = nextWalletInr;
      if (host.referralEarnedInr > 0 && host.referralEarnedInr >= w.amountInr) {
        updates[`users/${host.uid}/referralEarnedInr`] = Math.max(
          0,
          host.referralEarnedInr - w.amountInr
        );
      }
      if (w.coinsDeducted > 0) {
        updates[`users/${host.uid}/hostEarnedCoins`] = Math.max(
          0,
          (host.hostEarnedCoins || 0) - w.coinsDeducted
        );
      }
      updates[`users/${host.uid}/updatedAt`] = now;
    }

    const txKey = push(ref(db, 'transactions')).key;
    if (txKey) {
      updates[`transactions/${txKey}`] = {
        uid: w.uid,
        userId: w.uid,
        amount: w.coinsDeducted > 0 ? w.coinsDeducted : w.amountInr,
        amountInr: w.amountInr,
        type: 'withdrawal',
        reason: `Host Payout Paid (₹${w.amountInr}) · Ref: ${cleanRef}`,
        timestamp: now,
        createdAt: now,
      };
    }

    await update(ref(db), updates);
  };

  const rejectWithdrawal = async (w: HostWithdrawal, rejectionReason: string) => {
    const now = Date.now();
    const cleanReason = rejectionReason.trim() || 'Rejected by admin';
    const host = userMap.get(w.uid);

    const updates: Record<string, unknown> = {
      [`hostWithdrawals/${w.id}/status`]: 'rejected',
      [`hostWithdrawals/${w.id}/rejectionReason`]: cleanReason,
      [`hostWithdrawals/${w.id}/adminNote`]: cleanReason,
      [`hostWithdrawals/${w.id}/updatedAt`]: now,
    };

    // Restore balance if it was pre-deducted on request and not yet restored
    if (host && w.balanceDeducted && !w.balanceRestored) {
      updates[`users/${host.uid}/hostWalletInr`] = (host.hostWalletInr || 0) + w.amountInr;
      if (w.coinsDeducted > 0) {
        updates[`users/${host.uid}/hostEarnedCoins`] =
          (host.hostEarnedCoins || 0) + w.coinsDeducted;
      }
      updates[`users/${host.uid}/updatedAt`] = now;
      updates[`hostWithdrawals/${w.id}/balanceRestored`] = true;
    }

    await update(ref(db), updates);
  };

  const updateHostWithdrawalStatus = async (
    id: string,
    status: 'paid' | 'rejected',
    adminNote: string
  ) => {
    const target = hostWithdrawals.find((w) => w.id === id);
    if (target) {
      if (status === 'paid') {
        await markWithdrawalPaid(target, adminNote);
      } else {
        await rejectWithdrawal(target, adminNote);
      }
      return;
    }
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
    aiPersonas,
    personaGalleries,
    hostApplications,
    hostWithdrawals,
    hostEarnings,
    referralEarnings,
    userRatings,
    violations,
    rechargeRequests,
    hostDutyLogs,
    updateUserProfile,
    adjustUserCoins,
    setUserBanState,
    deleteUser,
    deleteMessage,
    deleteChatThread,
    deleteLike,
    forceEndCall,
    saveAppConfig,
    saveGroqApiKey,
    saveAiBotConfig,
    saveReceptionistConfig,
    saveAnshikaConfig,
    saveAiPersona,
    toggleAiPersonaFreeMode,
    deleteAiPersona,
    saveAppTheme,
    saveBanners,
    seedDefaultCategories,
    saveCategory,
    deleteCategory,
    saveMonetization,
    seedDefaultCoinPacks,
    saveCoinPack,
    deleteCoinPack,
    approveRechargeRequest,
    rejectRechargeRequest,
    seedStarterGifts,
    saveChatGift,
    deleteChatGift,
    saveStoreItem,
    deleteStoreItem,
    addPersonaPhoto,
    deletePersonaPhoto,
    saveHostSettings,
    saveHostDutyRules,
    setHostSalaryLevel,
    adjustHostSalaryBalance,
    approveHostApplication,
    rejectHostApplication,
    updateHostWithdrawalStatus,
    markWithdrawalPaid,
    rejectWithdrawal,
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
