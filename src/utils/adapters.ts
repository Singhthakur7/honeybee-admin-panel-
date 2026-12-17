import { APP_CONFIG } from '../config';
import type {
  AdminNotificationRecord,
  AiBotConfig,
  AiPersona,
  AnshikaVoiceConfig,
  AppCategory,
  AppConfig,
  AppThemeConfig,
  BroadcastMediaType,
  CallSource,
  ChatGift,
  CoinPack,
  CommunityItem,
  CommunityPostItem,
  HostApplication,
  HostDutyLogEntry,
  HostDutyRulesConfig,
  HostEarningEntry,
  HostLevel,
  HostSalaryLevelRule,
  HostSettingsConfig,
  HostUpgradeTier,
  HostWithdrawal,
  InAppBroadcastAlert,
  LedgerTxType,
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
  NormalizedMessage,
  NormalizedTransaction,
  NormalizedUser,
  PersonaPhoto,
  PromoBanner,
  RechargeRequest,
  ReceptionistConfig,
  ReceptionistVoiceName,
  ReferralEarningEntry,
  StoreItem,
  StoreItemRole,
  StoreItemType,
  TransactionCategory,
  UserRatingReview,
  ViolationRecord,
} from '../types/honybee';

export function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

export function isSafeHttpUrl(url: unknown): url is string {
  if (typeof url !== 'string' || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function parseTimestamp(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value < 1e12 ? value * 1000 : value;
  }
  if (typeof value === 'string' && value.trim()) {
    const num = Number(value.trim());
    if (Number.isFinite(num) && num > 0) {
      return num < 1e12 ? num * 1000 : num;
    }
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return null;
}

export function formatTimestamp(ts: number | null): string {
  if (!ts) return 'Unknown';
  try {
    const date = new Date(ts);
    const datePart = new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(date);
    const timePart = new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
    return `${datePart}, ${timePart}`;
  } catch {
    return 'Unknown';
  }
}

export function formatRelativeTime(ts: number | null): string {
  if (!ts) return 'Never';
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)}d ago`;
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(ts));
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('en-US').format(Math.round(n));
}

export function formatDuration(rawDuration: unknown): string {
  if (typeof rawDuration === 'string' && rawDuration.trim()) {
    const trimmed = rawDuration.trim();
    const numeric = Number(trimmed);
    if (!Number.isFinite(numeric)) return trimmed;
    rawDuration = numeric;
  }
  if (typeof rawDuration === 'number' && Number.isFinite(rawDuration) && rawDuration > 0) {
    const totalSec = rawDuration > 10_000 ? Math.round(rawDuration / 1000) : Math.round(rawDuration);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
  }
  return '';
}

function readString(obj: Record<string, unknown>, keys: string[], fallback = ''): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return fallback;
}

function detectExistingKey(obj: Record<string, unknown>, keys: string[], fallbackKey: string): string {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      return key;
    }
  }
  return fallbackKey;
}

function readNumber(obj: Record<string, unknown>, keys: string[]): number | null {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string' && val.trim() !== '') {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return null;
}

function readStringArray(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter((s) => s.length > 0);
  }
  if (typeof val === 'string' && val.trim()) {
    return val
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }
  if (isRecord(val)) {
    return Object.values(val)
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter((s) => s.length > 0);
  }
  return [];
}

export function normalizeUser(uid: string, rawInput: unknown): NormalizedUser {
  const raw = isRecord(rawInput) ? rawInput : {};
  const nameKeys = ['name', 'fullName', 'displayName', 'username', 'email'];
  const avatarKeys = ['photoUrl', 'photoURL', 'profilePhoto', 'profileImage', 'avatar', 'imageUrl'];
  const coinKeys = ['coins', 'walletCoins', 'wallet', 'balance'];

  const name = readString(raw, nameKeys, 'Unnamed User');
  const rawAvatar = readString(raw, avatarKeys, '');
  const avatar = isSafeHttpUrl(rawAvatar) ? rawAvatar : '';
  const coinsVal = readNumber(raw, coinKeys);

  const isOnline = Boolean(
    raw.isOnline ??
      raw.online ??
      (typeof raw.status === 'string' && raw.status.toLowerCase() === 'online') ??
      false
  );

  const rawAccountStatus = readString(raw, ['accountStatus', 'status', 'moderationStatus']).toLowerCase();
  const isDeleted = Boolean(raw.isDeleted ?? raw.deleted ?? rawAccountStatus === 'deleted');
  const isBanned = Boolean(
    raw.isBanned ??
      raw.banned ??
      raw.isBlocked ??
      (rawAccountStatus === 'banned' || rawAccountStatus === 'blocked')
  );
  const isMuted = Boolean(raw.isMuted ?? raw.muted ?? rawAccountStatus === 'muted');
  const accountStatus: NormalizedUser['accountStatus'] = isDeleted
    ? 'deleted'
    : isBanned
      ? 'banned'
      : isMuted
        ? 'muted'
        : raw.isActive === false || rawAccountStatus === 'inactive' || rawAccountStatus === 'suspended'
          ? 'inactive'
          : 'active';

  const isVerified = Boolean(raw.isVerified ?? raw.verified ?? false);
  const emailVerified = Boolean(raw.emailVerified ?? raw.isEmailVerified ?? isVerified ?? false);
  const isAiBot = Boolean(
    raw.isAiBot ??
      raw.aiBot ??
      (typeof raw.role === 'string' && raw.role.toLowerCase() === 'ai_bot') ??
      false
  );
  const isHost = Boolean(
    raw.isHost ??
      raw.host ??
      raw.isVerifiedHost ??
      (typeof raw.role === 'string' && raw.role.toLowerCase() === 'host') ??
      false
  );
  const isVerifiedHost = Boolean(
    raw.isVerifiedHost ?? raw.verifiedHost ?? raw.greenTick ?? false
  );
  const rawHostLevel = readString(raw, ['hostLevel', 'level'], 'Bronze');
  const hostLevel: HostLevel =
    rawHostLevel === 'Silver' || rawHostLevel === 'Gold' || rawHostLevel === 'Diamond'
      ? rawHostLevel
      : 'Bronze';
  const starRating = readNumber(raw, ['starRating', 'rating']) ?? 5.0;
  const ratingCount = readNumber(raw, ['ratingCount', 'reviewCount', 'totalRatings']) ?? 0;

  const rawAvatarMode = readString(raw, ['aiAvatarMode'], '').toLowerCase();
  const aiAvatarEnabled = Boolean(
    raw.aiAvatarEnabled ?? (rawAvatarMode === 'auto' || (isHost && rawAvatarMode !== 'manual'))
  );
  const aiAvatarMode: 'auto' | 'manual' =
    rawAvatarMode === 'manual' ? 'manual' : aiAvatarEnabled || rawAvatarMode === 'auto' ? 'auto' : 'manual';

  const hostEarnedCoins =
    readNumber(raw, ['hostEarnedCoins', 'todayEarnedCoins', 'todayEarningsCoins', 'dailyEarnedCoins']) ?? 0;
  const hostTotalEarnedCoins =
    readNumber(raw, ['hostTotalEarnedCoins', 'lifetimeEarnedCoins', 'totalEarnedCoins', 'earnedCoins']) ??
    hostEarnedCoins;
  const referralEarnedInr =
    readNumber(raw, ['referralEarnedInr', 'referralWalletInr']) ?? 0;
  const hostWalletInr =
    readNumber(raw, ['hostWalletInr', 'withdrawableInr', 'earningsInr']) ?? referralEarnedInr;

  const referredByUid = readString(raw, ['referredByUid', 'referredByHostUid', 'referredBy', 'invitedBy']);

  const age = readNumber(raw, ['age']);
  const createdAt =
    parseTimestamp(raw.createdAt) ??
    parseTimestamp(raw.timestamp) ??
    parseTimestamp(raw.joinedAt) ??
    parseTimestamp(raw.updatedAt) ??
    parseTimestamp(raw.lastSeen);

  const lastSeen =
    parseTimestamp(raw.lastSeen) ??
    parseTimestamp(raw.updatedAt) ??
    parseTimestamp(raw.timestamp) ??
    createdAt;

  const isFreeAI = Boolean(
    raw.isFreeAI ??
      raw.freeAi ??
      raw.isFreeChat ??
      raw.freeChat ??
      (isAiBot && readNumber(raw, ['chatCoinCost', 'perMessageCoinCharge']) === 0)
  );

  const rawSalaryLevel = readNumber(raw, ['salaryLevel', 'hostSalaryLevel', 'dutySalaryLevel']);
  const salaryLevel =
    rawSalaryLevel !== null && rawSalaryLevel >= 1 && rawSalaryLevel <= 5
      ? Math.round(rawSalaryLevel)
      : 1;

  const rawDutyMins = readNumber(raw, [
    'todayActiveMinutes',
    'activeDutyMinutes',
    'dutyMinutesToday',
    'todayDutyMinutes',
  ]);
  const rawDutySecs = readNumber(raw, ['todayActiveSeconds', 'dutySecondsToday', 'activeSecondsToday']);
  const todayActiveMinutes =
    rawDutyMins !== null
      ? Math.max(0, Math.round(rawDutyMins))
      : rawDutySecs !== null
        ? Math.max(0, Math.round(rawDutySecs / 60))
        : 0;

  const attendanceScore =
    readNumber(raw, ['attendanceScore', 'disciplineScore', 'attendancePercent']) ?? 100;
  const followersCount =
    readNumber(raw, ['followersCount', 'followerCount', 'followers', 'fansCount']) ?? 0;
  const viewsCount =
    readNumber(raw, ['viewsCount', 'profileViews', 'totalViews', 'views']) ?? 0;
  const salaryBalanceInr =
    readNumber(raw, ['salaryBalanceInr', 'dutySalaryBalanceInr', 'hostSalaryBalanceInr', 'salaryWalletInr']) ??
    0;

  return {
    uid,
    name,
    nameKey: detectExistingKey(raw, ['name', 'fullName', 'displayName', 'username'], 'name'),
    email: readString(raw, ['email', 'emailAddress']),
    emailVerified,
    phone: readString(raw, ['phone', 'phoneNumber', 'mobile']),
    bio: readString(raw, ['bio', 'about', 'description']),
    age: age !== null && age > 0 && age < 120 ? Math.round(age) : null,
    gender: readString(raw, ['gender', 'sex']),
    avatar,
    avatarKey: detectExistingKey(raw, avatarKeys, 'photoUrl'),
    coins: coinsVal ?? 0,
    coinKey: detectExistingKey(raw, coinKeys, 'coins'),
    isOnline,
    isBanned,
    banReason: readString(raw, ['banReason', 'blockReason']),
    isMuted,
    muteReason: readString(raw, ['muteReason']),
    isDeleted,
    accountStatus,
    isVerified,
    isAiBot,
    isFreeAI,
    role: readString(raw, ['role'], isAiBot ? 'ai_bot' : isHost ? 'host' : 'user'),
    tags: readStringArray(raw.tags ?? raw.categories),
    isHost,
    isVerifiedHost,
    hostTier: readString(raw, ['hostTier', 'tier'], isHost ? 'tier_1' : ''),
    hostLevel,
    salaryLevel,
    todayActiveMinutes,
    attendanceScore,
    followersCount,
    viewsCount,
    salaryBalanceInr,
    starRating,
    ratingCount,
    aiAvatarEnabled,
    aiAvatarMode,
    todayEarnedCoins: hostEarnedCoins,
    lifetimeEarnedCoins: hostTotalEarnedCoins,
    hostEarnedCoins,
    hostTotalEarnedCoins,
    hostWalletInr,
    referralEarnedInr,
    referralCode: readString(raw, ['referralCode', 'myReferralCode', 'inviteCode']),
    referredBy: referredByUid,
    referredByUid,
    oneSignalSubId: readString(raw, ['oneSignalSubId', 'oneSignalId', 'playerId', 'fcmToken']),
    createdAt,
    lastSeen,
    raw,
  };
}

function extractParticipantsFromChatId(chatId: string): string[] {
  if (chatId.includes('_')) {
    return chatId
      .split('_')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }
  if (chatId.includes('-')) {
    const parts = chatId.split('-').filter(Boolean);
    if (parts.length === 2) return parts;
  }
  return [];
}

function normalizeMessageRecord(
  chatId: string,
  msgId: string,
  rawMsg: Record<string, unknown>,
  rawPath: string
): NormalizedMessage {
  const rawImg = readString(rawMsg, [
    'imageUrl',
    'image',
    'mediaUrl',
    'photoUrl',
    'attachmentUrl',
    'url',
  ]);
  const text = readString(rawMsg, ['text', 'message', 'content', 'body']);
  const imageUrl = isSafeHttpUrl(rawImg)
    ? rawImg
    : isSafeHttpUrl(text) && /\.(jpg|jpeg|png|gif|webp)(\?|$)/i.test(text)
      ? text
      : '';

  const callType = readString(rawMsg, ['callType', 'callMode']);
  const duration = formatDuration(
    rawMsg.duration ?? rawMsg.callDuration ?? rawMsg.durationSeconds ?? rawMsg.length
  );

  return {
    id: msgId,
    chatId,
    senderId: readString(rawMsg, ['senderId', 'sender', 'senderUid', 'from', 'fromUid', 'uid']),
    receiverId: readString(rawMsg, ['receiverId', 'receiver', 'receiverUid', 'to', 'toUid']),
    text: imageUrl && text === imageUrl ? '' : text,
    imageUrl,
    timestamp:
      parseTimestamp(rawMsg.timestamp) ??
      parseTimestamp(rawMsg.createdAt) ??
      parseTimestamp(rawMsg.sentAt) ??
      parseTimestamp(rawMsg.time),
    type: readString(rawMsg, ['type', 'messageType'], imageUrl ? 'image' : 'text'),
    callType,
    duration,
    rawPath,
    raw: rawMsg,
  };
}

export function normalizeChatsAndUserChats(
  rawChats: unknown,
  rawUserChats: unknown
): NormalizedChatThread[] {
  const threadMap = new Map<string, NormalizedChatThread>();

  if (isRecord(rawChats)) {
    for (const [chatId, chatVal] of Object.entries(rawChats)) {
      if (!isRecord(chatVal)) continue;

      const messages: NormalizedMessage[] = [];
      const participantSet = new Set<string>(extractParticipantsFromChatId(chatId));

      const hasNestedMessages = isRecord(chatVal.messages);
      const messageContainer = hasNestedMessages
        ? (chatVal.messages as Record<string, unknown>)
        : chatVal;
      const basePath = hasNestedMessages ? `chats/${chatId}/messages` : `chats/${chatId}`;

      if (Array.isArray(chatVal.participants)) {
        for (const p of chatVal.participants) {
          if (typeof p === 'string' && p.trim()) participantSet.add(p.trim());
        }
      } else if (isRecord(chatVal.participants)) {
        for (const p of Object.keys(chatVal.participants)) {
          participantSet.add(p);
        }
      }

      for (const [entryKey, entryVal] of Object.entries(messageContainer)) {
        if (!isRecord(entryVal)) continue;
        if (
          !hasNestedMessages &&
          (entryKey === 'participants' || entryKey === 'metadata' || entryKey === 'typing')
        ) {
          continue;
        }
        const looksLikeMessage =
          'text' in entryVal ||
          'message' in entryVal ||
          'content' in entryVal ||
          'body' in entryVal ||
          'imageUrl' in entryVal ||
          'image' in entryVal ||
          'mediaUrl' in entryVal ||
          'photoUrl' in entryVal ||
          'senderId' in entryVal ||
          'sender' in entryVal ||
          'from' in entryVal ||
          'callType' in entryVal ||
          'type' in entryVal ||
          'messageType' in entryVal;

        if (!looksLikeMessage) continue;

        const msg = normalizeMessageRecord(chatId, entryKey, entryVal, `${basePath}/${entryKey}`);
        messages.push(msg);
        if (msg.senderId) participantSet.add(msg.senderId);
        if (msg.receiverId) participantSet.add(msg.receiverId);
      }

      messages.sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0));
      const latest = messages[messages.length - 1];
      const fallbackLastMsg = readString(chatVal, ['lastMessage', 'recentMessage']);
      const fallbackLastTime =
        parseTimestamp(chatVal.lastMessageTime) ??
        parseTimestamp(chatVal.updatedAt) ??
        parseTimestamp(chatVal.timestamp);

      threadMap.set(chatId, {
        chatId,
        participants: Array.from(participantSet),
        lastMessage: latest
          ? latest.text || (latest.imageUrl ? 'Photo attachment' : 'Message')
          : fallbackLastMsg,
        lastMessageTime: latest?.timestamp ?? fallbackLastTime,
        messageCount: messages.length,
        messages,
        source: 'chats',
        rawPath: `chats/${chatId}`,
        raw: chatVal,
      });
    }
  }

  if (isRecord(rawUserChats)) {
    for (const [ownerUid, userEntry] of Object.entries(rawUserChats)) {
      if (!isRecord(userEntry)) continue;
      for (const [peerOrChatId, metaVal] of Object.entries(userEntry)) {
        if (!isRecord(metaVal)) continue;
        const explicitChatId = readString(metaVal, ['chatId', 'roomId', 'threadId']);
        const sortedPairId = [ownerUid, peerOrChatId].sort().join('_');
        const resolvedId =
          explicitChatId ||
          (threadMap.has(peerOrChatId)
            ? peerOrChatId
            : threadMap.has(sortedPairId)
              ? sortedPairId
              : `${ownerUid}_${peerOrChatId}`);

        const existing = threadMap.get(resolvedId);
        const lastMessage = readString(metaVal, ['lastMessage', 'message', 'text']);
        const lastMessageTime =
          parseTimestamp(metaVal.timestamp) ??
          parseTimestamp(metaVal.lastMessageTime) ??
          parseTimestamp(metaVal.updatedAt);

        const peerUid = readString(metaVal, ['otherUserId', 'peerId', 'uid', 'userId'], peerOrChatId);

        if (existing) {
          const pSet = new Set(existing.participants);
          pSet.add(ownerUid);
          if (peerUid && peerUid !== resolvedId) pSet.add(peerUid);
          existing.participants = Array.from(pSet);
          existing.source = 'both';
          if (!existing.lastMessage && lastMessage) existing.lastMessage = lastMessage;
          if (!existing.lastMessageTime && lastMessageTime) {
            existing.lastMessageTime = lastMessageTime;
          }
        } else {
          const participants = Array.from(
            new Set([ownerUid, ...(peerUid && peerUid !== resolvedId ? [peerUid] : [])])
          );
          threadMap.set(resolvedId, {
            chatId: resolvedId,
            participants,
            lastMessage: lastMessage || 'Conversation summary',
            lastMessageTime,
            messageCount: 0,
            messages: [],
            source: 'userChats',
            rawPath: `userChats/${ownerUid}/${peerOrChatId}`,
            raw: metaVal,
          });
        }
      }
    }
  }

  return Array.from(threadMap.values()).sort(
    (a, b) => (b.lastMessageTime ?? 0) - (a.lastMessageTime ?? 0)
  );
}

export function normalizeLikes(rawLikes: unknown): NormalizedLike[] {
  if (!isRecord(rawLikes)) return [];
  const entries: Omit<NormalizedLike, 'isMutual'>[] = [];

  for (const [key, val] of Object.entries(rawLikes)) {
    if (!isRecord(val)) continue;

    const directFrom = readString(val, [
      'fromUid',
      'fromUserId',
      'from',
      'senderId',
      'likerId',
      'userId',
    ]);
    const directTo = readString(val, [
      'toUid',
      'toUserId',
      'to',
      'receiverId',
      'likedUserId',
      'targetUid',
    ]);

    if (directFrom && directTo) {
      entries.push({
        id: key,
        fromUid: directFrom,
        toUid: directTo,
        timestamp:
          parseTimestamp(val.timestamp) ??
          parseTimestamp(val.createdAt) ??
          parseTimestamp(val.likedAt),
        rawPath: `likes/${key}`,
        raw: val,
      });
      continue;
    }

    for (const [targetUid, targetVal] of Object.entries(val)) {
      if (targetVal === false || targetVal === null || targetVal === undefined) continue;
      const objVal = isRecord(targetVal) ? targetVal : { value: targetVal };
      const ts = isRecord(targetVal)
        ? parseTimestamp(targetVal.timestamp) ??
          parseTimestamp(targetVal.createdAt) ??
          parseTimestamp(targetVal.likedAt)
        : parseTimestamp(targetVal);

      entries.push({
        id: `${key}__${targetUid}`,
        fromUid: key,
        toUid: targetUid,
        timestamp: ts,
        rawPath: `likes/${key}/${targetUid}`,
        raw: objVal,
      });
    }
  }

  const pairLookup = new Set(entries.map((e) => `${e.fromUid}::${e.toUid}`));
  return entries
    .map((entry) => ({
      ...entry,
      isMutual: pairLookup.has(`${entry.toUid}::${entry.fromUid}`),
    }))
    .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
}

function classifyTransaction(
  rawType: string,
  reason: string,
  amount: number
): { category: TransactionCategory; ledgerType: LedgerTxType; isDebit: boolean } {
  const rt = rawType.toLowerCase();
  const combined = `${rawType} ${reason}`.toLowerCase();

  let ledgerType: LedgerTxType = 'other';
  if (
    rt === 'recharge' ||
    combined.includes('recharge') ||
    combined.includes('pack') ||
    combined.includes('purchase_coins')
  ) {
    ledgerType = 'recharge';
  } else if (
    rt === 'ai_avatar_earning' ||
    combined.includes('ai_avatar') ||
    combined.includes('ai avatar') ||
    combined.includes('offline host')
  ) {
    ledgerType = 'ai_avatar_earning';
  } else if (
    rt === 'host_earning' ||
    combined.includes('host_earning') ||
    combined.includes('host earning')
  ) {
    ledgerType = 'host_earning';
  } else if (
    rt === 'referral_commission' ||
    combined.includes('referral_commission') ||
    combined.includes('level commission') ||
    combined.includes('team commission')
  ) {
    ledgerType = 'referral_commission';
  } else if (
    rt === 'referral_bonus' ||
    rt === 'host_referral_bonus' ||
    combined.includes('referral') ||
    combined.includes('invite')
  ) {
    ledgerType = 'referral_bonus';
  } else if (rt === 'gift' || combined.includes('gift')) {
    ledgerType = 'gift';
  } else if (
    rt === 'voice_call' ||
    rt === 'video_call' ||
    combined.includes('call')
  ) {
    ledgerType = 'voice_call';
  } else if (
    rt === 'store_purchase' ||
    combined.includes('store') ||
    combined.includes('frame') ||
    combined.includes('boost') ||
    combined.includes('green_tick')
  ) {
    ledgerType = 'store_purchase';
  } else if (rt === 'withdrawal' || combined.includes('withdrawal') || combined.includes('payout')) {
    ledgerType = 'withdrawal';
  } else if (
    rt === 'chat_spend' ||
    combined.includes('chat') ||
    combined.includes('message')
  ) {
    ledgerType = 'chat_spend';
  } else if (combined.includes('admin')) {
    ledgerType = 'admin';
  }

  if (combined.includes('admin')) {
    const isDebit =
      amount < 0 ||
      combined.includes('debit') ||
      combined.includes('deduct') ||
      combined.includes('remove');
    return { category: 'admin', ledgerType, isDebit };
  }
  if (
    ledgerType === 'referral_bonus' ||
    ledgerType === 'referral_commission' ||
    combined.includes('referral') ||
    combined.includes('invite')
  ) {
    return { category: 'referral', ledgerType, isDebit: amount < 0 };
  }
  if (combined.includes('bonus') || combined.includes('welcome') || combined.includes('reward')) {
    return { category: 'bonus', ledgerType, isDebit: amount < 0 };
  }
  if (
    amount < 0 ||
    ledgerType === 'chat_spend' ||
    ledgerType === 'gift' ||
    ledgerType === 'voice_call' ||
    ledgerType === 'store_purchase' ||
    ledgerType === 'withdrawal' ||
    combined.includes('debit') ||
    combined.includes('spend') ||
    combined.includes('deduct') ||
    combined.includes('call') ||
    combined.includes('gift')
  ) {
    return { category: 'debit', ledgerType, isDebit: true };
  }
  return { category: 'credit', ledgerType, isDebit: false };
}

function parseSingleTransaction(
  id: string,
  val: Record<string, unknown>,
  rawPath: string,
  fallbackUid = ''
): NormalizedTransaction {
  const uid = readString(val, ['uid', 'userId', 'userUid', 'ownerUid'], fallbackUid);
  const rawAmount = readNumber(val, ['amount', 'coins', 'delta', 'value', 'amountInr']) ?? 0;
  const amountInr = readNumber(val, ['amountInr', 'inr', 'inrAmount']);
  const rawType = readString(val, ['type', 'txType', 'transactionType', 'kind'], 'credit');
  const reason = readString(val, ['reason', 'description', 'title', 'note', 'message'], rawType);
  const { category, ledgerType, isDebit } = classifyTransaction(rawType, reason, rawAmount);
  const timestamp =
    parseTimestamp(val.timestamp) ??
    parseTimestamp(val.createdAt) ??
    parseTimestamp(val.updatedAt) ??
    parseTimestamp(val.date);
  const balanceAfter = readNumber(val, ['balanceAfter', 'newBalance', 'afterBalance']);

  return {
    id,
    uid,
    amount: Math.abs(rawAmount),
    amountInr,
    isDebit,
    category,
    ledgerType,
    rawType,
    reason,
    timestamp,
    balanceAfter,
    rawPath,
    raw: val,
  };
}

export function normalizeTransactions(rawTx: unknown): NormalizedTransaction[] {
  if (!isRecord(rawTx)) return [];
  const results: NormalizedTransaction[] = [];

  for (const [key, val] of Object.entries(rawTx)) {
    if (!isRecord(val)) continue;
    const looksDirect =
      'amount' in val ||
      'coins' in val ||
      'amountInr' in val ||
      'type' in val ||
      'reason' in val ||
      'description' in val ||
      'timestamp' in val;

    if (looksDirect) {
      results.push(parseSingleTransaction(key, val, `transactions/${key}`));
    } else {
      for (const [subId, subVal] of Object.entries(val)) {
        if (!isRecord(subVal)) continue;
        results.push(parseSingleTransaction(subId, subVal, `transactions/${key}/${subId}`, key));
      }
    }
  }

  return results.sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
}

function parseCallNode(
  rawNode: unknown,
  source: Exclude<CallSource, 'chats'>,
  isLive: boolean
): NormalizedCall[] {
  if (!isRecord(rawNode)) return [];
  const results: NormalizedCall[] = [];

  for (const [id, val] of Object.entries(rawNode)) {
    if (!isRecord(val)) continue;
    const looksDirect =
      'callerId' in val ||
      'callerUid' in val ||
      'receiverId' in val ||
      'receiverUid' in val ||
      'from' in val ||
      'to' in val ||
      'callType' in val ||
      'status' in val ||
      'channelName' in val;

    if (looksDirect) {
      const rawType = readString(val, ['callType', 'type', 'mode'], 'voice').toLowerCase();
      const callType: 'voice' | 'video' = rawType.includes('video') ? 'video' : 'voice';

      results.push({
        id,
        callerId: readString(val, ['callerId', 'callerUid', 'from', 'fromUid', 'initiatorId']),
        receiverId: readString(val, ['receiverId', 'receiverUid', 'to', 'toUid', 'calleeId']),
        callType,
        status: readString(val, ['status', 'state', 'callStatus', 'text'], isLive ? 'active' : 'completed'),
        duration: formatDuration(val.duration ?? val.callDuration ?? val.durationSeconds),
        channelName: readString(val, ['channelName', 'channel', 'roomId', 'agoraChannel'], id),
        startedAt:
          parseTimestamp(val.startedAt) ??
          parseTimestamp(val.timestamp) ??
          parseTimestamp(val.createdAt) ??
          parseTimestamp(val.updatedAt),
        source,
        isLive,
        rawPath: `${source}/${id}`,
        raw: val,
      });
    } else {
      for (const [subId, subVal] of Object.entries(val)) {
        if (!isRecord(subVal)) continue;
        const rawType = readString(subVal, ['callType', 'type', 'mode'], 'voice').toLowerCase();
        const callType: 'voice' | 'video' = rawType.includes('video') ? 'video' : 'voice';
        results.push({
          id: subId,
          callerId: readString(
            subVal,
            ['callerId', 'callerUid', 'from', 'fromUid', 'initiatorId'],
            id
          ),
          receiverId: readString(subVal, ['receiverId', 'receiverUid', 'to', 'toUid', 'calleeId']),
          callType,
          status: readString(subVal, ['status', 'state', 'callStatus', 'text'], 'completed'),
          duration: formatDuration(subVal.duration ?? subVal.callDuration ?? subVal.durationSeconds),
          channelName: readString(subVal, ['channelName', 'channel', 'roomId'], subId),
          startedAt:
            parseTimestamp(subVal.startedAt) ??
            parseTimestamp(subVal.timestamp) ??
            parseTimestamp(subVal.createdAt) ??
            parseTimestamp(subVal.updatedAt),
          source,
          isLive,
          rawPath: `${source}/${id}/${subId}`,
          raw: subVal,
        });
      }
    }
  }

  return results;
}

function isCallMessage(msg: NormalizedMessage): boolean {
  const lowerType = msg.type.toLowerCase();
  if (
    lowerType.includes('call') ||
    lowerType.includes('voice') ||
    lowerType.includes('video')
  ) {
    return true;
  }
  if (msg.callType) return true;
  const text = msg.text;
  if (!text) return false;
  const lowerText = text.toLowerCase();
  return (
    lowerText.includes('voice call') ||
    lowerText.includes('video call') ||
    lowerText.includes('missed call') ||
    lowerText.includes('incoming call') ||
    lowerText.includes('outgoing call') ||
    text.includes('📞') ||
    text.includes('📹')
  );
}

function extractDurationFromText(text: string): string {
  const mmss = text.match(/\b(\d{1,2}:\d{2}(?::\d{2})?)\b/);
  if (mmss) return mmss[1];
  const minSec = text.match(/\b(\d+\s*(?:min|m)(?:\s*\d+\s*(?:sec|s))?|\d+\s*(?:sec|s))\b/i);
  if (minSec) return minSec[1];
  return '';
}

export function extractCallLogsFromChats(chats: NormalizedChatThread[]): NormalizedCall[] {
  const extracted: NormalizedCall[] = [];

  for (const thread of chats) {
    for (const msg of thread.messages) {
      if (!isCallMessage(msg)) continue;
      const combined = `${msg.callType} ${msg.type} ${msg.text}`.toLowerCase();
      const callType: 'voice' | 'video' =
        combined.includes('video') || msg.text.includes('📹') ? 'video' : 'voice';

      const callerId = msg.senderId || thread.participants[0] || '';
      const receiverId =
        msg.receiverId ||
        thread.participants.find((p) => p !== callerId) ||
        thread.participants[1] ||
        '';

      const duration = msg.duration || extractDurationFromText(msg.text);
      const statusText =
        msg.text ||
        readString(msg.raw, ['status', 'callStatus'], callType === 'video' ? 'Video Call' : 'Voice Call');

      extracted.push({
        id: `chatcall_${thread.chatId}_${msg.id}`,
        callerId,
        receiverId,
        callType,
        status: statusText,
        duration,
        channelName: thread.chatId,
        startedAt: msg.timestamp,
        source: 'chats',
        isLive: false,
        rawPath: msg.rawPath,
        raw: msg.raw,
      });
    }
  }

  return extracted;
}

export function normalizeAllCalls(params: {
  rawCalls: unknown;
  rawCallLogs: unknown;
  rawCallHistory: unknown;
  chats: NormalizedChatThread[];
}): NormalizedCall[] {
  const combined = [
    ...parseCallNode(params.rawCalls, 'calls', true),
    ...parseCallNode(params.rawCallLogs, 'callLogs', false),
    ...parseCallNode(params.rawCallHistory, 'callHistory', false),
    ...extractCallLogsFromChats(params.chats),
  ];

  return combined.sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0));
}

export const DEFAULT_AI_BOT_CONFIG: AiBotConfig = {
  enabled: APP_CONFIG.defaultAiBot.enabled,
  autoGreetOnLogin: APP_CONFIG.defaultAiBot.autoGreetOnLogin,
  apiBaseUrl: APP_CONFIG.defaultAiBot.apiBaseUrl,
  apiKey: '',
  model: APP_CONFIG.defaultAiBot.model,
};

export const DEFAULT_THEME_CONFIG: AppThemeConfig = {
  defaultTheme: 'dark',
  allowUserThemeSwitch: true,
};

export const DEFAULT_CATEGORIES: AppCategory[] = [
  {
    id: 'chill',
    name: 'Chill',
    emoji: '😎',
    subtitle: 'Relaxed everyday conversations & light banter',
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 'personal',
    name: 'Personal',
    emoji: '💭',
    subtitle: 'Heart-to-heart talks and meaningful connections',
    sortOrder: 2,
    isActive: true,
  },
  {
    id: 'friendly',
    name: 'Friendly',
    emoji: '🤝',
    subtitle: 'Meet new friends and fun social vibes',
    sortOrder: 3,
    isActive: true,
  },
  {
    id: 'sexual',
    name: 'Sexual',
    emoji: '🔥',
    subtitle: '18+ bold, flirty & romantic late-night chats',
    sortOrder: 4,
    isActive: true,
  },
];

export const DEFAULT_MONETIZATION_CONFIG: MonetizationConfig = {
  coinsPerInr: 10,
  perMessageCoinCharge: 2,
  humanHostReplyCoins: 2,
  aiAvatarReplyCoins: 0.5,
  followRewardCoins: 25,
  agencyWhatsappNumber: '919999999999',
  agencyWhatsappTemplate:
    'Hi HoneyBee Agency! I want to recharge {coins} Coins (₹{price}) for my account ({userName} / ID: {uid}).',
  voiceCallCoinsPerMin: 20,
  videoCallCoinsPerMin: 50,
  hostPayoutPercent: 36,
  aiAvatarHostSharePercent: 50,
  directHostReferralBonusInr: 100,
  referralLevelPercents: [20, 10, 5, 3, 2, 1, 0.5],
  minWithdrawalInr: 200,
  minWithdrawalCoins: 6000,
  inrPer1000Coins: 36,
  attendanceRewardCoinsPerMin: 1,
  activityRewardsEnabled: false,
  paidLiveChatCoins: 5,
  paidVoiceMicQuestionCoins: 10,
  hostFundedAttendanceOnly: true,
  chatRetentionLimit: 10,
};

export const DEFAULT_STARTER_COIN_PACKS: CoinPack[] = [
  {
    id: 'pack_100',
    title: 'Starter Hive Pack',
    inrPrice: 10,
    coins: 100,
    bonusCoins: 0,
    badge: 'STARTER • ₹10',
    imageUrl: '',
    isComboVip: false,
    offerEndsAt: null,
    isActive: true,
  },
  {
    id: 'pack_1000',
    title: 'Mega Honey Pack',
    inrPrice: 99,
    coins: 1000,
    bonusCoins: 0,
    badge: 'POPULAR • BEST VALUE',
    imageUrl: '',
    isComboVip: true,
    offerEndsAt: null,
    isActive: true,
  },
];

export const DEFAULT_STARTER_GIFTS: ChatGift[] = [
  { id: 'rose', name: 'Rose', emoji: '🌹', imageUrl: '', coinPrice: 10, hostSharePercent: 50, isActive: true },
  { id: 'heart', name: 'Heart', emoji: '❤️', imageUrl: '', coinPrice: 25, hostSharePercent: 50, isActive: true },
  { id: 'coffee', name: 'Coffee', emoji: '☕', imageUrl: '', coinPrice: 50, hostSharePercent: 50, isActive: true },
  { id: 'teddy', name: 'Teddy', emoji: '🧸', imageUrl: '', coinPrice: 100, hostSharePercent: 50, isActive: true },
  { id: 'ring', name: 'Ring', emoji: '💍', imageUrl: '', coinPrice: 250, hostSharePercent: 50, isActive: true },
  { id: 'crown', name: 'Crown', emoji: '👑', imageUrl: '', coinPrice: 500, hostSharePercent: 50, isActive: true },
];

export const DEFAULT_HOST_UPGRADE_TIERS: HostUpgradeTier[] = [
  {
    id: 'tier_1',
    name: 'Starter Bee',
    priceInr: 590,
    feeInr: 590,
    unlockedReferralLevels: 1,
    monthlyPayoutCapInr: 15000,
    benefits: ['Verified Green Tick', 'AI Offline Avatar', 'Level 1 Referral Commissions (20%)'],
    isActive: true,
  },
  {
    id: 'tier_2',
    name: 'Pro Bee',
    priceInr: 5000,
    feeInr: 5000,
    unlockedReferralLevels: 3,
    monthlyPayoutCapInr: 50000,
    benefits: ['Unlock Levels 1–3 Hive Commissions', 'Priority Discovery Placement', '₹50,000 Monthly Payout Cap'],
    isActive: true,
  },
  {
    id: 'tier_3',
    name: 'Elite Bee',
    priceInr: 10000,
    feeInr: 10000,
    unlockedReferralLevels: 5,
    monthlyPayoutCapInr: 150000,
    benefits: ['Unlock Levels 1–5 Hive Commissions', 'VIP Crown Frame', '₹1,50,000 Monthly Payout Cap'],
    isActive: true,
  },
  {
    id: 'tier_4',
    name: 'Queen Bee Master',
    priceInr: 50000,
    feeInr: 50000,
    unlockedReferralLevels: 7,
    monthlyPayoutCapInr: 500000,
    benefits: ['Unlock All 7 Levels Hive Commissions', 'Top Swipe Deck Spotlight', '₹5,00,000 Monthly Payout Cap'],
    isActive: true,
  },
];

export const DEFAULT_HOST_SALARY_LEVELS: HostSalaryLevelRule[] = [
  {
    level: 1,
    label: 'Level 1 (Base Entry)',
    dailySalaryInr: 50,
    minAttendancePercent: 70,
    minStarRating: 3.5,
    minViews: 0,
    minFollowers: 0,
  },
  {
    level: 2,
    label: 'Level 2 (Consistent Host)',
    dailySalaryInr: 75,
    minAttendancePercent: 80,
    minStarRating: 3.8,
    minViews: 200,
    minFollowers: 25,
  },
  {
    level: 3,
    label: 'Level 3 (Rising Star)',
    dailySalaryInr: 100,
    minAttendancePercent: 88,
    minStarRating: 4.0,
    minViews: 600,
    minFollowers: 100,
  },
  {
    level: 4,
    label: 'Level 4 (4★+ Pro Host)',
    dailySalaryInr: 150,
    minAttendancePercent: 93,
    minStarRating: 4.3,
    minViews: 1500,
    minFollowers: 300,
  },
  {
    level: 5,
    label: 'Level 5 (Super Hard / Elite)',
    dailySalaryInr: 200,
    minAttendancePercent: 97,
    minStarRating: 4.7,
    minViews: 5000,
    minFollowers: 1000,
  },
];

export const DEFAULT_HOST_DUTY_RULES: HostDutyRulesConfig = {
  dailyActiveDutyTargetMinutes: 330,
  absentPenaltyPercent: 50,
  levels: DEFAULT_HOST_SALARY_LEVELS,
};

export const DEFAULT_HOST_SETTINGS: HostSettingsConfig = {
  registrationFeeBaseInr: 500,
  gstInr: 90,
  totalRegistrationFeeInr: 590,
  upiOrPaymentInstructions: 'Pay via UPI and upload payment screenshot with UTR reference.',
  aiHostEngagementEnabled: true,
  maxEngagementCoinsPerHost: 500,
  upgradeTiers: DEFAULT_HOST_UPGRADE_TIERS,
  dutyRules: DEFAULT_HOST_DUTY_RULES,
};

export const DEFAULT_RECEPTIONIST_CONFIG: ReceptionistConfig = {
  enabled: true,
  geminiApiKey: '',
  voiceName: 'Kore',
  maxSessionSeconds: 180,
  customNotes: '',
};

export const DEFAULT_ANSHIKA_CONFIG: AnshikaVoiceConfig = {
  enabled: true,
  assistantName: 'Anshika',
  voiceName: 'Kore',
  customExtraKnowledge: '',
};

export const DEFAULT_APP_CONFIG: Omit<AppConfig, 'raw'> = {
  maintenanceMode: false,
  maintenanceMessage: 'HoneyBee is undergoing scheduled maintenance. Please check back shortly.',
  welcomeBonusCoins: 150,
  referralRewardCoins: 50,
  voiceCallCoinsPerMin: 20,
  videoCallCoinsPerMin: 50,
  minAppVersion: '1.0.0',
  forceUpdate: false,
  appDownloadUrl: '',
  supportEmail: 'support@honeybee.com',
  supportWhatsapp: '',
  privacyPolicyUrl: '',
  groqApiKey: '',
  banners: [],
  ads: [],
  aiBot: DEFAULT_AI_BOT_CONFIG,
  receptionist: DEFAULT_RECEPTIONIST_CONFIG,
  anshika: DEFAULT_ANSHIKA_CONFIG,
  theme: DEFAULT_THEME_CONFIG,
  categories: [],
  monetization: DEFAULT_MONETIZATION_CONFIG,
  coinPacks: [],
  gifts: [],
  storeItems: [],
  hostSettings: DEFAULT_HOST_SETTINGS,
};

function normalizeCategoriesNode(rawNode: unknown): AppCategory[] {
  if (!isRecord(rawNode)) return [];
  const list: AppCategory[] = [];
  Object.entries(rawNode).forEach(([id, item], idx) => {
    if (!isRecord(item)) return;
    list.push({
      id,
      name: readString(item, ['name', 'title'], id),
      emoji: readString(item, ['emoji', 'icon'], '✨'),
      subtitle: readString(item, ['subtitle', 'description']),
      sortOrder: readNumber(item, ['sortOrder', 'order']) ?? idx + 1,
      isActive: item.isActive !== false && item.active !== false,
    });
  });
  return list.sort((a, b) => a.sortOrder - b.sortOrder);
}

function normalizeMonetizationNode(rawNode: unknown, rootRaw: Record<string, unknown>): MonetizationConfig {
  const raw = isRecord(rawNode) ? rawNode : {};
  const economyRaw = isRecord(rootRaw.economyRates) ? rootRaw.economyRates : {};
  const coinEconomyRaw = isRecord(rootRaw.coinEconomy) ? rootRaw.coinEconomy : {};
  const agencyRaw = isRecord(rootRaw.agency) ? rootRaw.agency : {};
  let levels = DEFAULT_MONETIZATION_CONFIG.referralLevelPercents;
  if (Array.isArray(raw.referralLevelPercents)) {
    const parsed = raw.referralLevelPercents.map((v) => Number(v)).filter((n) => Number.isFinite(n));
    if (parsed.length > 0) levels = parsed;
  } else if (isRecord(raw.referralLevelPercents)) {
    const keys = Object.keys(raw.referralLevelPercents)
      .map((k) => Number(k))
      .filter((n) => Number.isFinite(n))
      .sort((a, b) => a - b);
    const arr = keys
      .map((k) => Number((raw.referralLevelPercents as Record<string, unknown>)[String(k)]))
      .filter((n) => Number.isFinite(n));
    if (arr.length > 0) levels = arr;
  }

  const perMessageCoinCharge =
    readNumber(raw, ['perMessageCoinCharge', 'userChatDeductionRate']) ??
    readNumber(economyRaw, ['perMessageCoinCharge', 'userChatDeductionRate']) ??
    readNumber(rootRaw, ['perMessageCoinCharge']) ??
    DEFAULT_MONETIZATION_CONFIG.perMessageCoinCharge;

  const humanHostReplyCoins =
    readNumber(raw, ['humanHostReplyCoins', 'hostReplyCoins', 'humanReplyEarningCoins']) ??
    readNumber(economyRaw, ['humanHostReplyCoins', 'hostReplyCoins']) ??
    readNumber(rootRaw, ['humanHostReplyCoins']) ??
    DEFAULT_MONETIZATION_CONFIG.humanHostReplyCoins;

  const aiAvatarReplyCoins =
    readNumber(raw, ['aiAvatarReplyCoins', 'offlineAiReplyCoins', 'aiReplyEarningCoins']) ??
    readNumber(economyRaw, ['aiAvatarReplyCoins', 'offlineAiReplyCoins']) ??
    readNumber(rootRaw, ['aiAvatarReplyCoins']) ??
    DEFAULT_MONETIZATION_CONFIG.aiAvatarReplyCoins;

  const followRewardCoins =
    readNumber(raw, ['followRewardCoins', 'favoriteRewardCoins', 'followBonusCoins']) ??
    readNumber(economyRaw, ['followRewardCoins', 'favoriteRewardCoins']) ??
    readNumber(rootRaw, ['followRewardCoins']) ??
    DEFAULT_MONETIZATION_CONFIG.followRewardCoins;

  const agencyWhatsappNumber =
    readString(raw, ['agencyWhatsappNumber', 'whatsappAgencyNumber']) ||
    readString(agencyRaw, ['whatsappNumber', 'agencyWhatsappNumber', 'phone']) ||
    readString(rootRaw, ['agencyWhatsapp', 'agencyWhatsappNumber', 'supportWhatsapp']) ||
    DEFAULT_MONETIZATION_CONFIG.agencyWhatsappNumber;

  const agencyWhatsappTemplate =
    readString(raw, ['agencyWhatsappTemplate', 'whatsappMessageTemplate']) ||
    readString(agencyRaw, ['messageTemplate', 'agencyWhatsappTemplate']) ||
    readString(rootRaw, ['agencyWhatsappTemplate']) ||
    DEFAULT_MONETIZATION_CONFIG.agencyWhatsappTemplate;

  const minWithdrawalCoins =
    readNumber(coinEconomyRaw, ['minWithdrawalCoins', 'min_withdrawal_coins']) ??
    readNumber(raw, ['minWithdrawalCoins', 'min_withdrawal_coins']) ??
    readNumber(rootRaw, ['minWithdrawalCoins', 'min_withdrawal_coins']) ??
    DEFAULT_MONETIZATION_CONFIG.minWithdrawalCoins;

  const minWithdrawalInr =
    readNumber(coinEconomyRaw, ['minWithdrawalInr', 'min_withdrawal_inr']) ??
    readNumber(raw, ['minWithdrawalInr', 'min_withdrawal_inr']) ??
    readNumber(rootRaw, ['minWithdrawalInr', 'min_withdrawal_inr']) ??
    DEFAULT_MONETIZATION_CONFIG.minWithdrawalInr;

  const inrPer1000Coins =
    readNumber(coinEconomyRaw, ['inrPer1000Coins', 'inr_per_1000_coins']) ??
    readNumber(raw, ['inrPer1000Coins', 'inr_per_1000_coins']) ??
    readNumber(rootRaw, ['inrPer1000Coins', 'inr_per_1000_coins']) ??
    DEFAULT_MONETIZATION_CONFIG.inrPer1000Coins;

  const attendanceRewardCoinsPerMin =
    readNumber(coinEconomyRaw, ['attendanceRewardCoinsPerMin', 'attendance_reward_coins_per_min']) ??
    readNumber(raw, ['attendanceRewardCoinsPerMin', 'attendance_reward_coins_per_min']) ??
    readNumber(rootRaw, ['attendanceRewardCoinsPerMin']) ??
    DEFAULT_MONETIZATION_CONFIG.attendanceRewardCoinsPerMin;

  const activityRewardsEnabled = Boolean(
    coinEconomyRaw.activity_rewards_enabled ??
      coinEconomyRaw.activityRewardsEnabled ??
      raw.activity_rewards_enabled ??
      raw.activityRewardsEnabled ??
      rootRaw.activity_rewards_enabled ??
      rootRaw.activityRewardsEnabled ??
      false
  );

  const paidLiveChatCoins =
    readNumber(coinEconomyRaw, ['paidLiveChatCoins', 'paid_live_chat_coins']) ??
    readNumber(raw, ['paidLiveChatCoins', 'paid_live_chat_coins']) ??
    readNumber(rootRaw, ['paidLiveChatCoins']) ??
    DEFAULT_MONETIZATION_CONFIG.paidLiveChatCoins;

  const paidVoiceMicQuestionCoins =
    readNumber(coinEconomyRaw, ['paidVoiceMicQuestionCoins', 'paid_voice_mic_question_coins']) ??
    readNumber(raw, ['paidVoiceMicQuestionCoins', 'paid_voice_mic_question_coins']) ??
    readNumber(rootRaw, ['paidVoiceMicQuestionCoins']) ??
    DEFAULT_MONETIZATION_CONFIG.paidVoiceMicQuestionCoins;

  return {
    coinsPerInr: readNumber(raw, ['coinsPerInr']) ?? DEFAULT_MONETIZATION_CONFIG.coinsPerInr,
    perMessageCoinCharge,
    humanHostReplyCoins,
    aiAvatarReplyCoins,
    followRewardCoins,
    agencyWhatsappNumber,
    agencyWhatsappTemplate,
    voiceCallCoinsPerMin:
      readNumber(raw, ['voiceCallCoinsPerMin']) ??
      readNumber(rootRaw, ['voiceCallCoinsPerMin']) ??
      DEFAULT_MONETIZATION_CONFIG.voiceCallCoinsPerMin,
    videoCallCoinsPerMin:
      readNumber(raw, ['videoCallCoinsPerMin']) ??
      readNumber(rootRaw, ['videoCallCoinsPerMin']) ??
      DEFAULT_MONETIZATION_CONFIG.videoCallCoinsPerMin,
    hostPayoutPercent:
      readNumber(raw, ['hostPayoutPercent']) ?? DEFAULT_MONETIZATION_CONFIG.hostPayoutPercent,
    aiAvatarHostSharePercent:
      readNumber(raw, ['aiAvatarHostSharePercent']) ??
      DEFAULT_MONETIZATION_CONFIG.aiAvatarHostSharePercent,
    directHostReferralBonusInr:
      readNumber(raw, ['directHostReferralBonusInr']) ??
      DEFAULT_MONETIZATION_CONFIG.directHostReferralBonusInr,
    referralLevelPercents: levels,
    minWithdrawalInr,
    minWithdrawalCoins,
    inrPer1000Coins,
    attendanceRewardCoinsPerMin,
    activityRewardsEnabled,
    paidLiveChatCoins,
    paidVoiceMicQuestionCoins,
    hostFundedAttendanceOnly: true,
    chatRetentionLimit:
      readNumber(raw, ['chatRetentionLimit']) ?? DEFAULT_MONETIZATION_CONFIG.chatRetentionLimit,
  };
}

function normalizeCoinPacksNode(rawNode: unknown): CoinPack[] {
  if (!isRecord(rawNode)) return [];
  const list: CoinPack[] = [];
  Object.entries(rawNode).forEach(([id, item]) => {
    if (!isRecord(item)) return;
    const inrPrice = readNumber(item, ['inrPrice', 'priceInr', 'price']) ?? 0;
    const coins = readNumber(item, ['coins', 'baseCoins']) ?? 0;
    const rawImg = readString(item, ['imageUrl', 'iconUrl', 'image', 'offerImage']);
    const badge = readString(item, ['badge', 'tag']);
    const title = readString(
      item,
      ['title', 'name', 'packTitle'],
      badge || `${coins} Coins Pack`
    );
    list.push({
      id,
      title,
      inrPrice,
      coins,
      bonusCoins: readNumber(item, ['bonusCoins', 'bonus']) ?? 0,
      badge,
      imageUrl: isSafeHttpUrl(rawImg) ? rawImg : '',
      isComboVip: Boolean(item.isComboVip ?? false),
      offerEndsAt: parseTimestamp(item.offerEndsAt),
      isActive: item.isActive !== false && item.active !== false,
    });
  });
  return list.sort((a, b) => a.inrPrice - b.inrPrice);
}

function normalizeGiftsNode(rawNode: unknown): ChatGift[] {
  if (!isRecord(rawNode)) return [];
  const list: ChatGift[] = [];
  Object.entries(rawNode).forEach(([id, item]) => {
    if (!isRecord(item)) return;
    const rawImg = readString(item, ['imageUrl', 'image', 'iconUrl']);
    list.push({
      id,
      name: readString(item, ['name', 'title'], id),
      emoji: readString(item, ['emoji'], '🎁'),
      imageUrl: isSafeHttpUrl(rawImg) ? rawImg : '',
      coinPrice: readNumber(item, ['coinPrice', 'coins', 'price']) ?? 10,
      hostSharePercent: Math.min(
        100,
        Math.max(0, readNumber(item, ['hostSharePercent', 'hostShare', 'sharePercent']) ?? 50)
      ),
      isActive: item.isActive !== false && item.active !== false,
    });
  });
  return list.sort((a, b) => a.coinPrice - b.coinPrice);
}

function normalizeStoreItemsNode(rawNode: unknown): StoreItem[] {
  if (!isRecord(rawNode)) return [];
  const validTypes: StoreItemType[] = ['frame', 'ride', 'bubble', 'green_tick', 'boost'];
  const validRoles: StoreItemRole[] = ['user', 'host', 'both'];
  const list: StoreItem[] = [];
  Object.entries(rawNode).forEach(([id, item]) => {
    if (!isRecord(item)) return;
    const rawType = readString(item, ['type'], 'frame') as StoreItemType;
    const rawRole = readString(item, ['forRole'], 'both') as StoreItemRole;
    const rawImg = readString(item, ['imageUrl', 'image', 'assetUrl']);
    list.push({
      id,
      name: readString(item, ['name', 'title'], id),
      type: validTypes.includes(rawType) ? rawType : 'frame',
      coinPrice: readNumber(item, ['coinPrice', 'coins', 'price']) ?? 100,
      durationDays: readNumber(item, ['durationDays', 'days']) ?? 7,
      imageUrl: isSafeHttpUrl(rawImg) ? rawImg : '',
      forRole: validRoles.includes(rawRole) ? rawRole : 'both',
      isActive: item.isActive !== false && item.active !== false,
    });
  });
  return list.sort((a, b) => a.coinPrice - b.coinPrice);
}

function parseSingleUpgradeTier(id: string, rec: Record<string, unknown>, idx: number): HostUpgradeTier {
  const price = readNumber(rec, ['priceInr', 'feeInr', 'fee', 'price']) ?? 590;
  return {
    id: readString(rec, ['id'], id || `tier_${idx + 1}`),
    name: readString(rec, ['name', 'title'], `Tier ${idx + 1}`),
    priceInr: price,
    feeInr: price,
    unlockedReferralLevels:
      readNumber(rec, ['unlockedReferralLevels', 'referralLevels', 'levels']) ??
      Math.min(7, idx * 2 + 1),
    monthlyPayoutCapInr:
      readNumber(rec, ['monthlyPayoutCapInr', 'payoutCapInr', 'monthlyCapInr']) ?? 50000,
    benefits: readStringArray(rec.benefits),
    isActive: rec.isActive !== false,
  };
}

function normalizeHostDutyRulesNode(rawDutyNode: unknown): HostDutyRulesConfig {
  const raw = isRecord(rawDutyNode) ? rawDutyNode : {};
  const dailyActiveDutyTargetMinutes =
    readNumber(raw, ['dailyActiveDutyTargetMinutes', 'targetMinutes', 'dutyTargetMinutes']) ??
    DEFAULT_HOST_DUTY_RULES.dailyActiveDutyTargetMinutes;
  const absentPenaltyPercent =
    readNumber(raw, ['absentPenaltyPercent', 'penaltyPercent', 'incompleteDutyPenaltyPercent']) ??
    DEFAULT_HOST_DUTY_RULES.absentPenaltyPercent;

  const rawLevels = raw.levels ?? raw.salaryLevels;
  const parsedLevels: HostSalaryLevelRule[] = [];

  if (Array.isArray(rawLevels)) {
    rawLevels.forEach((item, idx) => {
      if (!isRecord(item)) return;
      const fallback = DEFAULT_HOST_SALARY_LEVELS[idx] ?? DEFAULT_HOST_SALARY_LEVELS[0];
      parsedLevels.push({
        level: readNumber(item, ['level']) ?? idx + 1,
        label: readString(item, ['label', 'name', 'title'], fallback.label),
        dailySalaryInr: readNumber(item, ['dailySalaryInr', 'salaryInr', 'dailyInr']) ?? fallback.dailySalaryInr,
        minAttendancePercent:
          readNumber(item, ['minAttendancePercent', 'attendancePercent']) ?? fallback.minAttendancePercent,
        minStarRating: readNumber(item, ['minStarRating', 'starRating']) ?? fallback.minStarRating,
        minViews: readNumber(item, ['minViews', 'views']) ?? fallback.minViews,
        minFollowers: readNumber(item, ['minFollowers', 'followers']) ?? fallback.minFollowers,
      });
    });
  } else if (isRecord(rawLevels)) {
    Object.entries(rawLevels).forEach(([key, item], idx) => {
      if (!isRecord(item)) return;
      const lvlNum = readNumber(item, ['level']) ?? (Number(key.replace(/\D/g, '')) || idx + 1);
      const fallback =
        DEFAULT_HOST_SALARY_LEVELS.find((l) => l.level === lvlNum) ??
        DEFAULT_HOST_SALARY_LEVELS[idx] ??
        DEFAULT_HOST_SALARY_LEVELS[0];
      parsedLevels.push({
        level: lvlNum,
        label: readString(item, ['label', 'name', 'title'], fallback.label),
        dailySalaryInr: readNumber(item, ['dailySalaryInr', 'salaryInr', 'dailyInr']) ?? fallback.dailySalaryInr,
        minAttendancePercent:
          readNumber(item, ['minAttendancePercent', 'attendancePercent']) ?? fallback.minAttendancePercent,
        minStarRating: readNumber(item, ['minStarRating', 'starRating']) ?? fallback.minStarRating,
        minViews: readNumber(item, ['minViews', 'views']) ?? fallback.minViews,
        minFollowers: readNumber(item, ['minFollowers', 'followers']) ?? fallback.minFollowers,
      });
    });
  }

  const finalLevels =
    parsedLevels.length > 0
      ? parsedLevels.sort((a, b) => a.level - b.level)
      : DEFAULT_HOST_SALARY_LEVELS;

  return {
    dailyActiveDutyTargetMinutes,
    absentPenaltyPercent,
    levels: finalLevels,
  };
}

function normalizeHostSettingsNode(rawNode: unknown, rootRaw?: Record<string, unknown>): HostSettingsConfig {
  const raw = isRecord(rawNode) ? rawNode : {};
  let upgradeTiers: HostUpgradeTier[] = DEFAULT_HOST_UPGRADE_TIERS;
  const rawTiersSource = raw.tiers ?? raw.upgradeTiers;

  if (Array.isArray(rawTiersSource)) {
    const parsed = rawTiersSource
      .filter((t): t is Record<string, unknown> => isRecord(t))
      .map((t, idx) => parseSingleUpgradeTier(readString(t, ['id'], `tier_${idx + 1}`), t, idx));
    if (parsed.length > 0) upgradeTiers = parsed;
  } else if (isRecord(rawTiersSource)) {
    const parsed = Object.entries(rawTiersSource)
      .filter(([, t]) => isRecord(t))
      .map(([id, t], idx) => parseSingleUpgradeTier(id, t as Record<string, unknown>, idx))
      .sort((a, b) => a.priceInr - b.priceInr);
    if (parsed.length > 0) upgradeTiers = parsed;
  }

  const base =
    readNumber(raw, ['registrationFeeBaseInr']) ?? DEFAULT_HOST_SETTINGS.registrationFeeBaseInr;
  const gst = readNumber(raw, ['gstInr']) ?? DEFAULT_HOST_SETTINGS.gstInr;
  const total =
    readNumber(raw, ['totalRegistrationFeeInr']) ?? base + gst;

  const dutySource = raw.dutyRules ?? (isRecord(rootRaw) ? rootRaw.hostDutyRules : undefined);

  return {
    registrationFeeBaseInr: base,
    gstInr: gst,
    totalRegistrationFeeInr: total,
    upiOrPaymentInstructions: readString(
      raw,
      ['upiOrPaymentInstructions', 'paymentInstructions'],
      DEFAULT_HOST_SETTINGS.upiOrPaymentInstructions
    ),
    aiHostEngagementEnabled: raw.aiHostEngagementEnabled !== false,
    maxEngagementCoinsPerHost:
      readNumber(raw, ['maxEngagementCoinsPerHost', 'maxEngagementCoins']) ??
      DEFAULT_HOST_SETTINGS.maxEngagementCoinsPerHost,
    upgradeTiers,
    dutyRules: normalizeHostDutyRulesNode(dutySource),
  };
}

export function normalizePersonaGalleries(rawNode: unknown): Record<string, PersonaPhoto[]> {
  if (!isRecord(rawNode)) return {};
  const map: Record<string, PersonaPhoto[]> = {};
  for (const [botId, botVal] of Object.entries(rawNode)) {
    if (!isRecord(botVal)) continue;
    const galleryContainer = isRecord(botVal.gallery) ? botVal.gallery : {};
    const photos: PersonaPhoto[] = [];
    for (const [photoId, entry] of Object.entries(galleryContainer)) {
      if (typeof entry === 'string' && isSafeHttpUrl(entry)) {
        photos.push({ id: photoId, url: entry, caption: '', createdAt: 0 });
      } else if (isRecord(entry)) {
        const url = readString(entry, ['url', 'imageUrl', 'secureUrl']);
        if (!isSafeHttpUrl(url)) continue;
        photos.push({
          id: photoId,
          url,
          caption: readString(entry, ['caption', 'label', 'note']),
          createdAt: parseTimestamp(entry.createdAt) ?? parseTimestamp(entry.timestamp) ?? 0,
        });
      }
    }
    photos.sort((a, b) => b.createdAt - a.createdAt);
    map[botId] = photos;
  }
  return map;
}

export function normalizeAiPersonas(rawAiPersonas: unknown, rawUsers: unknown): AiPersona[] {
  const galleries = normalizePersonaGalleries(rawAiPersonas);
  const userObj = isRecord(rawUsers) ? rawUsers : {};
  const personaObj = isRecord(rawAiPersonas) ? rawAiPersonas : {};
  const validVoices: ReceptionistVoiceName[] = ['Kore', 'Aoede', 'Puck', 'Charon', 'Fenrir'];

  const botIds = new Set<string>(Object.keys(personaObj));
  for (const [uid, uVal] of Object.entries(userObj)) {
    if (isRecord(uVal) && (uVal.isAiBot === true || uVal.role === 'ai_bot')) {
      botIds.add(uid);
    }
  }

  const list: AiPersona[] = [];
  for (const botId of botIds) {
    const pRaw = isRecord(personaObj[botId]) ? (personaObj[botId] as Record<string, unknown>) : {};
    const uRaw = isRecord(userObj[botId]) ? (userObj[botId] as Record<string, unknown>) : {};
    const merged: Record<string, unknown> = { ...uRaw, ...pRaw };

    const rawPhoto = readString(merged, [
      'photoUrl',
      'photoURL',
      'avatar',
      'profilePhoto',
      'imageUrl',
    ]);
    const rawVoice = readString(merged, ['voiceName', 'voice'], 'Kore') as ReceptionistVoiceName;

    const isFreeAI = Boolean(
      merged.isFreeAI ??
        merged.freeAi ??
        merged.isFreeChat ??
        merged.freeChat ??
        readNumber(merged, ['chatCoinCost', 'perMessageCoinCharge']) === 0
    );

    list.push({
      id: botId,
      name: readString(merged, ['name', 'displayName', 'fullName'], `AI Companion ${botId.slice(0, 6)}`),
      age: readNumber(merged, ['age']) ?? 22,
      gender: readString(merged, ['gender'], 'Female'),
      bio: readString(merged, ['bio', 'about', 'subtitle']),
      personaPrompt: readString(
        merged,
        ['personaPrompt', 'systemPrompt', 'prompt', 'personality'],
        'Warm, playful, engaging Hinglish companion.'
      ),
      tags: readStringArray(merged.tags ?? merged.categories),
      voiceName: validVoices.includes(rawVoice) ? rawVoice : 'Kore',
      photoUrl: isSafeHttpUrl(rawPhoto) ? rawPhoto : '',
      isOnline: merged.isOnline !== false,
      isActive: merged.isActive !== false && merged.enabled !== false,
      isFreeAI,
      sortOrder: readNumber(merged, ['sortOrder', 'order', 'displayOrder', 'priority']) ?? 999,
      showInLiveTab: merged.showInLiveTab !== false && merged.liveTabVisible !== false,
      gallery: galleries[botId] ?? [],
      createdAt: parseTimestamp(merged.createdAt) ?? parseTimestamp(merged.updatedAt),
      raw: merged,
    });
  }

  return list.sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.name.localeCompare(b.name);
  });
}

export function normalizeRechargeRequests(rawNode: unknown): RechargeRequest[] {
  if (!isRecord(rawNode)) return [];
  const list: RechargeRequest[] = [];

  const pushRequest = (id: string, val: Record<string, unknown>, fallbackUid = '') => {
    const rawStatus = readString(val, ['status'], 'pending').toLowerCase();
    const status: RechargeRequest['status'] =
      rawStatus === 'approved' || rawStatus === 'completed' || rawStatus === 'paid'
        ? 'approved'
        : rawStatus === 'rejected' || rawStatus === 'declined'
          ? 'rejected'
          : 'pending';
    const coins = readNumber(val, ['coins', 'baseCoins', 'coinAmount']) ?? 0;
    const bonusCoins = readNumber(val, ['bonusCoins', 'bonus']) ?? 0;
    const amountInr = readNumber(val, ['amountInr', 'priceInr', 'inrPrice', 'amount', 'price']) ?? 0;
    list.push({
      id,
      uid: readString(val, ['uid', 'userId', 'requesterUid'], fallbackUid),
      userName: readString(val, ['userName', 'name', 'displayName'], 'User'),
      userPhone: readString(val, ['userPhone', 'phone', 'mobile']),
      packId: readString(val, ['packId', 'offerId'], `pack_${coins}`),
      packTitle: readString(val, ['packTitle', 'title', 'packName', 'badge'], `${coins} Coins Pack`),
      coins,
      bonusCoins,
      amountInr,
      utrOrNote: readString(val, ['utrOrNote', 'utr', 'paymentRef', 'transactionId', 'note']),
      status,
      adminNote: readString(val, ['adminNote', 'rejectionReason', 'reason']),
      coinsCredited: Boolean(val.coinsCredited ?? status === 'approved'),
      createdAt: parseTimestamp(val.createdAt) ?? parseTimestamp(val.timestamp),
      updatedAt: parseTimestamp(val.updatedAt),
      raw: val,
    });
  };

  for (const [key, val] of Object.entries(rawNode)) {
    if (!isRecord(val)) continue;
    const isDirect =
      'coins' in val ||
      'coinAmount' in val ||
      'amountInr' in val ||
      'priceInr' in val ||
      'packId' in val ||
      'status' in val;
    if (isDirect) {
      pushRequest(key, val);
    } else {
      for (const [subKey, subVal] of Object.entries(val)) {
        if (!isRecord(subVal)) continue;
        pushRequest(`${key}/${subKey}`, subVal, key);
      }
    }
  }

  return list.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

export function normalizeHostDutyLogs(rawNode: unknown): Record<string, HostDutyLogEntry[]> {
  if (!isRecord(rawNode)) return {};
  const map: Record<string, HostDutyLogEntry[]> = {};

  for (const [uid, hostVal] of Object.entries(rawNode)) {
    if (!isRecord(hostVal)) continue;
    const logs: HostDutyLogEntry[] = [];
    for (const [entryId, entryVal] of Object.entries(hostVal)) {
      if (!isRecord(entryVal)) continue;
      const rawType = readString(entryVal, ['type', 'status'], 'duty_met').toLowerCase();
      let type: HostDutyLogEntry['type'] = 'duty_met';
      if (rawType.includes('waive') || rawType.includes('reverse')) {
        type = 'penalty_waived';
      } else if (rawType.includes('penalty') || rawType.includes('absent') || rawType.includes('incomplete')) {
        type = 'absent_penalty';
      } else if (rawType.includes('manual') || rawType.includes('adjust') || rawType.includes('override')) {
        type = 'manual_adjustment';
      }

      logs.push({
        id: entryId,
        uid,
        dateKey: readString(entryVal, ['dateKey', 'date'], entryId.slice(0, 10)),
        activeMinutes: readNumber(entryVal, ['activeMinutes', 'dutyMinutes', 'minutes']) ?? 0,
        targetMinutes: readNumber(entryVal, ['targetMinutes', 'dailyTargetMinutes']) ?? 330,
        salaryLevel: readNumber(entryVal, ['salaryLevel', 'level']) ?? 1,
        amountDeltaInr: readNumber(entryVal, ['amountDeltaInr', 'deltaInr', 'amountInr', 'inr']) ?? 0,
        type,
        note: readString(entryVal, ['note', 'reason', 'description'], 'Daily duty evaluation'),
        timestamp:
          parseTimestamp(entryVal.timestamp) ??
          parseTimestamp(entryVal.createdAt) ??
          Date.now(),
      });
    }
    logs.sort((a, b) => b.timestamp - a.timestamp);
    map[uid] = logs;
  }

  return map;
}

export function normalizeHostApplications(rawNode: unknown): HostApplication[] {
  if (!isRecord(rawNode)) return [];
  const list: HostApplication[] = [];
  for (const [id, val] of Object.entries(rawNode)) {
    if (!isRecord(val)) continue;
    const rawStatus = readString(val, ['status'], 'pending').toLowerCase();
    const status: HostApplication['status'] =
      rawStatus === 'approved' ? 'approved' : rawStatus === 'rejected' ? 'rejected' : 'pending';
    const rawType = readString(val, ['type', 'applicationType'], 'onboarding').toLowerCase();
    const type: HostApplication['type'] =
      rawType.includes('tier') || rawType.includes('upgrade') ? 'tier_upgrade' : 'onboarding';
    const rawShot = readString(val, [
      'screenshotUrl',
      'paymentScreenshot',
      'receiptUrl',
      'proofUrl',
      'imageUrl',
    ]);
    const targetTier = readString(val, ['targetTier', 'requestedTier', 'tier', 'hostTier'], 'tier_1');
    const referredByUid = readString(val, ['referredByUid', 'referredByHostUid', 'referrerUid']);
    const referredByCode = readString(val, ['referredByCode', 'referralCode', 'referredBy']);
    const rejectionReason = readString(val, ['rejectionReason', 'adminNote', 'note', 'reason']);

    list.push({
      id,
      uid: readString(val, ['uid', 'userId', 'applicantUid']),
      userName: readString(val, ['userName', 'name', 'applicantName']),
      gender: readString(val, ['gender']),
      phone: readString(val, ['phone', 'phoneNumber', 'mobile']),
      bio: readString(val, ['bio', 'about']),
      type,
      requestedTier: targetTier,
      targetTier,
      amountInr: readNumber(val, ['amountInr', 'feeInr', 'amount', 'priceInr']) ?? 590,
      paymentRef: readString(val, ['paymentRef', 'utr', 'transactionId', 'upiRef']),
      screenshotUrl: isSafeHttpUrl(rawShot) ? rawShot : '',
      referredByHostUid: referredByUid || referredByCode,
      referredByUid,
      referredByCode,
      bonusCredited: Boolean(val.bonusCredited ?? false),
      status,
      adminNote: rejectionReason,
      rejectionReason,
      createdAt: parseTimestamp(val.createdAt) ?? parseTimestamp(val.timestamp),
      updatedAt: parseTimestamp(val.updatedAt),
      raw: val,
    });
  }
  return list.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

export function normalizeHostWithdrawals(
  rawNode: unknown,
  rootPath: 'hostWithdrawals' | 'withdrawalRequests' | 'withdrawals' = 'hostWithdrawals'
): HostWithdrawal[] {
  if (!isRecord(rawNode)) return [];
  const list: HostWithdrawal[] = [];
  for (const [id, val] of Object.entries(rawNode)) {
    if (!isRecord(val)) continue;
    const rawStatus = readString(val, ['status'], 'pending').toLowerCase();
    const status: HostWithdrawal['status'] =
      rawStatus === 'paid' || rawStatus === 'approved' || rawStatus === 'completed'
        ? 'paid'
        : rawStatus === 'rejected' || rawStatus === 'declined'
          ? 'rejected'
          : 'pending';
    const payoutRef = readString(val, ['payoutRef', 'utr', 'transactionRef', 'adminNote']);
    const rejectionReason = readString(val, ['rejectionReason', 'adminNote', 'note']);

    list.push({
      id,
      uid: readString(val, ['uid', 'userId', 'hostUid']),
      userName: readString(val, ['userName', 'hostName', 'name']),
      amountInr: readNumber(val, ['amountInr', 'payoutInr', 'amount', 'inr']) ?? 0,
      coinsDeducted: readNumber(val, ['coinsDeducted', 'requestedCoins', 'coins']) ?? 0,
      upiId: readString(val, ['upiId', 'upi', 'vpa']),
      bankDetails: readString(val, ['bankDetails', 'bankAccount', 'accountDetails']),
      status,
      payoutRef,
      rejectionReason,
      adminNote: payoutRef || rejectionReason,
      balanceDeducted: Boolean(val.balanceDeducted ?? val.preDeducted ?? false),
      balanceRestored: Boolean(val.balanceRestored ?? false),
      paidAt: parseTimestamp(val.paidAt),
      createdAt: parseTimestamp(val.createdAt) ?? parseTimestamp(val.timestamp),
      updatedAt: parseTimestamp(val.updatedAt),
      rawPath: `${rootPath}/${id}`,
      source: rootPath,
      raw: val,
    });
  }
  return list.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

export function mergeAllWithdrawals(
  sources: Array<{ rootPath: 'hostWithdrawals' | 'withdrawalRequests' | 'withdrawals'; data: unknown }>
): HostWithdrawal[] {
  const byKey = new Map<string, HostWithdrawal>();
  for (const src of sources) {
    const items = normalizeHostWithdrawals(src.data, src.rootPath);
    for (const item of items) {
      if (!byKey.has(item.id)) {
        byKey.set(item.id, item);
      }
    }
  }
  return Array.from(byKey.values()).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

export function normalizeUserRatings(rawNode: unknown): Record<string, UserRatingReview[]> {
  if (!isRecord(rawNode)) return {};
  const map: Record<string, UserRatingReview[]> = {};
  for (const [targetUid, subNode] of Object.entries(rawNode)) {
    if (!isRecord(subNode)) continue;
    const reviews: UserRatingReview[] = [];
    for (const [revId, val] of Object.entries(subNode)) {
      if (!isRecord(val)) continue;
      const stars = readNumber(val, ['stars', 'rating', 'score']);
      if (stars === null) continue;
      reviews.push({
        id: revId,
        targetUid,
        reviewerUid: readString(val, ['reviewerUid', 'fromUid', 'uid', 'userId'], revId),
        reviewerName: readString(val, ['reviewerName', 'fromName', 'userName', 'name'], 'User'),
        stars: Math.min(5, Math.max(1, stars)),
        comment: readString(val, ['comment', 'review', 'text', 'feedback']),
        timestamp: parseTimestamp(val.timestamp) ?? parseTimestamp(val.createdAt),
      });
    }
    reviews.sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
    map[targetUid] = reviews;
  }
  return map;
}

export function normalizeReferralEarnings(rawNode: unknown): ReferralEarningEntry[] {
  if (!isRecord(rawNode)) return [];
  const entries: ReferralEarningEntry[] = [];

  for (const [uid, userNode] of Object.entries(rawNode)) {
    if (!isRecord(userNode)) continue;
    for (const [dateOrId, subVal] of Object.entries(userNode)) {
      if (!isRecord(subVal)) continue;
      const looksDirect =
        'amountInr' in subVal ||
        'amount' in subVal ||
        'coins' in subVal ||
        'level' in subVal ||
        'fromUid' in subVal;
      if (looksDirect) {
        entries.push({
          id: `${uid}_${dateOrId}`,
          uid,
          dateKey: readString(subVal, ['dateKey', 'date'], dateOrId),
          fromUid: readString(subVal, ['fromUid', 'sourceUid', 'referredUid']),
          fromName: readString(subVal, ['fromName', 'sourceName', 'referredName']),
          level: readNumber(subVal, ['level']) ?? 1,
          amountInr: readNumber(subVal, ['amountInr', 'amount', 'inr']) ?? 0,
          coins: readNumber(subVal, ['coins']) ?? 0,
          type: readString(subVal, ['type'], 'referral'),
          reason: readString(subVal, ['reason', 'note', 'description'], 'Referral earning'),
          timestamp: parseTimestamp(subVal.timestamp) ?? parseTimestamp(subVal.createdAt),
        });
      } else {
        for (const [entryId, leafVal] of Object.entries(subVal)) {
          if (!isRecord(leafVal)) continue;
          entries.push({
            id: `${uid}_${dateOrId}_${entryId}`,
            uid,
            dateKey: dateOrId,
            fromUid: readString(leafVal, ['fromUid', 'sourceUid', 'referredUid']),
            fromName: readString(leafVal, ['fromName', 'sourceName', 'referredName']),
            level: readNumber(leafVal, ['level']) ?? 1,
            amountInr: readNumber(leafVal, ['amountInr', 'amount', 'inr']) ?? 0,
            coins: readNumber(leafVal, ['coins']) ?? 0,
            type: readString(leafVal, ['type'], 'referral'),
            reason: readString(leafVal, ['reason', 'note', 'description'], 'Referral earning'),
            timestamp: parseTimestamp(leafVal.timestamp) ?? parseTimestamp(leafVal.createdAt),
          });
        }
      }
    }
  }

  return entries.sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
}

export function normalizeHostEarnings(rawNode: unknown): HostEarningEntry[] {
  if (!isRecord(rawNode)) return [];
  const entries: HostEarningEntry[] = [];

  for (const [uid, userNode] of Object.entries(rawNode)) {
    if (!isRecord(userNode)) continue;
    for (const [dateOrId, subVal] of Object.entries(userNode)) {
      if (!isRecord(subVal)) continue;
      const looksDirect =
        'coinsEarned' in subVal ||
        'coins' in subVal ||
        'aiOfflineCoins' in subVal ||
        'amountInr' in subVal;
      if (looksDirect) {
        entries.push({
          id: `${uid}_${dateOrId}`,
          uid,
          dateKey: readString(subVal, ['dateKey', 'date'], dateOrId),
          coinsEarned: readNumber(subVal, ['coinsEarned', 'coins', 'totalCoins']) ?? 0,
          aiOfflineCoins: readNumber(subVal, ['aiOfflineCoins', 'aiAvatarCoins']) ?? 0,
          amountInr: readNumber(subVal, ['amountInr', 'inr']) ?? 0,
          source: readString(subVal, ['source', 'type'], 'host_earning'),
          timestamp: parseTimestamp(subVal.timestamp) ?? parseTimestamp(subVal.createdAt),
        });
      } else {
        for (const [entryId, leafVal] of Object.entries(subVal)) {
          if (!isRecord(leafVal)) continue;
          entries.push({
            id: `${uid}_${dateOrId}_${entryId}`,
            uid,
            dateKey: dateOrId,
            coinsEarned: readNumber(leafVal, ['coinsEarned', 'coins', 'totalCoins']) ?? 0,
            aiOfflineCoins: readNumber(leafVal, ['aiOfflineCoins', 'aiAvatarCoins']) ?? 0,
            amountInr: readNumber(leafVal, ['amountInr', 'inr']) ?? 0,
            source: readString(leafVal, ['source', 'type'], 'host_earning'),
            timestamp: parseTimestamp(leafVal.timestamp) ?? parseTimestamp(leafVal.createdAt),
          });
        }
      }
    }
  }

  return entries.sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
}

export function normalizeViolations(rawNode: unknown): ViolationRecord[] {
  if (!isRecord(rawNode)) return [];
  const list: ViolationRecord[] = [];
  for (const [id, val] of Object.entries(rawNode)) {
    if (!isRecord(val)) continue;
    const rawSev = readString(val, ['severity', 'level'], 'warning').toLowerCase();
    const severity: ViolationRecord['severity'] =
      rawSev === 'ban' ? 'ban' : rawSev === 'strike' ? 'strike' : 'warning';
    const rawRole = readString(val, ['role'], 'user').toLowerCase();
    const role: ViolationRecord['role'] = rawRole === 'host' ? 'host' : 'user';
    const rawStatus = readString(val, ['status'], 'active').toLowerCase();
    list.push({
      id,
      uid: readString(val, ['uid', 'userId', 'targetUid']),
      userName: readString(val, ['userName', 'name']),
      role,
      severity,
      reason: readString(val, ['reason', 'description', 'message'], 'Policy violation'),
      actionTaken: readString(val, ['actionTaken', 'action']),
      status: rawStatus === 'resolved' ? 'resolved' : 'active',
      createdAt: parseTimestamp(val.createdAt) ?? parseTimestamp(val.timestamp),
      raw: val,
    });
  }
  return list.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

function parsePromoBannersNode(rawNode: unknown): PromoBanner[] {
  const list: PromoBanner[] = [];
  if (Array.isArray(rawNode)) {
    rawNode.forEach((item, index) => {
      if (!isRecord(item)) return;
      const imageUrl = readString(item, ['imageUrl', 'url', 'image']);
      if (!isSafeHttpUrl(imageUrl)) return;
      const link = readString(item, ['targetLink', 'actionUrl', 'link', 'urlLink']);
      list.push({
        id: readString(item, ['id'], `ad_${index}`),
        title: readString(item, ['title', 'name'], `Promo Ad ${index + 1}`),
        imageUrl,
        actionUrl: link,
        targetLink: link,
        isActive: item.isActive !== false && item.active !== false,
        order: readNumber(item, ['order', 'priority', 'sortOrder']) ?? index,
        createdAt: parseTimestamp(item.createdAt) ?? Date.now(),
      });
    });
  } else if (isRecord(rawNode)) {
    Object.entries(rawNode).forEach(([id, item], index) => {
      if (!isRecord(item)) return;
      const imageUrl = readString(item, ['imageUrl', 'url', 'image']);
      if (!isSafeHttpUrl(imageUrl)) return;
      const link = readString(item, ['targetLink', 'actionUrl', 'link', 'urlLink']);
      list.push({
        id,
        title: readString(item, ['title', 'name'], `Promo Ad ${index + 1}`),
        imageUrl,
        actionUrl: link,
        targetLink: link,
        isActive: item.isActive !== false && item.active !== false,
        order: readNumber(item, ['order', 'priority', 'sortOrder']) ?? index,
        createdAt: parseTimestamp(item.createdAt) ?? Date.now(),
      });
    });
  }
  return list.sort((a, b) => a.order - b.order);
}

export function normalizeAppConfig(rawCfg: unknown): AppConfig {
  const raw = isRecord(rawCfg) ? rawCfg : {};
  const bannersFromBanners = parsePromoBannersNode(raw.banners);
  const bannersFromAds = parsePromoBannersNode(raw.ads);
  const mergedBanners = bannersFromAds.length > 0 ? bannersFromAds : bannersFromBanners;

  const rawAi = isRecord(raw.aiBot) ? raw.aiBot : {};
  const rawAiNode = isRecord(raw.ai) ? raw.ai : {};
  const groqApiKey =
    readString(raw, ['groqApiKey']) ||
    readString(rawAiNode, ['groqApiKey', 'apiKey']) ||
    readString(rawAi, ['apiKey', 'groqApiKey']);

  const aiBot: AiBotConfig = {
    enabled: rawAi.enabled !== false,
    autoGreetOnLogin: rawAi.autoGreetOnLogin !== false,
    apiBaseUrl: readString(rawAi, ['apiBaseUrl'], DEFAULT_AI_BOT_CONFIG.apiBaseUrl),
    apiKey: readString(rawAi, ['apiKey'], groqApiKey),
    model: readString(rawAi, ['model'], DEFAULT_AI_BOT_CONFIG.model),
  };

  const rawTheme = isRecord(raw.theme) ? raw.theme : {};
  const theme: AppThemeConfig = {
    defaultTheme: rawTheme.defaultTheme === 'light' ? 'light' : 'dark',
    allowUserThemeSwitch: rawTheme.allowUserThemeSwitch !== false,
  };

  const validVoices: ReceptionistVoiceName[] = ['Kore', 'Aoede', 'Puck', 'Charon', 'Fenrir'];

  const rawRec = isRecord(raw.receptionist) ? raw.receptionist : {};
  const rawVoice = readString(rawRec, ['voiceName'], 'Kore') as ReceptionistVoiceName;
  const maxSecRaw = readNumber(rawRec, ['maxSessionSeconds']);
  const receptionist: ReceptionistConfig = {
    enabled: rawRec.enabled !== false,
    geminiApiKey: readString(rawRec, ['geminiApiKey']),
    voiceName: validVoices.includes(rawVoice) ? rawVoice : 'Kore',
    maxSessionSeconds:
      maxSecRaw !== null && maxSecRaw >= 15
        ? Math.round(maxSecRaw)
        : DEFAULT_RECEPTIONIST_CONFIG.maxSessionSeconds,
    customNotes: typeof rawRec.customNotes === 'string' ? rawRec.customNotes : '',
  };

  const rawAnshika = isRecord(raw.anshika) ? raw.anshika : {};
  const anshikaVoice = readString(rawAnshika, ['voiceName'], 'Kore') as ReceptionistVoiceName;
  const anshika: AnshikaVoiceConfig = {
    enabled: rawAnshika.enabled !== false,
    assistantName: readString(rawAnshika, ['assistantName', 'name'], 'Anshika'),
    voiceName: validVoices.includes(anshikaVoice) ? anshikaVoice : 'Kore',
    customExtraKnowledge: readString(rawAnshika, [
      'customExtraKnowledge',
      'customNotes',
      'extraKnowledge',
    ]),
  };

  const categories = normalizeCategoriesNode(raw.categories);
  const monetization = normalizeMonetizationNode(raw.monetization, raw);
  const coinPacks = normalizeCoinPacksNode(raw.coinPacks);
  const gifts = normalizeGiftsNode(raw.gifts);
  const storeItems = normalizeStoreItemsNode(raw.storeItems);
  const hostSettings = normalizeHostSettingsNode(raw.hostSettings, raw);

  return {
    maintenanceMode: Boolean(raw.maintenanceMode ?? false),
    maintenanceMessage: readString(
      raw,
      ['maintenanceMessage'],
      DEFAULT_APP_CONFIG.maintenanceMessage
    ),
    welcomeBonusCoins:
      readNumber(raw, ['welcomeBonusCoins', 'welcomeBonus']) ??
      DEFAULT_APP_CONFIG.welcomeBonusCoins,
    referralRewardCoins:
      readNumber(raw, ['referralRewardCoins', 'referralCoins']) ??
      DEFAULT_APP_CONFIG.referralRewardCoins,
    voiceCallCoinsPerMin:
      readNumber(raw, ['voiceCallCoinsPerMin', 'voiceCallRate']) ??
      monetization.voiceCallCoinsPerMin,
    videoCallCoinsPerMin:
      readNumber(raw, ['videoCallCoinsPerMin', 'videoCallRate']) ??
      monetization.videoCallCoinsPerMin,
    minAppVersion: readString(
      raw,
      ['minAppVersion', 'minimumVersion'],
      DEFAULT_APP_CONFIG.minAppVersion
    ),
    forceUpdate: Boolean(raw.forceUpdate ?? false),
    appDownloadUrl: readString(raw, ['appDownloadUrl', 'playStoreUrl', 'apkUrl']),
    supportEmail: readString(raw, ['supportEmail'], DEFAULT_APP_CONFIG.supportEmail),
    supportWhatsapp: readString(raw, ['supportWhatsapp', 'whatsappNumber']),
    privacyPolicyUrl: readString(raw, ['privacyPolicyUrl']),
    groqApiKey,
    banners: mergedBanners,
    ads: mergedBanners,
    aiBot,
    receptionist,
    anshika,
    theme,
    categories,
    monetization,
    coinPacks,
    gifts,
    storeItems,
    hostSettings,
    raw,
  };
}

export function normalizeAdminNotifications(rawNotifs: unknown): AdminNotificationRecord[] {
  if (!isRecord(rawNotifs)) return [];
  const items: AdminNotificationRecord[] = [];
  for (const [id, val] of Object.entries(rawNotifs)) {
    if (!isRecord(val)) continue;
    const rawImg = readString(val, ['imageUrl', 'big_picture']);
    items.push({
      id,
      title: readString(val, ['title'], 'Notification'),
      message: readString(val, ['message', 'body']),
      targetType: val.targetType === 'user' ? 'user' : 'all',
      targetUid: readString(val, ['targetUid']),
      targetLabel: readString(
        val,
        ['targetLabel'],
        val.targetType === 'user' ? 'Single User' : 'All Subscribed Users'
      ),
      imageUrl: isSafeHttpUrl(rawImg) ? rawImg : '',
      oneSignalId: readString(val, ['oneSignalId', 'id']),
      recipients: readNumber(val, ['recipients']),
      status: val.status === 'failed' ? 'failed' : 'sent',
      error: readString(val, ['error']),
      timestamp: parseTimestamp(val.timestamp) ?? parseTimestamp(val.createdAt) ?? 0,
      raw: val,
    });
  }
  return items.sort((a, b) => b.timestamp - a.timestamp);
}

export function collectMediaItems(
  users: NormalizedUser[],
  chats: NormalizedChatThread[]
): MediaItem[] {
  const items: MediaItem[] = [];
  const seen = new Set<string>();

  for (const user of users) {
    if (user.avatar && !seen.has(`avatar:${user.uid}:${user.avatar}`)) {
      seen.add(`avatar:${user.uid}:${user.avatar}`);
      items.push({
        id: `avatar-${user.uid}`,
        url: user.avatar,
        source: 'avatar',
        ownerUid: user.uid,
        timestamp: user.createdAt,
        label: user.name,
      });
    }
  }

  for (const thread of chats) {
    for (const msg of thread.messages) {
      if (msg.imageUrl && !seen.has(`chat:${thread.chatId}:${msg.id}`)) {
        seen.add(`chat:${thread.chatId}:${msg.id}`);
        items.push({
          id: `chat-${thread.chatId}-${msg.id}`,
          url: msg.imageUrl,
          source: 'chat',
          ownerUid: msg.senderId,
          chatId: thread.chatId,
          messageId: msg.id,
          timestamp: msg.timestamp,
          label: `Chat ${thread.chatId}`,
        });
      }
    }
  }

  return items.sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
}

function escapeCsvCell(val: unknown): string {
  let str = val === null || val === undefined ? '' : String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportTransactionsCsv(
  transactions: NormalizedTransaction[],
  userMap: Map<string, NormalizedUser>
): void {
  const headers = [
    'Transaction ID',
    'User UID',
    'User Name',
    'Ledger Type',
    'Category',
    'Direction',
    'Amount (Coins)',
    'Amount (INR)',
    'Reason',
    'Timestamp',
  ];

  const rows = transactions.map((tx) => {
    const user = userMap.get(tx.uid);
    return [
      tx.id,
      tx.uid,
      user?.name ?? 'Unknown User',
      tx.ledgerType,
      tx.category,
      tx.isDebit ? 'Debit' : 'Credit',
      tx.isDebit ? -tx.amount : tx.amount,
      tx.amountInr ?? '',
      tx.reason,
      tx.timestamp ? new Date(tx.timestamp).toISOString() : '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csvContent = [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `honeybee-transactions-${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function countParticipantsValue(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return Math.max(0, Math.round(val));
  if (Array.isArray(val)) return val.length;
  if (isRecord(val)) {
    return Object.values(val).filter((entry) => {
      if (entry === false || entry === null) return false;
      if (isRecord(entry) && (entry.isActive === false || entry.leftAt || entry.status === 'left')) {
        return false;
      }
      return true;
    }).length;
  }
  return 0;
}

function resolveLiveStatus(raw: Record<string, unknown>): 'live' | 'scheduled' | 'ended' {
  if (raw.forceEndedByAdmin === true || raw.endedAt) return 'ended';
  const rawStatus = readString(raw, ['status', 'state', 'streamStatus', 'meetingStatus']).toLowerCase();
  if (
    rawStatus === 'ended' ||
    rawStatus === 'completed' ||
    rawStatus === 'closed' ||
    rawStatus === 'stopped' ||
    rawStatus === 'cancelled'
  ) {
    return 'ended';
  }
  if (
    rawStatus === 'scheduled' ||
    rawStatus === 'upcoming' ||
    rawStatus === 'pending' ||
    rawStatus === 'waiting'
  ) {
    return 'scheduled';
  }
  if (raw.isLive === true || rawStatus === 'live' || rawStatus === 'active' || rawStatus === 'ongoing') {
    return 'live';
  }
  const scheduledAt = parseTimestamp(raw.scheduledAt ?? raw.startTime ?? raw.goLiveAt);
  if (scheduledAt && scheduledAt > Date.now() && raw.isLive !== true && raw.isActive !== true) {
    return 'scheduled';
  }
  if (raw.isLive === false || raw.isActive === false) {
    return 'ended';
  }
  return 'live';
}

export function normalizeLiveStreams(
  sources: Array<{ rootPath: string; data: unknown }>
): LiveStreamItem[] {
  const byId = new Map<string, LiveStreamItem>();
  for (const src of sources) {
    if (!isRecord(src.data)) continue;
    for (const [id, val] of Object.entries(src.data)) {
      if (!isRecord(val) || byId.has(id)) continue;
      const status = resolveLiveStatus(val);
      const viewerCount =
        readNumber(val, ['viewerCount', 'viewersCount', 'activeViewers', 'viewers']) ??
        countParticipantsValue(val.viewersList ?? val.activeViewersList);
      byId.set(id, {
        id,
        hostUid: readString(val, ['hostUid', 'hostId', 'uid', 'creatorUid', 'ownerUid']),
        hostName: readString(val, ['hostName', 'creatorName', 'displayName', 'userName', 'name'], 'Host'),
        title: readString(val, ['title', 'topic', 'streamTitle', 'name'], 'Live Broadcast'),
        agenda: readString(val, ['agenda', 'description', 'topic', 'note']),
        status,
        scheduledAt: parseTimestamp(val.scheduledAt ?? val.goLiveAt ?? val.startTime),
        startedAt: parseTimestamp(val.startedAt ?? val.liveStartedAt ?? val.createdAt),
        endedAt: parseTimestamp(val.endedAt),
        viewerCount: Math.max(0, Math.round(viewerCount)),
        forceEndedByAdmin: Boolean(val.forceEndedByAdmin ?? false),
        rawPath: `${src.rootPath}/${id}`,
        raw: val,
      });
    }
  }
  const orderRank = { live: 0, scheduled: 1, ended: 2 };
  return Array.from(byId.values()).sort((a, b) => {
    if (orderRank[a.status] !== orderRank[b.status]) {
      return orderRank[a.status] - orderRank[b.status];
    }
    const timeA = a.startedAt ?? a.scheduledAt ?? 0;
    const timeB = b.startedAt ?? b.scheduledAt ?? 0;
    return timeB - timeA;
  });
}

export function normalizeLiveMeetings(
  sources: Array<{ rootPath: string; data: unknown }>
): LiveMeetingItem[] {
  const byId = new Map<string, LiveMeetingItem>();
  for (const src of sources) {
    if (!isRecord(src.data)) continue;
    for (const [id, val] of Object.entries(src.data)) {
      if (!isRecord(val) || byId.has(id)) continue;
      const status = resolveLiveStatus(val);
      const waitingRoomEnabled = Boolean(
        val.waitingRoomEnabled ?? val.waitingRoom ?? val.requireHostApproval ?? false
      );
      const waitingCount =
        readNumber(val, ['waitingCount', 'waitingRoomCount', 'pendingCount']) ??
        countParticipantsValue(val.waitingRoomUsers ?? val.waitingParticipants);
      const activeParticipantCount =
        readNumber(val, ['activeParticipantCount', 'participantCount', 'participantsCount', 'activeCount']) ??
        countParticipantsValue(val.participants ?? val.activeParticipants);
      const pdfUrl = readString(val, ['pdfUrl', 'presentationUrl', 'slidesUrl']);
      const pdfTitle = readString(val, ['pdfTitle', 'pdfFileName', 'presentationTitle', 'documentName']);
      const pdfPresentationActive = Boolean(
        val.pdfPresentationActive ??
          val.isPresentingPdf ??
          val.presentationActive ??
          (pdfUrl.length > 0 || pdfTitle.length > 0)
      );
      const bannedUids: string[] = [];
      if (Array.isArray(val.bannedUids)) {
        val.bannedUids.forEach((u) => {
          if (typeof u === 'string' && u.trim()) bannedUids.push(u.trim());
        });
      } else if (isRecord(val.bannedUsers)) {
        Object.entries(val.bannedUsers).forEach(([u, flag]) => {
          if (flag !== false && flag !== null) bannedUids.push(u);
        });
      }

      byId.set(id, {
        id,
        hostUid: readString(val, ['hostUid', 'hostId', 'uid', 'creatorUid', 'organizerUid']),
        hostName: readString(val, ['hostName', 'organizerName', 'creatorName', 'displayName', 'userName'], 'Host'),
        title: readString(val, ['title', 'topic', 'meetingTitle', 'name'], '2-Way Live Meeting'),
        agenda: readString(val, ['agenda', 'description', 'topic', 'note']),
        status,
        waitingRoomEnabled,
        waitingCount: Math.max(0, Math.round(waitingCount)),
        activeParticipantCount: Math.max(0, Math.round(activeParticipantCount)),
        pdfPresentationActive,
        pdfTitle,
        scheduledAt: parseTimestamp(val.scheduledAt ?? val.startTime ?? val.goLiveAt),
        startedAt: parseTimestamp(val.startedAt ?? val.createdAt),
        endedAt: parseTimestamp(val.endedAt),
        forceEndedByAdmin: Boolean(val.forceEndedByAdmin ?? false),
        bannedUids,
        rawPath: `${src.rootPath}/${id}`,
        raw: val,
      });
    }
  }
  const orderRank = { live: 0, scheduled: 1, ended: 2 };
  return Array.from(byId.values()).sort((a, b) => {
    if (orderRank[a.status] !== orderRank[b.status]) {
      return orderRank[a.status] - orderRank[b.status];
    }
    const timeA = a.startedAt ?? a.scheduledAt ?? 0;
    const timeB = b.startedAt ?? b.scheduledAt ?? 0;
    return timeB - timeA;
  });
}

export function normalizeMeetingBans(
  sources: Array<{ rootPath: string; data: unknown }>,
  meetings: LiveMeetingItem[]
): MeetingBanRecord[] {
  const results: MeetingBanRecord[] = [];
  const seenKey = new Set<string>();

  for (const src of sources) {
    if (!isRecord(src.data)) continue;
    for (const [key, val] of Object.entries(src.data)) {
      if (val === false || val === null || val === undefined) continue;
      if (isRecord(val)) {
        const hasFlatFields =
          'uid' in val ||
          'userId' in val ||
          'reason' in val ||
          'bannedAt' in val ||
          'scope' in val ||
          'userName' in val;
        if (hasFlatFields) {
          const uid = readString(val, ['uid', 'userId', 'targetUid'], key);
          const meetingId = readString(val, ['meetingId', 'roomId']);
          const scope: 'global' | 'meeting' =
            readString(val, ['scope']).toLowerCase() === 'meeting' || meetingId
              ? 'meeting'
              : 'global';
          const dedupe = `${scope}:${meetingId}:${uid}`;
          if (seenKey.has(dedupe)) continue;
          seenKey.add(dedupe);
          results.push({
            id: key,
            uid,
            userName: readString(val, ['userName', 'name', 'displayName']),
            scope,
            meetingId,
            meetingTitle: readString(val, ['meetingTitle', 'title'], meetingId || 'All Live & Meetings'),
            reason: readString(val, ['reason', 'banReason'], 'Banned by moderator'),
            bannedBy: readString(val, ['bannedBy', 'hostName', 'adminId'], 'Moderator'),
            bannedAt: parseTimestamp(val.bannedAt ?? val.createdAt ?? val.timestamp),
            rawPath: `${src.rootPath}/${key}`,
            raw: val,
          });
        } else {
          // Nested under meetingId -> uid -> banEntry
          for (const [subUid, subVal] of Object.entries(val)) {
            if (subVal === false || subVal === null) continue;
            const rec = isRecord(subVal) ? subVal : { value: subVal };
            const dedupe = `meeting:${key}:${subUid}`;
            if (seenKey.has(dedupe)) continue;
            seenKey.add(dedupe);
            results.push({
              id: `${key}__${subUid}`,
              uid: readString(rec, ['uid', 'userId'], subUid),
              userName: readString(rec, ['userName', 'name']),
              scope: 'meeting',
              meetingId: key,
              meetingTitle: readString(rec, ['meetingTitle', 'title'], key),
              reason: readString(rec, ['reason', 'banReason'], 'Removed from meeting'),
              bannedBy: readString(rec, ['bannedBy', 'hostName'], 'Host'),
              bannedAt: parseTimestamp(rec.bannedAt ?? rec.createdAt ?? rec.timestamp),
              rawPath: `${src.rootPath}/${key}/${subUid}`,
              raw: rec,
            });
          }
        }
      } else if (val === true || typeof val === 'number') {
        const dedupe = `global::${key}`;
        if (seenKey.has(dedupe)) continue;
        seenKey.add(dedupe);
        results.push({
          id: key,
          uid: key,
          userName: '',
          scope: 'global',
          meetingId: '',
          meetingTitle: 'All Live & Meetings (Global)',
          reason: 'Global Live / Meeting Ban',
          bannedBy: 'Admin',
          bannedAt: typeof val === 'number' ? parseTimestamp(val) : null,
          rawPath: `${src.rootPath}/${key}`,
          raw: { banned: val },
        });
      }
    }
  }

  // Also collect per-meeting nested bannedUsers maps
  for (const m of meetings) {
    const nested = isRecord(m.raw.bannedUsers) ? m.raw.bannedUsers : null;
    if (!nested) continue;
    for (const [uid, entry] of Object.entries(nested)) {
      if (entry === false || entry === null) continue;
      const dedupe = `meeting:${m.id}:${uid}`;
      if (seenKey.has(dedupe)) continue;
      seenKey.add(dedupe);
      const rec = isRecord(entry) ? entry : {};
      results.push({
        id: `${m.id}__${uid}`,
        uid,
        userName: readString(rec, ['userName', 'name']),
        scope: 'meeting',
        meetingId: m.id,
        meetingTitle: m.title,
        reason: readString(rec, ['reason', 'banReason'], 'Removed from meeting'),
        bannedBy: readString(rec, ['bannedBy'], m.hostName),
        bannedAt: parseTimestamp(rec.bannedAt ?? rec.createdAt ?? rec.timestamp) ?? m.startedAt,
        rawPath: `${m.rawPath}/bannedUsers/${uid}`,
        raw: rec,
      });
    }
  }

  return results.sort((a, b) => (b.bannedAt ?? 0) - (a.bannedAt ?? 0));
}

export function normalizeMeetingAttendance(
  sources: Array<{ rootPath: string; data: unknown }>,
  meetings: LiveMeetingItem[]
): MeetingAttendanceRecord[] {
  const results: MeetingAttendanceRecord[] = [];
  const seen = new Set<string>();

  const pushEntry = (
    meetingId: string,
    meetingTitle: string,
    hostName: string,
    entryId: string,
    rec: Record<string, unknown>,
    rawPath: string
  ) => {
    const uid = readString(rec, ['uid', 'userId', 'participantUid', 'memberUid'], entryId);
    const joinTime = parseTimestamp(rec.joinTime ?? rec.joinedAt ?? rec.startedAt ?? rec.timestamp);
    const leaveTime = parseTimestamp(rec.leaveTime ?? rec.leftAt ?? rec.endedAt);
    const explicitMins = readNumber(rec, [
      'totalActiveMinutes',
      'activeMinutes',
      'durationMinutes',
      'minutes',
    ]);
    const explicitSecs = readNumber(rec, ['activeSeconds', 'durationSeconds', 'totalSeconds']);
    let totalActiveMinutes = 0;
    if (explicitMins !== null) {
      totalActiveMinutes = Math.max(0, Math.round(explicitMins * 10) / 10);
    } else if (explicitSecs !== null) {
      totalActiveMinutes = Math.max(0, Math.round((explicitSecs / 60) * 10) / 10);
    } else if (joinTime && leaveTime && leaveTime >= joinTime) {
      totalActiveMinutes = Math.max(0, Math.round(((leaveTime - joinTime) / 60000) * 10) / 10);
    } else if (joinTime && !leaveTime) {
      totalActiveMinutes = Math.max(0, Math.round(((Date.now() - joinTime) / 60000) * 10) / 10);
    }
    const coinsEarned =
      readNumber(rec, ['coinsEarned', 'earnedCoins', 'rewardCoins', 'coins']) ?? 0;

    const dedupeKey = `${meetingId}::${uid}::${joinTime ?? entryId}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);

    results.push({
      id: `${meetingId}_${entryId}`,
      meetingId,
      meetingTitle: readString(rec, ['meetingTitle', 'title', 'topic'], meetingTitle || meetingId),
      hostName: readString(rec, ['hostName'], hostName),
      uid,
      userName: readString(rec, ['userName', 'name', 'displayName', 'participantName']),
      joinTime,
      leaveTime,
      totalActiveMinutes,
      coinsEarned: Math.max(0, Math.round(coinsEarned)),
      rawPath,
      raw: rec,
    });
  };

  for (const src of sources) {
    if (!isRecord(src.data)) continue;
    for (const [key, val] of Object.entries(src.data)) {
      if (!isRecord(val)) continue;
      const looksFlat =
        'joinTime' in val ||
        'joinedAt' in val ||
        'totalActiveMinutes' in val ||
        'activeMinutes' in val ||
        'coinsEarned' in val ||
        'uid' in val ||
        'userId' in val;

      if (looksFlat) {
        const meetingId = readString(val, ['meetingId', 'roomId'], 'meeting');
        pushEntry(meetingId, '', '', key, val, `${src.rootPath}/${key}`);
      } else {
        // Grouped by meetingId -> recordId -> entry
        const matchedMeeting = meetings.find((m) => m.id === key);
        for (const [subId, subVal] of Object.entries(val)) {
          if (!isRecord(subVal)) continue;
          pushEntry(
            key,
            matchedMeeting?.title || key,
            matchedMeeting?.hostName || '',
            subId,
            subVal,
            `${src.rootPath}/${key}/${subId}`
          );
        }
      }
    }
  }

  // Also extract nested attendance / participants from meetings nodes
  for (const m of meetings) {
    const container = isRecord(m.raw.attendance)
      ? m.raw.attendance
      : isRecord(m.raw.participants)
        ? m.raw.participants
        : null;
    if (!container) continue;
    const subKey = isRecord(m.raw.attendance) ? 'attendance' : 'participants';
    for (const [uidOrKey, val] of Object.entries(container)) {
      if (!isRecord(val)) continue;
      pushEntry(
        m.id,
        m.title,
        m.hostName,
        uidOrKey,
        val,
        `${m.rawPath}/${subKey}/${uidOrKey}`
      );
    }
  }

  return results.sort((a, b) => (b.joinTime ?? 0) - (a.joinTime ?? 0));
}

export function exportMeetingAttendanceCsv(
  records: MeetingAttendanceRecord[],
  userMap: Map<string, NormalizedUser>
): void {
  const headers = [
    'Meeting ID',
    'Meeting Topic',
    'Host',
    'User UID',
    'User Name',
    'Join Time',
    'Leave Time',
    'Total Active Minutes',
    'Coins Earned',
  ];

  const rows = records.map((rec) => {
    const u = rec.uid ? userMap.get(rec.uid) : undefined;
    const resolvedName = rec.userName || u?.name || rec.uid || 'Participant';
    return [
      rec.meetingId,
      rec.meetingTitle,
      rec.hostName || 'Host',
      rec.uid,
      resolvedName,
      rec.joinTime ? new Date(rec.joinTime).toISOString() : '',
      rec.leaveTime ? new Date(rec.leaveTime).toISOString() : 'Still Active',
      rec.totalActiveMinutes,
      rec.coinsEarned,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csvContent = ['\uFEFF' + headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute(
    'download',
    `honeybee-meeting-attendance-${new Date().toISOString().slice(0, 10)}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function normalizeBroadcastMediaType(raw: unknown): BroadcastMediaType {
  const s = typeof raw === 'string' ? raw.toLowerCase().trim() : '';
  if (s.includes('meeting') || s === 'live_meeting_alert') return 'live_meeting_alert';
  if (s.includes('photo') || s.includes('image')) return 'photo';
  if (s.includes('voice') || s.includes('audio')) return 'voice';
  if (s.includes('pdf') || s.includes('doc')) return 'pdf';
  return 'text';
}

export function normalizeCommunities(
  sources: Array<{ rootPath: string; data: unknown }>
): CommunityItem[] {
  const byId = new Map<string, CommunityItem>();
  for (const src of sources) {
    if (!isRecord(src.data)) continue;
    for (const [id, val] of Object.entries(src.data)) {
      if (!isRecord(val) || byId.has(id)) continue;
      const rawAvatar = readString(val, ['avatarUrl', 'photoUrl', 'imageUrl', 'iconUrl']);
      const explicitMembers = readNumber(val, ['memberCount', 'membersCount', 'subscribersCount']);
      const countedMembers = isRecord(val.members) ? Object.keys(val.members).length : 0;
      byId.set(id, {
        id,
        name: readString(val, ['name', 'title'], `Community ${id.slice(0, 6)}`),
        description: readString(val, ['description', 'bio', 'about', 'topic']),
        category: readString(val, ['category', 'tag'], 'General'),
        ownerUid: readString(val, ['ownerUid', 'hostUid', 'creatorUid', 'adminUid']),
        ownerName: readString(val, ['ownerName', 'hostName', 'creatorName'], 'HoneyBee Host'),
        avatarUrl: isSafeHttpUrl(rawAvatar) ? rawAvatar : '',
        memberCount: Math.max(0, Math.round(explicitMembers ?? countedMembers)),
        broadcastOnly: Boolean(val.broadcastOnly ?? val.isBroadcastOnly ?? false),
        isActive: val.isActive !== false && val.active !== false,
        createdAt: parseTimestamp(val.createdAt) ?? parseTimestamp(val.timestamp),
        updatedAt: parseTimestamp(val.updatedAt),
        rawPath: `${src.rootPath}/${id}`,
        raw: val,
      });
    }
  }
  return Array.from(byId.values()).sort((a, b) => (b.updatedAt ?? b.createdAt ?? 0) - (a.updatedAt ?? a.createdAt ?? 0));
}

export function normalizeCommunityPosts(rawNode: unknown): CommunityPostItem[] {
  if (!isRecord(rawNode)) return [];
  const results: CommunityPostItem[] = [];

  const pushPost = (communityId: string, postId: string, val: Record<string, unknown>, rawPath: string) => {
    const rawMedia = readString(val, ['mediaUrl', 'imageUrl', 'audioUrl', 'pdfUrl', 'url']);
    results.push({
      id: postId,
      communityId: readString(val, ['communityId', 'channelId'], communityId),
      authorUid: readString(val, ['authorUid', 'uid', 'senderUid', 'hostUid'], 'admin'),
      authorName: readString(val, ['authorName', 'senderName', 'userName', 'name'], 'Admin'),
      type: normalizeBroadcastMediaType(val.type ?? val.mediaType ?? val.postType),
      text: readString(val, ['text', 'message', 'content', 'body', 'caption']),
      mediaUrl: isSafeHttpUrl(rawMedia) ? rawMedia : '',
      mediaTitle: readString(val, ['mediaTitle', 'fileName', 'title']),
      meetingId: readString(val, ['meetingId']),
      isBroadcast: Boolean(val.isBroadcast ?? false),
      createdAt: parseTimestamp(val.createdAt) ?? parseTimestamp(val.timestamp),
      rawPath,
      raw: val,
    });
  };

  for (const [key, val] of Object.entries(rawNode)) {
    if (!isRecord(val)) continue;
    const looksDirect = 'text' in val || 'message' in val || 'content' in val || 'communityId' in val;
    if (looksDirect) {
      pushPost('general', key, val, `communityPosts/${key}`);
    } else {
      for (const [postId, postVal] of Object.entries(val)) {
        if (!isRecord(postVal)) continue;
        pushPost(key, postId, postVal, `communityPosts/${key}/${postId}`);
      }
    }
  }

  return results.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

export function normalizeInAppBroadcasts(
  sources: Array<{ rootPath: string; data: unknown }>
): InAppBroadcastAlert[] {
  const byId = new Map<string, InAppBroadcastAlert>();
  for (const src of sources) {
    if (!isRecord(src.data)) continue;
    for (const [id, val] of Object.entries(src.data)) {
      if (!isRecord(val) || byId.has(id)) continue;
      const rawMedia = readString(val, ['mediaUrl', 'imageUrl', 'audioUrl', 'pdfUrl']);
      const rawScope = readString(val, ['targetScope', 'scope', 'audience'], 'all').toLowerCase();
      byId.set(id, {
        id,
        title: readString(val, ['title', 'heading'], 'Instant Broadcast'),
        message: readString(val, ['message', 'body', 'text']),
        type: normalizeBroadcastMediaType(val.type ?? val.mediaType),
        targetScope: rawScope === 'community' ? 'community' : 'all',
        communityId: readString(val, ['communityId']),
        communityName: readString(val, ['communityName']),
        mediaUrl: isSafeHttpUrl(rawMedia) ? rawMedia : '',
        mediaTitle: readString(val, ['mediaTitle', 'fileName']),
        meetingId: readString(val, ['meetingId']),
        sentPush: Boolean(val.sentPush ?? val.pushSent ?? false),
        createdBy: readString(val, ['createdBy', 'authorName'], 'Admin'),
        createdAt: parseTimestamp(val.createdAt) ?? parseTimestamp(val.timestamp),
        rawPath: `${src.rootPath}/${id}`,
        raw: val,
      });
    }
  }
  return Array.from(byId.values()).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

export function buildMeetingAuditLedger(params: {
  liveMeetings: LiveMeetingItem[];
  transactions: NormalizedTransaction[];
  meetingAttendance: MeetingAttendanceRecord[];
  userMap: Map<string, NormalizedUser>;
}): MeetingAuditRow[] {
  const { liveMeetings, transactions, meetingAttendance, userMap } = params;

  const meetingMap = new Map<string, LiveMeetingItem>();
  liveMeetings.forEach((m) => meetingMap.set(m.id, m));

  // Collect all unique meeting IDs referenced in meetings, attendance, or meeting transactions
  const allMeetingIds = new Set<string>(liveMeetings.map((m) => m.id));
  meetingAttendance.forEach((rec) => {
    if (rec.meetingId) allMeetingIds.add(rec.meetingId);
  });

  const txByMeeting = new Map<
    string,
    {
      payoutSum: number;
      payoutCount: number;
      rewardSum: number;
      rewardCount: number;
      paidChatSum: number;
      paidVoiceSum: number;
      giftsSum: number;
    }
  >();

  const ensureTxBucket = (mid: string) => {
    let bucket = txByMeeting.get(mid);
    if (!bucket) {
      bucket = {
        payoutSum: 0,
        payoutCount: 0,
        rewardSum: 0,
        rewardCount: 0,
        paidChatSum: 0,
        paidVoiceSum: 0,
        giftsSum: 0,
      };
      txByMeeting.set(mid, bucket);
    }
    return bucket;
  };

  for (const tx of transactions) {
    const mid = readString(tx.raw, ['meetingId', 'roomId', 'sessionId']);
    if (!mid) continue;
    allMeetingIds.add(mid);
    const bucket = ensureTxBucket(mid);
    const rt = tx.rawType.toUpperCase();
    const combined = `${rt} ${tx.reason}`.toUpperCase();

    if (
      rt === 'MEETING_ATTENDANCE_PAYOUT' ||
      combined.includes('MEETING_ATTENDANCE_PAYOUT')
    ) {
      bucket.payoutSum += tx.amount;
      bucket.payoutCount += 1;
    } else if (
      rt === 'MEETING_ATTENDANCE_REWARD' ||
      combined.includes('MEETING_ATTENDANCE_REWARD')
    ) {
      bucket.rewardSum += tx.amount;
      bucket.rewardCount += 1;
    } else if (
      rt.includes('PAID_LIVE_CHAT') ||
      rt.includes('MEETING_CHAT') ||
      combined.includes('PAID LIVE CHAT')
    ) {
      bucket.paidChatSum += tx.amount;
    } else if (
      rt.includes('PAID_VOICE') ||
      rt.includes('MIC_QUESTION') ||
      combined.includes('VOICE QUESTION') ||
      combined.includes('MIC QUESTION')
    ) {
      bucket.paidVoiceSum += tx.amount;
    } else if (tx.ledgerType === 'gift' || rt.includes('GIFT')) {
      bucket.giftsSum += tx.amount;
    }
  }

  const attendanceByMeeting = new Map<string, { minutes: number; coins: number; hostName: string; title: string }>();
  for (const rec of meetingAttendance) {
    if (!rec.meetingId) continue;
    const prev = attendanceByMeeting.get(rec.meetingId) || {
      minutes: 0,
      coins: 0,
      hostName: rec.hostName,
      title: rec.meetingTitle,
    };
    prev.minutes += rec.totalActiveMinutes;
    prev.coins += rec.coinsEarned;
    attendanceByMeeting.set(rec.meetingId, prev);
  }

  const rows: MeetingAuditRow[] = [];
  for (const meetingId of allMeetingIds) {
    const meeting = meetingMap.get(meetingId);
    const txStats = txByMeeting.get(meetingId);
    const attStats = attendanceByMeeting.get(meetingId);

    const hostUid = meeting?.hostUid ?? '';
    const hostUser = hostUid ? userMap.get(hostUid) : undefined;
    const hostName = hostUser?.name || meeting?.hostName || attStats?.hostName || 'Host';
    const raw = meeting?.raw ?? {};

    const startingCoinBalance =
      readNumber(raw, [
        'hostStartingCoinBalance',
        'hostStartingCoins',
        'startingCoinBalance',
        'initialHostCoins',
      ]) ??
      hostUser?.coins ??
      0;

    const totalAttendeeMinutesFunded =
      readNumber(raw, ['totalAttendeeMinutesFunded', 'fundedMinutes']) ??
      Math.round((attStats?.minutes ?? 0) * 10) / 10;

    const explicitHostDeducted = readNumber(raw, [
      'hostDeductedCoins',
      'attendancePayoutCoins',
      'totalHostDeductedCoins',
    ]);
    const hostDeductedCoins =
      txStats && txStats.payoutCount > 0
        ? Math.round(txStats.payoutSum)
        : Math.round(explicitHostDeducted ?? attStats?.coins ?? 0);

    const explicitAttendeeCredited = readNumber(raw, [
      'attendeeCreditedCoins',
      'attendanceRewardCoins',
      'totalAttendeeCreditedCoins',
    ]);
    const attendeeCreditedCoins =
      txStats && txStats.rewardCount > 0
        ? Math.round(txStats.rewardSum)
        : Math.round(explicitAttendeeCredited ?? attStats?.coins ?? 0);

    const varianceCoins = hostDeductedCoins - attendeeCreditedCoins;

    const hostPaidChatCoinsEarned = Math.round(
      (txStats?.paidChatSum ?? 0) || (readNumber(raw, ['paidChatCoinsEarned', 'chatCoinsEarned']) ?? 0)
    );
    const hostPaidVoiceCoinsEarned = Math.round(
      (txStats?.paidVoiceSum ?? 0) || (readNumber(raw, ['paidVoiceCoinsEarned', 'voiceQuestionCoinsEarned']) ?? 0)
    );
    const hostGiftsCoinsEarned = Math.round(
      (txStats?.giftsSum ?? 0) || (readNumber(raw, ['giftsCoinsEarned', 'giftCoinsEarned']) ?? 0)
    );

    rows.push({
      meetingId,
      meetingTitle: meeting?.title || attStats?.title || meetingId,
      hostUid,
      hostName,
      status: meeting?.status ?? 'ended',
      startedAt: meeting?.startedAt ?? meeting?.scheduledAt ?? null,
      startingCoinBalance: Math.round(startingCoinBalance),
      totalAttendeeMinutesFunded,
      hostDeductedCoins,
      attendeeCreditedCoins,
      varianceCoins,
      hostPaidChatCoinsEarned,
      hostPaidVoiceCoinsEarned,
      hostGiftsCoinsEarned,
      totalHostCoinsEarned:
        hostPaidChatCoinsEarned + hostPaidVoiceCoinsEarned + hostGiftsCoinsEarned,
      payoutTxCount: txStats?.payoutCount ?? 0,
      rewardTxCount: txStats?.rewardCount ?? 0,
    });
  }

  return rows.sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0));
}

export function exportMeetingAuditCsv(rows: MeetingAuditRow[]): void {
  const headers = [
    'Meeting ID',
    'Meeting Topic',
    'Host UID',
    'Host Name',
    'Status',
    'Host Starting Coins',
    'Attendee-Minutes Funded',
    'Host Deducted (MEETING_ATTENDANCE_PAYOUT)',
    'Attendees Credited (MEETING_ATTENDANCE_REWARD)',
    'Variance (Host - Attendee)',
    'Paid Chat Coins Earned',
    'Paid Voice Coins Earned',
    'Gifts Coins Earned',
    'Total Host Coins Earned',
  ];

  const csvRows = rows.map((r) =>
    [
      r.meetingId,
      r.meetingTitle,
      r.hostUid,
      r.hostName,
      r.status,
      r.startingCoinBalance,
      r.totalAttendeeMinutesFunded,
      r.hostDeductedCoins,
      r.attendeeCreditedCoins,
      r.varianceCoins,
      r.hostPaidChatCoinsEarned,
      r.hostPaidVoiceCoinsEarned,
      r.hostGiftsCoinsEarned,
      r.totalHostCoinsEarned,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  const csvContent = ['\uFEFF' + headers.map(escapeCsvCell).join(','), ...csvRows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute(
    'download',
    `honeybee-meeting-coin-audit-${new Date().toISOString().slice(0, 10)}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}


