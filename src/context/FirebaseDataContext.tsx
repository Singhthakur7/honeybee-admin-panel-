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
  BroadcastMediaType,
  ChatGift,
  CoinPack,
  CommunityItem,
  CommunityPostItem,
  HostApplication,
  HostDutyLogEntry,
  HostDutyRulesConfig,
  HostEarningEntry,
  HostSettingsConfig,
  HostWithdrawal,
  InAppBroadcastAlert,
  LiveMeetingItem,
  LiveStreamItem,
  MediaItem,
  MeetingAttendanceRecord,
  MeetingAuditRow,
  MeetingBanRecord,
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
  buildMeetingAuditLedger,
  collectMediaItems,
  DEFAULT_APP_CONFIG,
  DEFAULT_CATEGORIES,
  DEFAULT_STARTER_COIN_PACKS,
  DEFAULT_STARTER_GIFTS,
  isRecord,
  mergeAllWithdrawals,
  normalizeAdminNotifications,
  normalizeAiPersonas,
  normalizeAllCalls,
  normalizeAppConfig,
  normalizeChatsAndUserChats,
  normalizeCommunities,
  normalizeCommunityPosts,
  normalizeHostApplications,
  normalizeHostDutyLogs,
  normalizeHostEarnings,
  normalizeInAppBroadcasts,
  normalizeLikes,
  normalizeLiveMeetings,
  normalizeLiveStreams,
  normalizeMeetingAttendance,
  normalizeMeetingBans,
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
  sortOrder?: number;
  showInLiveTab?: boolean;
}

export interface SaveCommunityInput {
  id?: string;
  name: string;
  description: string;
  category: string;
  ownerUid: string;
  ownerName: string;
  avatarUrl: string;
  memberCount: number;
  broadcastOnly: boolean;
  isActive: boolean;
}

