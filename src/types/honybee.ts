export type ModuleKey =
  | 'overview'
  | 'users'
  | 'chats'
  | 'likes'
  | 'transactions'
  | 'calls'
  | 'media'
  | 'push'
  | 'dbExplorer'
  | 'settings';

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
}
