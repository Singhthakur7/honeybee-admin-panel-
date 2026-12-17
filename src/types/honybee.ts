export type ModuleKey =
  | 'overview'
  | 'users'
  | 'aiChatbots'
  | 'categories'
  | 'monetization'
  | 'economySettings'
  | 'meetingAudit'
  | 'withdrawals'
  | 'giftsStore'
  | 'hosts'
  | 'communities'
  | 'chats'
  | 'likes'
  | 'transactions'
  | 'calls'
  | 'liveMeetings'
  | 'media'
  | 'push'
  | 'appUpdate'
  | 'dbExplorer'
  | 'settings';

export type HostLevel = 'Bronze' | 'Silver' | 'Gold' | 'Diamond';

export interface NormalizedUser {
  uid: string;
  name: string;
  nameKey: string;
  email: string;
  emailVerified: boolean;
  phone: string;
  bio: string;
  age: number | null;
  gender: string;
  avatar: string;
  avatarKey: string;
  coins: number;
  coinKey: string;
  isOnline: boolean;
  isBanned: boolean;
  banReason: string;
  isMuted: boolean;
  muteReason: string;
  isDeleted: boolean;
  accountStatus: 'active' | 'muted' | 'inactive' | 'banned' | 'deleted';
  isVerified: boolean;
  isAiBot: boolean;
  isFreeAI: boolean;
  role: string;
  tags: string[];
  isHost: boolean;
  isVerifiedHost: boolean;
  hostTier: string;
  hostLevel: HostLevel;
  salaryLevel: number;
  todayActiveMinutes: number;
  attendanceScore: number;
  followersCount: number;
  viewsCount: number;
  salaryBalanceInr: number;
  starRating: number;
  ratingCount: number;
  aiAvatarEnabled: boolean;
  aiAvatarMode: 'auto' | 'manual';
  todayEarnedCoins: number;
  lifetimeEarnedCoins: number;
  hostEarnedCoins: number;
  hostTotalEarnedCoins: number;
  hostWalletInr: number;
  referralEarnedInr: number;
  referralCode: string;
  referredBy: string;
  referredByUid: string;
  oneSignalSubId: string;
  createdAt: number | null;
  lastSeen: number | null;
  raw: Record<string, unknown>;
}

export interface UserRatingReview {
  id: string;
  targetUid: string;
  reviewerUid: string;
  reviewerName: string;
  stars: number;
  comment: string;
  timestamp: number | null;
}

export interface NormalizedMessage {
  id: string;
  chatId: string;
  senderId: string;
  receiverId: string;
  text: string;
  imageUrl: string;
  timestamp: number | null;
  type: string;
  callType: string;
  duration: string;
  rawPath: string;
  raw: Record<string, unknown>;
}

export interface NormalizedChatThread {
  chatId: string;
  participants: string[];
  lastMessage: string;
  lastMessageTime: number | null;
  messageCount: number;
  messages: NormalizedMessage[];
  source: 'chats' | 'userChats' | 'both';
  rawPath: string;
  raw: Record<string, unknown>;
}

export interface NormalizedLike {
  id: string;
  fromUid: string;
  toUid: string;
  timestamp: number | null;
  isMutual: boolean;
  rawPath: string;
  raw: Record<string, unknown>;
}

export type TransactionCategory = 'credit' | 'debit' | 'bonus' | 'referral' | 'admin';

export type LedgerTxType =
  | 'recharge'
  | 'chat_spend'
  | 'gift'
  | 'voice_call'
  | 'host_earning'
  | 'ai_avatar_earning'
  | 'referral_bonus'
  | 'referral_commission'
  | 'store_purchase'
  | 'withdrawal'
  | 'admin'
  | 'other';

export interface NormalizedTransaction {
  id: string;
  uid: string;
  amount: number;
  amountInr: number | null;
  isDebit: boolean;
  category: TransactionCategory;
  ledgerType: LedgerTxType;
  rawType: string;
  reason: string;
  timestamp: number | null;
  balanceAfter: number | null;
  rawPath: string;
  raw: Record<string, unknown>;
}

export type CallSource = 'calls' | 'callLogs' | 'callHistory' | 'chats';

export interface NormalizedCall {
  id: string;
  callerId: string;
  receiverId: string;
  callType: 'voice' | 'video';
  status: string;
  duration: string;
  channelName: string;
  startedAt: number | null;
  source: CallSource;
  isLive: boolean;
  rawPath: string;
  raw: Record<string, unknown>;
}

