import { useEffect, useMemo, useState } from 'react';
import { Code2, Image as ImageIcon, MessageSquare, Search, Trash2 } from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import type { NormalizedChatThread, NormalizedMessage, RawJsonTarget } from '../../types/honybee';
import { formatRelativeTime, formatTimestamp } from '../../utils/adapters';
import { ConfirmModal } from '../ui/ConfirmModal';
import { UserAvatar } from '../ui/UserAvatar';

interface ChatsModuleProps {
  initialChatId?: string | null;
  onClearInitialChat?: () => void;
  onOpenRawJson: (target: RawJsonTarget) => void;
  onPreviewImage: (img: { url: string; caption?: string }) => void;
}

export function ChatsModule({
  initialChatId,
  onClearInitialChat,
  onOpenRawJson,
  onPreviewImage,
}: ChatsModuleProps) {
  const { chats, userMap, deleteMessage, deleteChatThread } = useFirebaseData();
  const { toast } = useToast();

  const [query, setQuery] = useState('');
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [messageToDelete, setMessageToDelete] = useState<NormalizedMessage | null>(null);
  const [threadToDelete, setThreadToDelete] = useState<NormalizedChatThread | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initialChatId) {
      setSelectedChatId(initialChatId);
      onClearInitialChat?.();
    }
  }, [initialChatId, onClearInitialChat]);

  useEffect(() => {
    if (!selectedChatId && chats.length > 0) {
      setSelectedChatId(chats[0].chatId);
    }
  }, [chats, selectedChatId]);

  const getThreadTitle = (thread: NormalizedChatThread): string => {
    if (thread.participants.length === 0) return thread.chatId;
    return thread.participants
      .map((uid) => userMap.get(uid)?.name || uid.slice(0, 8))
      .join(' & ');
  };

  const filteredChats = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter((thread) => {
      const title = getThreadTitle(thread).toLowerCase();
      return (
        title.includes(q) ||
        thread.chatId.toLowerCase().includes(q) ||
        thread.lastMessage.toLowerCase().includes(q) ||
        thread.participants.some((uid) => uid.toLowerCase().includes(q))
      );
    });
  }, [chats, query, userMap]);

  const activeThread = useMemo(
    () => chats.find((c) => c.chatId === selectedChatId) ?? null,
    [chats, selectedChatId]
  );

  const handleConfirmDeleteMessage = async () => {
    if (!messageToDelete) return;
    setBusy(true);
    try {
      await deleteMessage(messageToDelete.rawPath);
      toast('success', 'Message deleted', `Removed /${messageToDelete.rawPath}`);
      setMessageToDelete(null);
    } catch (err) {
      toast('error', 'Failed to delete message', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteThread = async () => {
    if (!threadToDelete) return;
    setBusy(true);
    try {
      await deleteChatThread(threadToDelete);
      toast('success', 'Chat thread cleared', `Deleted thread ${threadToDelete.chatId}`);
      if (selectedChatId === threadToDelete.chatId) {
        setSelectedChatId(null);
      }
      setThreadToDelete(null);
    } catch (err) {
      toast('error', 'Failed to delete thread', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-100">
          Chats &amp; Media Moderation
        </h2>
        <p className="mt-1 text-sm text-zinc-400">
          Inspect live conversations across <span className="font-mono text-zinc-300">/chats</span>{' '}
          and <span className="font-mono text-zinc-300">/userChats</span>, review Cloudinary photos,
          and remove inappropriate content.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 min-h-[620px]">
        {/* Left Pane: Thread List */}
        <section className="flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216] lg:col-span-4">
          <div className="border-b border-white/[0.06] p-3.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter threads by user or ID..."
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] py-2 pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 divide-y divide-white/[0.05] overflow-y-auto max-h-[580px]">
            {filteredChats.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
                <MessageSquare className="h-7 w-7 text-zinc-600" />
                <p className="mt-3 text-sm font-medium text-zinc-300">No chat threads found</p>
                <p className="mt-1 text-xs text-zinc-500">
                  Conversations appear automatically when users message each other.
                </p>
              </div>
            ) : (
              filteredChats.map((thread) => {
                const isSelected = thread.chatId === selectedChatId;
                const primaryParticipant = thread.participants[0]
                  ? userMap.get(thread.participants[0])
                  : undefined;
                const title = getThreadTitle(thread);

                return (
                  <button
                    key={thread.chatId}
                    type="button"
                    onClick={() => setSelectedChatId(thread.chatId)}
                    className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors ${
                      isSelected ? 'bg-amber-500/10' : 'hover:bg-white/[0.025]'
                    }`}
                  >
                    <UserAvatar
                      src={primaryParticipant?.avatar}
                      name={primaryParticipant?.name || title}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className={`truncate text-sm font-medium ${
                            isSelected ? 'text-amber-300' : 'text-zinc-100'
                          }`}
                        >
                          {title}
                        </p>
                        <span className="shrink-0 font-mono text-[11px] text-zinc-500 tabular-nums">
                          {formatRelativeTime(thread.lastMessageTime)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-zinc-400">
                        {thread.lastMessage || 'No messages'}
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-zinc-600 tabular-nums">
                        {thread.messageCount} msgs · {thread.chatId.slice(0, 18)}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Right Pane: Real-Time Message Viewer */}
        <section className="flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216] lg:col-span-8">
          {!activeThread ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-20 text-center">
              <MessageSquare className="h-9 w-9 text-zinc-600" />
              <p className="mt-3 text-sm font-medium text-zinc-200">Select a conversation thread</p>
              <p className="mt-1 text-xs text-zinc-500">
                Choose a chat from the left list to inspect messages and shared Cloudinary media.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
                <div className="min-w-0">
                  <h3 className="truncate font-display text-base font-semibold text-zinc-100">
                    {getThreadTitle(activeThread)}
                  </h3>
                  <p className="mt-0.5 truncate font-mono text-xs text-zinc-500">
                    /{activeThread.rawPath} · {activeThread.messageCount} messages
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenRawJson({
                        title: `Chat Thread: ${activeThread.chatId}`,
                        path: activeThread.rawPath,
                        data: activeThread.raw,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-amber-400 transition-colors"
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    Raw JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => setThreadToDelete(activeThread)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Thread
                  </button>
                </div>
              </div>

              {/* Messages Stream */}
              <div className="flex-1 space-y-3 overflow-y-auto p-5 max-h-[540px]">
                {activeThread.messages.length === 0 ? (
                  <div className="py-16 text-center text-sm text-zinc-500">
                    No message items stored directly under this thread.
                  </div>
                ) : (
                  activeThread.messages.map((msg) => {
                    const sender = userMap.get(msg.senderId);
                    const senderName = sender?.name || msg.senderId || 'Unknown Sender';
                    return (
                      <div
                        key={msg.rawPath}
                        className="group flex items-start gap-3 rounded-xl border border-white/[0.06] bg-[#09090B]/75 px-4 py-3"
                      >
                        <UserAvatar src={sender?.avatar} name={senderName} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs">
                              <span className="font-medium text-zinc-200">{senderName}</span>
                              <span aria-hidden="true" className="text-zinc-600">
                                ·
                              </span>
                              <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                                {formatTimestamp(msg.timestamp)}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenRawJson({
                                    title: `Message: ${msg.id}`,
                                    path: msg.rawPath,
                                    data: msg.raw,
                                  })
                                }
                                title="Inspect Message JSON"
                                className="rounded-md p-1.5 text-zinc-500 hover:bg-white/[0.06] hover:text-amber-400"
                              >
                                <Code2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setMessageToDelete(msg)}
                                title="Delete Message"
                                className="rounded-md p-1.5 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {msg.text && (
                            <p className="mt-1.5 text-sm text-zinc-200 whitespace-pre-wrap break-words leading-relaxed">
                              {msg.text}
                            </p>
                          )}

                          {msg.imageUrl && (
                            <div className="mt-2.5">
                              <button
                                type="button"
                                onClick={() =>
                                  onPreviewImage({
                                    url: msg.imageUrl,
                                    caption: `${senderName} · ${formatTimestamp(msg.timestamp)}`,
                                  })
                                }
                                className="group/img relative inline-block overflow-hidden rounded-xl border border-white/[0.1] bg-zinc-950"
                              >
                                <img
                                  src={msg.imageUrl}
                                  alt={`Attachment from ${senderName}`}
                                  referrerPolicy="no-referrer"
                                  className="max-h-56 max-w-xs object-cover transition-transform duration-200 group-hover/img:scale-[1.02]"
                                />
                                <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-black/75 px-2 py-0.5 text-[11px] text-zinc-200 backdrop-blur-xs">
                                  <ImageIcon className="h-3 w-3" />
                                  Zoom
                                </span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </section>
      </div>

      <ConfirmModal
        open={Boolean(messageToDelete)}
        title="Delete Message?"
        description="This permanently removes the message from Firebase Realtime Database for both participants."
        confirmLabel="Delete Message"
        tone="danger"
        busy={busy}
        onConfirm={() => void handleConfirmDeleteMessage()}
        onCancel={() => setMessageToDelete(null)}
      />

      <ConfirmModal
        open={Boolean(threadToDelete)}
        title="Delete Entire Chat Thread?"
        description={
          threadToDelete
            ? `This permanently deletes all messages in thread ${threadToDelete.chatId} and clears matching /userChats entries.`
            : ''
        }
        confirmLabel="Delete Thread"
        tone="danger"
        busy={busy}
        onConfirm={() => void handleConfirmDeleteThread()}
        onCancel={() => setThreadToDelete(null)}
      />
    </div>
  );
}