export interface SendInAppBroadcastInput {
  title: string;
  message: string;
  type: BroadcastMediaType;
  targetScope: 'all' | 'community';
  communityId?: string;
  communityName?: string;
  mediaUrl?: string;
  mediaTitle?: string;
  meetingId?: string;
  sentPush: boolean;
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
  liveStreams: LiveStreamItem[];
  liveMeetings: LiveMeetingItem[];
  meetingBans: MeetingBanRecord[];
  meetingAttendance: MeetingAttendanceRecord[];
  communities: CommunityItem[];
  communityPosts: CommunityPostItem[];
  inAppBroadcasts: InAppBroadcastAlert[];
  meetingAuditRows: MeetingAuditRow[];
  updateUserProfile: (uid: string, patch: Record<string, unknown>) => Promise<void>;
  adjustUserCoins: (params: {
    user: NormalizedUser;
    delta: number;
    reason: string;
  }) => Promise<void>;
  setUserBanState: (uid: string, banned: boolean, reason: string) => Promise<void>;
  setUserMuteState: (uid: string, muted: boolean, reason?: string) => Promise<void>;
  deleteUser: (uid: string) => Promise<void>;
  restoreDeletedUser: (uid: string) => Promise<void>;
  deleteMessage: (rawPath: string) => Promise<void>;
  deleteChatThread: (thread: NormalizedChatThread) => Promise<void>;
  deleteLike: (rawPath: string) => Promise<void>;
  forceEndCall: (call: NormalizedCall) => Promise<void>;
  forceEndLiveStream: (stream: LiveStreamItem) => Promise<void>;
  forceEndLiveMeeting: (meeting: LiveMeetingItem) => Promise<void>;
  unbanFromMeetingOrGlobal: (ban: MeetingBanRecord) => Promise<void>;
  addGlobalMeetingBan: (params: { uid: string; userName: string; reason: string }) => Promise<void>;
  saveCommunity: (input: SaveCommunityInput) => Promise<string>;
  deleteCommunity: (community: CommunityItem) => Promise<void>;
  deleteCommunityPost: (post: CommunityPostItem) => Promise<void>;
  sendInAppBroadcast: (input: SendInAppBroadcastInput) => Promise<string>;
  deleteInAppBroadcast: (alert: InAppBroadcastAlert) => Promise<void>;
  saveAppConfig: (config: CoreAppConfigInput) => Promise<void>;
  saveGroqApiKey: (apiKey: string) => Promise<void>;
  saveAiBotConfig: (aiBot: AiBotConfig) => Promise<void>;
  saveReceptionistConfig: (receptionist: ReceptionistConfig) => Promise<void>;
  saveAnshikaConfig: (anshika: AnshikaVoiceConfig) => Promise<void>;
  saveAiPersona: (persona: SaveAiPersonaInput) => Promise<void>;
  reorderAiPersonas: (orderedBotIds: string[]) => Promise<void>;
  toggleAiPersonaFreeMode: (botId: string, isFreeAI: boolean) => Promise<void>;
  deleteAiPersona: (botId: string) => Promise<void>;
  saveAppTheme: (theme: AppThemeConfig) => Promise<void>;
  saveBanners: (banners: PromoBanner[]) => Promise<void>;
  seedDefaultCategories: () => Promise<void>;
  saveCategory: (category: AppCategory) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  saveMonetization: (config: Partial<MonetizationConfig> & Pick<MonetizationConfig, 'coinsPerInr' | 'perMessageCoinCharge' | 'humanHostReplyCoins' | 'aiAvatarReplyCoins' | 'followRewardCoins' | 'agencyWhatsappNumber' | 'agencyWhatsappTemplate' | 'voiceCallCoinsPerMin' | 'videoCallCoinsPerMin' | 'hostPayoutPercent' | 'aiAvatarHostSharePercent' | 'directHostReferralBonusInr' | 'referralLevelPercents' | 'minWithdrawalInr' | 'chatRetentionLimit'>) => Promise<void>;
  saveCoinEconomySettings: (config: MonetizationConfig) => Promise<void>;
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
  const [rawLiveStreams, setRawLiveStreams] = useState<unknown>(null);
  const [rawLiveBroadcasts, setRawLiveBroadcasts] = useState<unknown>(null);
  const [rawBroadcasts, setRawBroadcasts] = useState<unknown>(null);
  const [rawLiveMeetings, setRawLiveMeetings] = useState<unknown>(null);
  const [rawMeetings, setRawMeetings] = useState<unknown>(null);
  const [rawMeetingBans, setRawMeetingBans] = useState<unknown>(null);
  const [rawGlobalMeetingBans, setRawGlobalMeetingBans] = useState<unknown>(null);
  const [rawMeetingAttendance, setRawMeetingAttendance] = useState<unknown>(null);
  const [rawAttendanceReports, setRawAttendanceReports] = useState<unknown>(null);
  const [rawCommunities, setRawCommunities] = useState<unknown>(null);
  const [rawCommunityChannels, setRawCommunityChannels] = useState<unknown>(null);
  const [rawCommunityPosts, setRawCommunityPosts] = useState<unknown>(null);
  const [rawInAppBroadcasts, setRawInAppBroadcasts] = useState<unknown>(null);
  const [rawBroadcastAlerts, setRawBroadcastAlerts] = useState<unknown>(null);
  const [rawWithdrawalRequests, setRawWithdrawalRequests] = useState<unknown>(null);
  const [rawWithdrawals, setRawWithdrawals] = useState<unknown>(null);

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

    // Real-time listeners for Live (1-Way), Live Meetings (2-Way), Bans & Attendance
    // Uses safe fallback listener so optional/alias nodes do not trigger false global dbError banners
    const listenOptionalNode = (path: string, setter: (val: unknown) => void) => {
      unsubs.push(
        onValue(
          ref(db, path),
          (snap) => setter(snap.val()),
          () => setter(null)
        )
      );
    };