export interface PromoBanner {
  id: string;
  title: string;
  imageUrl: string;
  actionUrl: string;
  targetLink: string;
  isActive: boolean;
  order: number;
  createdAt: number;
}

export interface AiBotConfig {
  enabled: boolean;
  autoGreetOnLogin: boolean;
  apiBaseUrl: string;
  apiKey: string;
  model: string;
}

export type ReceptionistVoiceName = 'Kore' | 'Aoede' | 'Puck' | 'Charon' | 'Fenrir';

export interface ReceptionistConfig {
  enabled: boolean;
  geminiApiKey: string;
  voiceName: ReceptionistVoiceName;
  maxSessionSeconds: number;
  customNotes: string;
}

export interface AnshikaVoiceConfig {
  enabled: boolean;
  assistantName: string;
  voiceName: ReceptionistVoiceName;
  customExtraKnowledge: string;
}

export interface AiPersona {
  id: string;
  name: string;
  age: number;
  gender: string;
  bio: string;
  personaPrompt: string;
  tags: string[];
  voiceName: ReceptionistVoiceName;
  photoUrl: string;
  isOnline: boolean;
  isActive: boolean;
  isFreeAI: boolean;
  sortOrder: number;
  showInLiveTab: boolean;
  gallery: PersonaPhoto[];
  createdAt: number | null;
  raw: Record<string, unknown>;
}

export interface AppThemeConfig {
  defaultTheme: 'dark' | 'light';
  allowUserThemeSwitch: boolean;
}

export interface AppCategory {
  id: string;
  name: string;
  emoji: string;
  subtitle: string;
  sortOrder: number;
  isActive: boolean;
}

export interface MonetizationConfig {
  coinsPerInr: number;
  perMessageCoinCharge: number;
  humanHostReplyCoins: number;
  aiAvatarReplyCoins: number;
  followRewardCoins: number;
  agencyWhatsappNumber: string;
  agencyWhatsappTemplate: string;
  voiceCallCoinsPerMin: number;
  videoCallCoinsPerMin: number;
  hostPayoutPercent: number;
  aiAvatarHostSharePercent: number;
  directHostReferralBonusInr: number;
  referralLevelPercents: number[];
  minWithdrawalInr: number;
  minWithdrawalCoins: number;
  inrPer1000Coins: number;
  attendanceRewardCoinsPerMin: number;
  activityRewardsEnabled: boolean;
  paidLiveChatCoins: number;
  paidVoiceMicQuestionCoins: number;
  hostFundedAttendanceOnly: boolean;
  chatRetentionLimit: number;
}

export interface CoinPack {
  id: string;
  title?: string;
  inrPrice: number;
  coins: number;
  bonusCoins: number;
  badge: string;
  imageUrl?: string;
  isComboVip: boolean;
  offerEndsAt: number | null;
  isActive: boolean;
}

export interface RechargeRequest {
  id: string;
  uid: string;
  userName: string;
  userPhone: string;
  packId: string;
  packTitle: string;
  coins: number;
  bonusCoins: number;
  amountInr: number;
  utrOrNote: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string;
  coinsCredited: boolean;
  createdAt: number | null;
  updatedAt: number | null;
  raw: Record<string, unknown>;
}

export interface ChatGift {
  id: string;
  name: string;
  emoji: string;
  imageUrl: string;
  coinPrice: number;
  hostSharePercent: number;
  isActive: boolean;
}

export type StoreItemType = 'frame' | 'ride' | 'bubble' | 'green_tick' | 'boost';
export type StoreItemRole = 'user' | 'host' | 'both';

export interface StoreItem {
  id: string;
  name: string;
  type: StoreItemType;
  coinPrice: number;
  durationDays: number;
  imageUrl: string;
  forRole: StoreItemRole;
  isActive: boolean;
}

export interface PersonaPhoto {
  id: string;
  url: string;
  caption: string;
  createdAt: number;
}

export interface HostUpgradeTier {
  id: string;
  name: string;
  priceInr: number;
  feeInr: number;
  unlockedReferralLevels: number;
  monthlyPayoutCapInr: number;
  benefits: string[];
  isActive: boolean;
}

export interface HostSalaryLevelRule {
  level: number;
  label: string;
  dailySalaryInr: number;
  minAttendancePercent: number;
  minStarRating: number;
  minViews: number;
  minFollowers: number;
}

export interface HostDutyRulesConfig {
  dailyActiveDutyTargetMinutes: number;
  absentPenaltyPercent: number;
  levels: HostSalaryLevelRule[];
}

