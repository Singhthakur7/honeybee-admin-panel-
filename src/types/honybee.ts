export type ModuleKey =
  | 'overview'
  | 'users'
  | 'categories'
  | 'monetization'
  | 'giftsStore'
  | 'hosts'
  | 'chats'
  | 'likes'
  | 'transactions'
  | 'calls'
  | 'media'
  | 'push'
  | 'dbExplorer'
  | 'settings';

export type HostLevel = 'Bronze' | 'Silver' | 'Gold' | 'Diamond';

export interface NormalizedUser {
  uid: string;
  name: string;
  nameKey: string;
  email: string;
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
  isVerified: boolean;
  isAiBot: boolean;
  isHost: boolean;
  isVerifiedHost: boolean;
  hostTier: string;
  hostLevel: HostLevel;
  starRating: number;
  aiAvatarEnabled: boolean;
  todayEarnedCoins: number;
  lifetimeEarnedCoins: number;
  hostWalletInr: number;
  referralCode: string;
  referredBy: string;
  oneSignalSubId: string;
  createdAt: number | null;
  lastSeen: number | null;
  raw: Record<string, unknown>;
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

export interface NormalizedTransaction {
  id: string;
  uid: string;
  amount: number;
  isDebit: boolean;
  category: TransactionCategory;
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
  voiceCallCoinsPerMin: number;
  videoCallCoinsPerMin: number;
  hostPayoutPercent: number;
  aiAvatarHostSharePercent: number;
  directHostReferralBonusInr: number;
  referralLevelPercents: number[];
  minWithdrawalInr: number;
  chatRetentionLimit: number;
}

export interface CoinPack {
  id: string;
  inrPrice: number;
  coins: number;
  bonusCoins: number;
  badge: string;
  isComboVip: boolean;
  offerEndsAt: number | null;
  isActive: boolean;
}

export interface ChatGift {
  id: string;
  name: string;
  emoji: string;
  imageUrl: string;
  coinPrice: number;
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
  feeInr: number;
  isActive: boolean;
}

export interface HostSettingsConfig {
  registrationFeeBaseInr: number;
  gstInr: number;
  totalRegistrationFeeInr: number;
  upiOrPaymentInstructions: string;
  aiHostEngagementEnabled: boolean;
  upgradeTiers: HostUpgradeTier[];
}

export interface HostApplication {
  id: string;
  uid: string;
  userName: string;
  type: 'onboarding' | 'tier_upgrade';
  requestedTier: string;
  amountInr: number;
  paymentRef: string;
  screenshotUrl: string;
  referredByHostUid: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string;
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
  adminNote: string;
  createdAt: number | null;
  updatedAt: number | null;
  raw: Record<string, unknown>;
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
  banners: PromoBanner[];
  aiBot: AiBotConfig;
  receptionist: ReceptionistConfig;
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
  violations: unknown;
}