    listenOptionalNode('liveStreams', setRawLiveStreams);
    listenOptionalNode('liveBroadcasts', setRawLiveBroadcasts);
    listenOptionalNode('broadcasts', setRawBroadcasts);
    listenOptionalNode('liveMeetings', setRawLiveMeetings);
    listenOptionalNode('meetings', setRawMeetings);
    listenOptionalNode('meetingBans', setRawMeetingBans);
    listenOptionalNode('globalMeetingBans', setRawGlobalMeetingBans);
    listenOptionalNode('meetingAttendance', setRawMeetingAttendance);
    listenOptionalNode('attendanceReports', setRawAttendanceReports);
    listenOptionalNode('communities', setRawCommunities);
    listenOptionalNode('communityChannels', setRawCommunityChannels);
    listenOptionalNode('communityPosts', setRawCommunityPosts);
    listenOptionalNode('inAppBroadcasts', setRawInAppBroadcasts);
    listenOptionalNode('broadcastAlerts', setRawBroadcastAlerts);
    listenOptionalNode('withdrawalRequests', setRawWithdrawalRequests);
    listenOptionalNode('withdrawals', setRawWithdrawals);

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
      communities: rawCommunities,
      communityPosts: rawCommunityPosts,
      inAppBroadcasts: rawInAppBroadcasts,
      broadcastAlerts: rawBroadcastAlerts,
      withdrawalRequests: rawWithdrawalRequests,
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
      rawCommunities,
      rawCommunityPosts,
      rawInAppBroadcasts,
      rawBroadcastAlerts,
      rawWithdrawalRequests,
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
    () =>
      mergeAllWithdrawals([
        { rootPath: 'hostWithdrawals', data: rawHostWithdrawals },
        { rootPath: 'withdrawalRequests', data: rawWithdrawalRequests },
        { rootPath: 'withdrawals', data: rawWithdrawals },
      ]),
    [rawHostWithdrawals, rawWithdrawalRequests, rawWithdrawals]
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

  const liveStreams = useMemo(
    () =>
      normalizeLiveStreams([
        { rootPath: 'liveStreams', data: rawLiveStreams },
        { rootPath: 'liveBroadcasts', data: rawLiveBroadcasts },
        { rootPath: 'broadcasts', data: rawBroadcasts },
      ]),
    [rawLiveStreams, rawLiveBroadcasts, rawBroadcasts]
  );

  const liveMeetings = useMemo(
    () =>
      normalizeLiveMeetings([
        { rootPath: 'liveMeetings', data: rawLiveMeetings },
        { rootPath: 'meetings', data: rawMeetings },
      ]),
    [rawLiveMeetings, rawMeetings]
  );

  const meetingBans = useMemo(
    () =>
      normalizeMeetingBans(
        [
          { rootPath: 'meetingBans', data: rawMeetingBans },
          { rootPath: 'globalMeetingBans', data: rawGlobalMeetingBans },
        ],
        liveMeetings
      ),
    [rawMeetingBans, rawGlobalMeetingBans, liveMeetings]
  );

  const meetingAttendance = useMemo(
    () =>
      normalizeMeetingAttendance(
        [
          { rootPath: 'meetingAttendance', data: rawMeetingAttendance },
          { rootPath: 'attendanceReports', data: rawAttendanceReports },
        ],
        liveMeetings
      ),
    [rawMeetingAttendance, rawAttendanceReports, liveMeetings]
  );

  const communities = useMemo(
    () =>
      normalizeCommunities([
        { rootPath: 'communities', data: rawCommunities },
        { rootPath: 'communityChannels', data: rawCommunityChannels },
      ]),
    [rawCommunities, rawCommunityChannels]
  );

  const communityPosts = useMemo(
    () => normalizeCommunityPosts(rawCommunityPosts),
    [rawCommunityPosts]
  );

  const inAppBroadcasts = useMemo(
    () =>
      normalizeInAppBroadcasts([
        { rootPath: 'inAppBroadcasts', data: rawInAppBroadcasts },
        { rootPath: 'broadcastAlerts', data: rawBroadcastAlerts },
      ]),
    [rawInAppBroadcasts, rawBroadcastAlerts]
  );