export interface HostDutyLogEntry {
  id: string;
  uid: string;
  dateKey: string;
  activeMinutes: number;
  targetMinutes: number;
  salaryLevel: number;
  amountDeltaInr: number;
  type: 'duty_met' | 'absent_penalty' | 'penalty_waived' | 'manual_adjustment';
  note: string;
  timestamp: number;
}

export interface HostSettingsConfig {
  registrationFeeBaseInr: number;
  gstInr: number;
  totalRegistrationFeeInr: number;
  upiOrPaymentInstructions: string;
  aiHostEngagementEnabled: boolean;
  maxEngagementCoinsPerHost: number;
  upgradeTiers: HostUpgradeTier[];
  dutyRules?: HostDutyRulesConfig;
}

export interface HostApplication {
  id: string;
  uid: string;
  userName: string;
  gender: string;
  phone: string;
  bio: string;
  type: 'onboarding' | 'tier_upgrade';
  requestedTier: string;
  targetTier: string;
  amountInr: number;
  paymentRef: string;
  screenshotUrl: string;
  referredByHostUid: string;
  referredByUid: string;
  referredByCode: string;
  bonusCredited: boolean;
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string;
  rejectionReason: string;
  createdAt: number | null;
  updatedAt: number | null;
  raw: Record<string, unknown>;
}

export interface HostWithdrawal {
  id: string;
  uid: string;
  userName: string;
  amountInr: number;
  coinsDeducted: number;
  upiId: string;
  bankDetails: string;
  status: 'pending' | 'paid' | 'rejected';
  payoutRef: string;
  rejectionReason: string;
  adminNote: string;
  balanceDeducted: boolean;
  balanceRestored: boolean;
  paidAt: number | null;
  createdAt: number | null;
  updatedAt: number | null;
  rawPath?: string;
  source?: 'hostWithdrawals' | 'withdrawalRequests' | 'withdrawals';
  raw: Record<string, unknown>;
}

export interface ReferralEarningEntry {
  id: string;
  uid: string;
  dateKey: string;
  fromUid: string;
  fromName: string;
  level: number;
  amountInr: number;
  coins: number;
  type: string;
  reason: string;
  timestamp: number | null;
}

export interface HostEarningEntry {
  id: string;
  uid: string;
  dateKey: string;
  coinsEarned: number;
  aiOfflineCoins: number;
  amountInr: number;
  source: string;
  timestamp: number | null;
}

export interface ViolationRecord {
  id: string;
  uid: string;
  userName: string;
  role: 'user' | 'host';
  severity: 'warning' | 'strike' | 'ban';
  reason: string;
  actionTaken: string;
  status: 'active' | 'resolved';
  createdAt: number | null;
  raw: Record<string, unknown>;
}

export interface AdminNotificationRecord {
  id: string;
  title: string;
  message: string;
  targetType: 'all' | 'user';
  targetUid: string;
  targetLabel: string;
  imageUrl: string;
  oneSignalId: string;
  recipients: number | null;
  status: 'sent' | 'failed';
  error: string;
  timestamp: number;
  raw: Record<string, unknown>;
}

export interface AppConfig {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  welcomeBonusCoins: number;
  referralRewardCoins: number;
  voiceCallCoinsPerMin: number;
  videoCallCoinsPerMin: number;
  minAppVersion: string;
  forceUpdate: boolean;
  appDownloadUrl: string;
  supportEmail: string;
  supportWhatsapp: string;
  privacyPolicyUrl: string;
  groqApiKey: string;
  banners: PromoBanner[];
  ads: PromoBanner[];
  aiBot: AiBotConfig;
  receptionist: ReceptionistConfig;
  anshika: AnshikaVoiceConfig;
  theme: AppThemeConfig;
  categories: AppCategory[];
  monetization: MonetizationConfig;
  coinPacks: CoinPack[];
  gifts: ChatGift[];
  storeItems: StoreItem[];
  hostSettings: HostSettingsConfig;
  raw: Record<string, unknown>;
}

export interface MediaItem {
  id: string;
  url: string;
  source: 'avatar' | 'chat';
  ownerUid: string;
  chatId?: string;
  messageId?: string;
  timestamp: number | null;
  label: string;
}

export interface RawJsonTarget {
  title: string;
  path: string;
  data: unknown;
}

