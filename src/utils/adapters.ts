import { APP_CONFIG } from '../config';
import type {
  AdminNotificationRecord,
  AiBotConfig,
  AppConfig,
  CallSource,
  MediaItem,
  NormalizedCall,
  NormalizedChatThread,
  NormalizedLike,
  NormalizedMessage,
  NormalizedTransaction,
  NormalizedUser,
  PromoBanner,
  TransactionCategory,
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
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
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

export function normalizeUser(uid: string, rawInput: unknown): NormalizedUser {
  const raw = isRecord(rawInput) ? rawInput : {};
  const nameKeys = ['name', 'fullName', 'displayName', 'username', 'email'];
  const avatarKeys = ['photoUrl', 'profilePhoto', 'profileImage', 'avatar', 'imageUrl'];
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

  const isBanned = Boolean(raw.isBanned ?? raw.banned ?? raw.isBlocked ?? false);
  const isVerified = Boolean(raw.isVerified ?? raw.verified ?? false);
  const isAiBot = Boolean(raw.isAiBot ?? raw.aiBot ?? false);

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

  return {
    uid,
    name,
    nameKey: detectExistingKey(raw, ['name', 'fullName', 'displayName', 'username'], 'name'),
    email: readString(raw, ['email', 'emailAddress']),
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
    isVerified,
    isAiBot,
    referralCode: readString(raw, ['referralCode', 'myReferralCode', 'inviteCode']),
    referredBy: readString(raw, ['referredBy', 'invitedBy']),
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

  // Merge /userChats/{uid}/{otherUidOrChatId}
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
): { category: TransactionCategory; isDebit: boolean } {
  const combined = `${rawType} ${reason}`.toLowerCase();
  if (combined.includes('admin')) {
    const isDebit =
      amount < 0 ||
      combined.includes('debit') ||
      combined.includes('deduct') ||
      combined.includes('remove');
    return { category: 'admin', isDebit };
  }
  if (combined.includes('referral') || combined.includes('invite')) {
    return { category: 'referral', isDebit: amount < 0 };
  }
  if (combined.includes('bonus') || combined.includes('welcome') || combined.includes('reward')) {
    return { category: 'bonus', isDebit: amount < 0 };
  }
  if (
    amount < 0 ||
    combined.includes('debit') ||
    combined.includes('spend') ||
    combined.includes('deduct') ||
    combined.includes('call') ||
    combined.includes('gift')
  ) {
    return { category: 'debit', isDebit: true };
  }
  return { category: 'credit', isDebit: false };
}

function parseSingleTransaction(
  id: string,
  val: Record<string, unknown>,
  rawPath: string,
  fallbackUid = ''
): NormalizedTransaction {
  const uid = readString(val, ['uid', 'userId', 'userUid', 'ownerUid'], fallbackUid);
  const rawAmount = readNumber(val, ['amount', 'coins', 'delta', 'value']) ?? 0;
  const rawType = readString(val, ['type', 'txType', 'transactionType', 'kind'], 'credit');
  const reason = readString(val, ['reason', 'description', 'title', 'note', 'message'], rawType);
  const { category, isDebit } = classifyTransaction(rawType, reason, rawAmount);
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
    isDebit,
    category,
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
      // Nested /callLogs/{uid}/{callId} or /callHistory/{uid}/{callId}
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

export const DEFAULT_APP_CONFIG: Omit<AppConfig, 'raw'> = {
  maintenanceMode: false,
  maintenanceMessage: 'HoneyBee is undergoing scheduled maintenance. Please check back shortly.',
  welcomeBonusCoins: 150,
  referralRewardCoins: 50,
  voiceCallCoinsPerMin: 10,
  videoCallCoinsPerMin: 25,
  minAppVersion: '1.0.0',
  forceUpdate: false,
  appDownloadUrl: '',
  supportEmail: 'support@honeybee.com',
  supportWhatsapp: '',
  privacyPolicyUrl: '',
  banners: [],
  aiBot: DEFAULT_AI_BOT_CONFIG,
};

export function normalizeAppConfig(rawCfg: unknown): AppConfig {
  const raw = isRecord(rawCfg) ? rawCfg : {};
  const bannersList: PromoBanner[] = [];

  if (Array.isArray(raw.banners)) {
    raw.banners.forEach((item, index) => {
      if (!isRecord(item)) return;
      const imageUrl = readString(item, ['imageUrl', 'url', 'image']);
      if (!isSafeHttpUrl(imageUrl)) return;
      bannersList.push({
        id: readString(item, ['id'], `banner_${index}`),
        title: readString(item, ['title', 'name'], `Banner ${index + 1}`),
        imageUrl,
        actionUrl: readString(item, ['actionUrl', 'link', 'urlLink']),
        isActive: item.isActive !== false && item.active !== false,
        order: readNumber(item, ['order', 'priority']) ?? index,
        createdAt: parseTimestamp(item.createdAt) ?? Date.now(),
      });
    });
  } else if (isRecord(raw.banners)) {
    Object.entries(raw.banners).forEach(([id, item], index) => {
      if (!isRecord(item)) return;
      const imageUrl = readString(item, ['imageUrl', 'url', 'image']);
      if (!isSafeHttpUrl(imageUrl)) return;
      bannersList.push({
        id,
        title: readString(item, ['title', 'name'], `Banner ${index + 1}`),
        imageUrl,
        actionUrl: readString(item, ['actionUrl', 'link', 'urlLink']),
        isActive: item.isActive !== false && item.active !== false,
        order: readNumber(item, ['order', 'priority']) ?? index,
        createdAt: parseTimestamp(item.createdAt) ?? Date.now(),
      });
    });
  }

  bannersList.sort((a, b) => a.order - b.order);

  const rawAi = isRecord(raw.aiBot) ? raw.aiBot : {};
  const aiBot: AiBotConfig = {
    enabled: rawAi.enabled !== false,
    autoGreetOnLogin: rawAi.autoGreetOnLogin !== false,
    apiBaseUrl: readString(rawAi, ['apiBaseUrl'], DEFAULT_AI_BOT_CONFIG.apiBaseUrl),
    apiKey: readString(rawAi, ['apiKey'], ''),
    model: readString(rawAi, ['model'], DEFAULT_AI_BOT_CONFIG.model),
  };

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
      DEFAULT_APP_CONFIG.voiceCallCoinsPerMin,
    videoCallCoinsPerMin:
      readNumber(raw, ['videoCallCoinsPerMin', 'videoCallRate']) ??
      DEFAULT_APP_CONFIG.videoCallCoinsPerMin,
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
    banners: bannersList,
    aiBot,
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
    'Category',
    'Direction',
    'Amount (Coins)',
    'Reason',
    'Timestamp',
  ];

  const rows = transactions.map((tx) => {
    const user = userMap.get(tx.uid);
    return [
      tx.id,
      tx.uid,
      user?.name ?? 'Unknown User',
      tx.category,
      tx.isDebit ? 'Debit' : 'Credit',
      tx.isDebit ? -tx.amount : tx.amount,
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