  const meetingAuditRows = useMemo(
    () =>
      buildMeetingAuditLedger({
        liveMeetings,
        transactions,
        meetingAttendance,
        userMap,
      }),
    [liveMeetings, transactions, meetingAttendance, userMap]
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
    const now = Date.now();
    await update(ref(db, `users/${uid}`), {
      isBanned: banned,
      banned,
      accountStatus: banned ? 'banned' : 'active',
      status: banned ? 'banned' : 'active',
      isActive: !banned,
      banReason: banned ? reason.trim() || 'Violated community guidelines' : '',
      bannedAt: banned ? now : null,
      updatedAt: now,
    });
  };

  const setUserMuteState = async (uid: string, muted: boolean, reason = '') => {
    const now = Date.now();
    await update(ref(db, `users/${uid}`), {
      isMuted: muted,
      muted,
      muteReason: muted ? reason.trim() || 'Muted by Admin' : '',
      mutedAt: muted ? now : null,
      accountStatus: muted ? 'muted' : 'active',
      status: muted ? 'muted' : 'active',
      updatedAt: now,
    });
  };

  const deleteUser = async (uid: string) => {
    const now = Date.now();
    await update(ref(db, `users/${uid}`), {
      isDeleted: true,
      deleted: true,
      isActive: false,
      isOnline: false,
      accountStatus: 'deleted',
      status: 'deleted',
      deletedAt: now,
      updatedAt: now,
    });
  };