export interface RawNodeMap {
  users: unknown;
  chats: unknown;
  userChats: unknown;
  likes: unknown;
  transactions: unknown;
  calls: unknown;
  callLogs: unknown;
  callHistory: unknown;
  appConfig: unknown;
  adminNotifications: unknown;
  aiPersonas: unknown;
  hostApplications: unknown;
  hostWithdrawals: unknown;
  hostEarnings: unknown;
  referralEarnings: unknown;
  ratings: unknown;
  violations: unknown;
  rechargeRequests: unknown;
  hostDutyLogs: unknown;
  communities: unknown;
  communityPosts: unknown;
  inAppBroadcasts: unknown;
  broadcastAlerts: unknown;
  withdrawalRequests: unknown;
}

export interface AppUpdateRelease {
  versionCode: number;
  versionName: string;
  apkUrl: string;
  releaseNotes: string;
  forceUpdate: boolean;
  updatedAt: number;
}

export interface AppUpdateHistoryItem extends AppUpdateRelease {
  id: string;
}

export interface LiveStreamItem {
  id: string;
  hostUid: string;
  hostName: string;
  title: string;
  agenda: string;
  status: 'live' | 'scheduled' | 'ended';
  scheduledAt: number | null;
  startedAt: number | null;
  endedAt: number | null;
  viewerCount: number;
  forceEndedByAdmin: boolean;
  rawPath: string;
  raw: Record<string, unknown>;
}

export interface LiveMeetingItem {
  id: string;
  hostUid: string;
  hostName: string;
  title: string;
  agenda: string;
  status: 'live' | 'scheduled' | 'ended';
  waitingRoomEnabled: boolean;
  waitingCount: number;
  activeParticipantCount: number;
  pdfPresentationActive: boolean;
  pdfTitle: string;
  scheduledAt: number | null;
  startedAt: number | null;
  endedAt: number | null;
  forceEndedByAdmin: boolean;
  bannedUids: string[];
  rawPath: string;
  raw: Record<string, unknown>;
}

export interface MeetingBanRecord {
  id: string;
  uid: string;
  userName: string;
  scope: 'global' | 'meeting';
  meetingId: string;
  meetingTitle: string;
  reason: string;
  bannedBy: string;
  bannedAt: number | null;
  rawPath: string;
  raw: Record<string, unknown>;
}

export interface MeetingAttendanceRecord {
  id: string;
  meetingId: string;
  meetingTitle: string;
  hostName: string;
  uid: string;
  userName: string;
  joinTime: number | null;
  leaveTime: number | null;
  totalActiveMinutes: number;
  coinsEarned: number;
  rawPath: string;
  raw: Record<string, unknown>;
}

export interface CommunityItem {
  id: string;
  name: string;
  description: string;
  category: string;
  ownerUid: string;
  ownerName: string;
  avatarUrl: string;
  memberCount: number;
  broadcastOnly: boolean;
  isActive: boolean;
  createdAt: number | null;
  updatedAt: number | null;
  rawPath: string;
  raw: Record<string, unknown>;
}

export type BroadcastMediaType = 'text' | 'photo' | 'voice' | 'pdf' | 'live_meeting_alert';

export interface CommunityPostItem {
  id: string;
  communityId: string;
  authorUid: string;
  authorName: string;
  type: BroadcastMediaType;
  text: string;
  mediaUrl: string;
  mediaTitle: string;
  meetingId: string;
  isBroadcast: boolean;
  createdAt: number | null;
  rawPath: string;
  raw: Record<string, unknown>;
}

export interface InAppBroadcastAlert {
  id: string;
  title: string;
  message: string;
  type: BroadcastMediaType;
  targetScope: 'all' | 'community';
  communityId: string;
  communityName: string;
  mediaUrl: string;
  mediaTitle: string;
  meetingId: string;
  sentPush: boolean;
  createdBy: string;
  createdAt: number | null;
  rawPath: string;
  raw: Record<string, unknown>;
}

export interface MeetingAuditRow {
  meetingId: string;
  meetingTitle: string;
  hostUid: string;
  hostName: string;
  status: 'live' | 'scheduled' | 'ended';
  startedAt: number | null;
  startingCoinBalance: number;
  totalAttendeeMinutesFunded: number;
  hostDeductedCoins: number;
  attendeeCreditedCoins: number;
  varianceCoins: number;
  hostPaidChatCoinsEarned: number;
  hostPaidVoiceCoinsEarned: number;
  hostGiftsCoinsEarned: number;
  totalHostCoinsEarned: number;
  payoutTxCount: number;
  rewardTxCount: number;
}