  const restoreDeletedUser = async (uid: string) => {
    const now = Date.now();
    await update(ref(db, `users/${uid}`), {
      isDeleted: false,
      deleted: false,
      isActive: true,
      isBanned: false,
      banned: false,
      accountStatus: 'active',
      status: 'active',
      deletedAt: null,
      updatedAt: now,
    });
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

  const forceEndLiveStream = async (stream: LiveStreamItem) => {
    const now = Date.now();
    await update(ref(db, stream.rawPath), {
      forceEndedByAdmin: true,
      status: 'ended',
      isLive: false,
      isActive: false,
      endedAt: now,
      updatedAt: now,
    });
  };

  const forceEndLiveMeeting = async (meeting: LiveMeetingItem) => {
    const now = Date.now();
    await update(ref(db, meeting.rawPath), {
      forceEndedByAdmin: true,
      status: 'ended',
      isLive: false,
      isActive: false,
      endedAt: now,
      updatedAt: now,
    });
  };

  const unbanFromMeetingOrGlobal = async (ban: MeetingBanRecord) => {
    const ops: Promise<void>[] = [remove(ref(db, ban.rawPath))];
    if (ban.scope === 'meeting' && ban.meetingId && ban.uid) {
      ops.push(
        remove(ref(db, `liveMeetings/${ban.meetingId}/bannedUsers/${ban.uid}`)).catch(() => {})
      );
      ops.push(
        remove(ref(db, `meetings/${ban.meetingId}/bannedUsers/${ban.uid}`)).catch(() => {})
      );
    }
    await Promise.all(ops);
  };

  const addGlobalMeetingBan = async ({
    uid,
    userName,
    reason,
  }: {
    uid: string;
    userName: string;
    reason: string;
  }) => {
    const cleanUid = uid.trim();
    if (!cleanUid) throw new Error('User UID is required');
    const now = Date.now();
    const matchedUser = userMap.get(cleanUid);
    await set(ref(db, `meetingBans/${cleanUid}`), {
      uid: cleanUid,
      userName: userName.trim() || matchedUser?.name || cleanUid,
      scope: 'global',
      reason: reason.trim() || 'Banned from Live & Meetings by Admin',
      bannedBy: 'Admin',
      bannedAt: now,
      createdAt: now,
    });
  };

  const saveCommunity = async (input: SaveCommunityInput): Promise<string> => {
    const now = Date.now();
    const id =
      input.id?.trim() ||
      push(ref(db, 'communities')).key ||
      `comm_${now.toString(36)}`;
    const matchedOwner = input.ownerUid.trim() ? userMap.get(input.ownerUid.trim()) : undefined;
    const payload = {
      id,
      name: input.name.trim(),
      description: input.description.trim(),
      category: input.category.trim() || 'General',
      ownerUid: input.ownerUid.trim(),
      ownerName: input.ownerName.trim() || matchedOwner?.name || 'HoneyBee Host',
      avatarUrl: input.avatarUrl.trim(),
      memberCount: Math.max(0, Math.round(Number(input.memberCount) || 0)),
      broadcastOnly: Boolean(input.broadcastOnly),
      isActive: Boolean(input.isActive),
      updatedAt: now,
    };
    const existing = communities.find((c) => c.id === id);
    const targetPath = existing?.rawPath || `communities/${id}`;
    await update(ref(db, targetPath), {
      ...payload,
      createdAt: existing?.createdAt ?? now,
    });
    return id;
  };

  const deleteCommunity = async (community: CommunityItem) => {
    await remove(ref(db, community.rawPath));
  };

  const deleteCommunityPost = async (post: CommunityPostItem) => {
    await remove(ref(db, post.rawPath));
  };

  const sendInAppBroadcast = async (input: SendInAppBroadcastInput): Promise<string> => {
    const now = Date.now();
    const broadcastId = push(ref(db, 'inAppBroadcasts')).key || `bc_${now}`;
    const cleanTitle = input.title.trim();
    const cleanMessage = input.message.trim();
    const cleanMediaUrl = (input.mediaUrl || '').trim();
    const cleanMediaTitle = (input.mediaTitle || '').trim();
    const cleanMeetingId = (input.meetingId || '').trim();
    const cleanCommunityId = input.targetScope === 'community' ? (input.communityId || '').trim() : '';
    const cleanCommunityName =
      input.targetScope === 'community'
        ? (input.communityName || communities.find((c) => c.id === cleanCommunityId)?.name || cleanCommunityId)
        : 'All App Users';

    const payload = {
      id: broadcastId,
      title: cleanTitle,
      message: cleanMessage,
      type: input.type,
      targetScope: input.targetScope,
      communityId: cleanCommunityId,
      communityName: cleanCommunityName,
      mediaUrl: cleanMediaUrl,
      mediaTitle: cleanMediaTitle,
      meetingId: cleanMeetingId,
      sentPush: input.sentPush,
      showPopup: true,
      popupActive: true,
      createdBy: 'Admin',
      createdAt: now,
      timestamp: now,
    };

    const updates: Record<string, unknown> = {
      [`inAppBroadcasts/${broadcastId}`]: payload,
      [`broadcastAlerts/${broadcastId}`]: payload,
      'appConfig/latestBroadcast': payload,
    };

    if (input.targetScope === 'community' && cleanCommunityId) {
      updates[`communityPosts/${cleanCommunityId}/${broadcastId}`] = {
        id: broadcastId,
        communityId: cleanCommunityId,
        authorUid: 'admin',
        authorName: 'HoneyBee Admin',
        type: input.type,
        title: cleanTitle,
        text: `${cleanTitle}: ${cleanMessage}`,
        message: cleanMessage,
        mediaUrl: cleanMediaUrl,
        mediaTitle: cleanMediaTitle,
        meetingId: cleanMeetingId,
        isBroadcast: true,
        createdAt: now,
        timestamp: now,
      };
    }

    await update(ref(db), updates);
    return broadcastId;
  };

  const deleteInAppBroadcast = async (alert: InAppBroadcastAlert) => {
    const ops: Promise<void>[] = [remove(ref(db, alert.rawPath))];
    if (alert.rawPath.startsWith('inAppBroadcasts/')) {
      ops.push(remove(ref(db, `broadcastAlerts/${alert.id}`)).catch(() => {}));
    } else if (alert.rawPath.startsWith('broadcastAlerts/')) {
      ops.push(remove(ref(db, `inAppBroadcasts/${alert.id}`)).catch(() => {}));
    }
    await Promise.all(ops);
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
    const sortOrder = Math.max(
      1,
      Math.round(Number(persona.sortOrder ?? aiPersonas.length + 1) || 1)
    );
    const showInLiveTab = persona.showInLiveTab !== false;

    // Dual-sync: write to /aiPersonas/{botId} (preserving gallery) AND mirror public fields to /users/{botId}
    const updates: Record<string, unknown> = {
      [`aiPersonas/${botId}/id`]: botId,
      [`aiPersonas/${botId}/uid`]: botId,
      [`aiPersonas/${botId}/name`]: cleanName,
      [`aiPersonas/${botId}/age`]: cleanAge,
      [`aiPersonas/${botId}/gender`]: cleanGender,
      [`aiPersonas/${botId}/bio`]: cleanBio,
      [`aiPersonas/${botId}/personaPrompt`]: cleanPrompt,
      [`aiPersonas/${botId}/systemPrompt`]: cleanPrompt,
      [`aiPersonas/${botId}/tags`]: cleanTags,
      [`aiPersonas/${botId}/voiceName`]: persona.voiceName,
      [`aiPersonas/${botId}/photoUrl`]: cleanPhoto,
      [`aiPersonas/${botId}/photoURL`]: cleanPhoto,
      [`aiPersonas/${botId}/avatar`]: cleanPhoto,
      [`aiPersonas/${botId}/isOnline`]: Boolean(persona.isOnline),
      [`aiPersonas/${botId}/isActive`]: Boolean(persona.isActive),
      [`aiPersonas/${botId}/enabled`]: Boolean(persona.isActive),
      [`aiPersonas/${botId}/isFreeAI`]: isFreeAI,
      [`aiPersonas/${botId}/freeChat`]: isFreeAI,
      [`aiPersonas/${botId}/chatCoinCost`]: isFreeAI ? 0 : null,
      [`aiPersonas/${botId}/sortOrder`]: sortOrder,
      [`aiPersonas/${botId}/order`]: sortOrder,
      [`aiPersonas/${botId}/showInLiveTab`]: showInLiveTab,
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
      [`users/${botId}/sortOrder`]: sortOrder,
      [`users/${botId}/showInLiveTab`]: showInLiveTab,
      [`users/${botId}/isVerifiedHost`]: false,
      [`users/${botId}/updatedAt`]: now,
    };

    await update(ref(db), updates);
  };

  const reorderAiPersonas = async (orderedBotIds: string[]) => {
    const now = Date.now();
    const updates: Record<string, unknown> = {};
    orderedBotIds.forEach((botId, idx) => {
      const cleanId = botId.trim();
      if (!cleanId) return;
      const orderNum = idx + 1;
      updates[`aiPersonas/${cleanId}/sortOrder`] = orderNum;
      updates[`aiPersonas/${cleanId}/order`] = orderNum;
      updates[`aiPersonas/${cleanId}/updatedAt`] = now;
      updates[`users/${cleanId}/sortOrder`] = orderNum;
      updates[`users/${cleanId}/updatedAt`] = now;
    });
    if (Object.keys(updates).length > 0) {
      await update(ref(db), updates);
    }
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

  const saveMonetization = async (
    config: Partial<MonetizationConfig> &
      Pick<
        MonetizationConfig,
        | 'coinsPerInr'
        | 'perMessageCoinCharge'
        | 'humanHostReplyCoins'
        | 'aiAvatarReplyCoins'
        | 'followRewardCoins'
        | 'agencyWhatsappNumber'
        | 'agencyWhatsappTemplate'
        | 'voiceCallCoinsPerMin'
        | 'videoCallCoinsPerMin'
        | 'hostPayoutPercent'
        | 'aiAvatarHostSharePercent'
        | 'directHostReferralBonusInr'
        | 'referralLevelPercents'
        | 'minWithdrawalInr'
        | 'chatRetentionLimit'
      >
  ) => {
    const now = Date.now();
    const cleanAgencyPhone = (config.agencyWhatsappNumber || '').replace(/[^\d+]/g, '').trim();
    const cleanTemplate = (config.agencyWhatsappTemplate || '').trim();
    const merged: MonetizationConfig = {
      ...appConfig.monetization,
      ...config,
      agencyWhatsappNumber: cleanAgencyPhone,
      agencyWhatsappTemplate: cleanTemplate,
      hostFundedAttendanceOnly: true,
    };

    await update(ref(db, 'appConfig/monetization'), {
      ...merged,
      activity_rewards_enabled: Boolean(merged.activityRewardsEnabled),
      updatedAt: now,
    });
    await update(ref(db, 'appConfig'), {
      voiceCallCoinsPerMin: merged.voiceCallCoinsPerMin,
      videoCallCoinsPerMin: merged.videoCallCoinsPerMin,
      perMessageCoinCharge: merged.perMessageCoinCharge,
      humanHostReplyCoins: merged.humanHostReplyCoins,
      aiAvatarReplyCoins: merged.aiAvatarReplyCoins,
      followRewardCoins: merged.followRewardCoins,
      minWithdrawalCoins: merged.minWithdrawalCoins,
      minWithdrawalInr: merged.minWithdrawalInr,
      inrPer1000Coins: merged.inrPer1000Coins,
      attendanceRewardCoinsPerMin: merged.attendanceRewardCoinsPerMin,
      activity_rewards_enabled: Boolean(merged.activityRewardsEnabled),
      paidLiveChatCoins: merged.paidLiveChatCoins,
      paidVoiceMicQuestionCoins: merged.paidVoiceMicQuestionCoins,
      hostFundedAttendanceOnly: true,
      agencyWhatsapp: cleanAgencyPhone,
      agencyWhatsappNumber: cleanAgencyPhone,
      agencyWhatsappTemplate: cleanTemplate,
      coinEconomy: {
        attendanceRewardCoinsPerMin: merged.attendanceRewardCoinsPerMin,
        activity_rewards_enabled: Boolean(merged.activityRewardsEnabled),
        minWithdrawalCoins: merged.minWithdrawalCoins,
        minWithdrawalInr: merged.minWithdrawalInr,
        inrPer1000Coins: merged.inrPer1000Coins,
        paidLiveChatCoins: merged.paidLiveChatCoins,
        paidVoiceMicQuestionCoins: merged.paidVoiceMicQuestionCoins,
        directHostReferralBonusInr: merged.directHostReferralBonusInr,
        referralLevelPercents: merged.referralLevelPercents,
        hostFundedAttendanceOnly: true,
        updatedAt: now,
      },
      economyRates: {
        perMessageCoinCharge: merged.perMessageCoinCharge,
        userChatDeductionRate: merged.perMessageCoinCharge,
        humanHostReplyCoins: merged.humanHostReplyCoins,
        aiAvatarReplyCoins: merged.aiAvatarReplyCoins,
        followRewardCoins: merged.followRewardCoins,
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

  const saveCoinEconomySettings = async (config: MonetizationConfig) => {
    await saveMonetization({
      ...config,
      hostFundedAttendanceOnly: true,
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
      hostSharePercent: Math.min(100, Math.max(0, Number(gift.hostSharePercent ?? 50) || 0)),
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
    const targetPath = w.rawPath || `hostWithdrawals/${w.id}`;

    const updates: Record<string, unknown> = {
      [`${targetPath}/status`]: 'paid',
      [`${targetPath}/payoutRef`]: cleanRef,
      [`${targetPath}/utr`]: cleanRef,
      [`${targetPath}/adminNote`]: cleanRef,
      [`${targetPath}/paidAt`]: now,
      [`${targetPath}/updatedAt`]: now,
      [`${targetPath}/balanceDeducted`]: true,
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
        const nextCoins = Math.max(0, (host.coins || 0) - w.coinsDeducted);
        updates[`users/${host.uid}/${host.coinKey}`] = nextCoins;
        if (host.coinKey !== 'coins') {
          updates[`users/${host.uid}/coins`] = nextCoins;
        }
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
        reason: `Withdrawal Paid (₹${w.amountInr}) · Ref: ${cleanRef}`,
        timestamp: now,
        createdAt: now,
      };
    }

    await update(ref(db), updates);
  };

  const rejectWithdrawal = async (w: HostWithdrawal, rejectionReason: string) => {
    const now = Date.now();
    const cleanReason = rejectionReason.trim() || 'Rejected by admin';
    const user = userMap.get(w.uid);
    const targetPath = w.rawPath || `hostWithdrawals/${w.id}`;

    const updates: Record<string, unknown> = {
      [`${targetPath}/status`]: 'rejected',
      [`${targetPath}/rejectionReason`]: cleanReason,
      [`${targetPath}/adminNote`]: cleanReason,
      [`${targetPath}/rejectedAt`]: now,
      [`${targetPath}/updatedAt`]: now,
    };

    // Atomic coin + INR wallet refund if not already restored
    if (user && !w.balanceRestored) {
      const shouldRefundCoins = w.coinsDeducted > 0 && (w.balanceDeducted || w.source !== 'hostWithdrawals' || user.coins >= 0);
      if (w.coinsDeducted > 0 && (w.balanceDeducted || Boolean(w.raw.coinsPreDeducted ?? true))) {
        const nextCoins = Math.round((user.coins || 0) + w.coinsDeducted);
        updates[`users/${user.uid}/${user.coinKey}`] = nextCoins;
        if (user.coinKey !== 'coins') {
          updates[`users/${user.uid}/coins`] = nextCoins;
        }
        if (w.source === 'hostWithdrawals') {
          updates[`users/${user.uid}/hostEarnedCoins`] =
            (user.hostEarnedCoins || 0) + w.coinsDeducted;
        }
      }
      if (w.balanceDeducted && w.amountInr > 0 && user.isHost) {
        updates[`users/${user.uid}/hostWalletInr`] = (user.hostWalletInr || 0) + w.amountInr;
      }
      updates[`users/${user.uid}/updatedAt`] = now;
      updates[`${targetPath}/balanceRestored`] = true;
      updates[`${targetPath}/coinsRefunded`] = Boolean(shouldRefundCoins);

      if (w.coinsDeducted > 0) {
        const txKey = push(ref(db, 'transactions')).key;
        if (txKey) {
          updates[`transactions/${txKey}`] = {
            uid: w.uid,
            userId: w.uid,
            amount: w.coinsDeducted,
            amountInr: w.amountInr,
            type: 'withdrawal_refund',
            reason: `Withdrawal Rejected & Refunded (+${w.coinsDeducted} Coins): ${cleanReason}`,
            balanceBefore: user.coins,
            balanceAfter: Math.round((user.coins || 0) + w.coinsDeducted),
            timestamp: now,
            createdAt: now,
          };
        }
      }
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
    liveStreams,
    liveMeetings,
    meetingBans,
    meetingAttendance,
    communities,
    communityPosts,
    inAppBroadcasts,
    meetingAuditRows,
    updateUserProfile,
    adjustUserCoins,
    setUserBanState,
    setUserMuteState,
    deleteUser,
    restoreDeletedUser,
    deleteMessage,
    deleteChatThread,
    deleteLike,
    forceEndCall,
    forceEndLiveStream,
    forceEndLiveMeeting,
    unbanFromMeetingOrGlobal,
    addGlobalMeetingBan,
    saveCommunity,
    deleteCommunity,
    deleteCommunityPost,
    sendInAppBroadcast,
    deleteInAppBroadcast,
    saveAppConfig,
    saveGroqApiKey,
    saveAiBotConfig,
    saveReceptionistConfig,
    saveAnshikaConfig,
    saveAiPersona,
    reorderAiPersonas,
    toggleAiPersonaFreeMode,
    deleteAiPersona,
    saveAppTheme,
    saveBanners,
    seedDefaultCategories,
    saveCategory,
    deleteCategory,
    saveMonetization,
    saveCoinEconomySettings,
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
