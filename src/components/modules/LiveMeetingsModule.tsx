import { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  Coins,
  Download,
  FileText,
  Radio,
  Search,
  ShieldAlert,
  ShieldCheck,
  StopCircle,
  Timer,
  Users,
  Video,
  VideoOff,
} from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import type {
  LiveMeetingItem,
  LiveStreamItem,
  MeetingBanRecord,
} from '../../types/honybee';
import { exportMeetingAttendanceCsv, formatTimestamp } from '../../utils/adapters';
import { ConfirmModal } from '../ui/ConfirmModal';
import { UserAvatar } from '../ui/UserAvatar';

type SubTab = 'streams' | 'meetings' | 'attendance';
type StatusFilter = 'all' | 'live' | 'scheduled' | 'ended';

interface LiveMeetingsModuleProps {
  onInspectUser?: (uid: string) => void;
}

function formatCountdown(targetMs: number | null, nowMs: number): string {
  if (!targetMs) return 'Scheduled';
  const diff = targetMs - nowMs;
  if (diff <= 0) return 'Starting now';
  const totalSecs = Math.floor(diff / 1000);
  const days = Math.floor(totalSecs / 86400);
  const hours = Math.floor((totalSecs % 86400) / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  if (days > 0) {
    return `Starts in ${days}d ${hours}h ${mins}m`;
  }
  const hh = String(hours).padStart(2, '0');
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hours > 0 ? `Starts in ${hh}:${mm}:${ss}` : `Starts in ${mm}:${ss}`;
}

function formatMinutesLabel(mins: number): string {
  if (!Number.isFinite(mins) || mins <= 0) return '0 min';
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = Math.round(mins % 60);
    return `${h}h ${m}m`;
  }
  return `${Math.round(mins * 10) / 10} min`;
}

export function LiveMeetingsModule({ onInspectUser }: LiveMeetingsModuleProps) {
  const {
    users,
    userMap,
    liveStreams,
    liveMeetings,
    meetingBans,
    meetingAttendance,
    forceEndLiveStream,
    forceEndLiveMeeting,
    unbanFromMeetingOrGlobal,
    addGlobalMeetingBan,
  } = useFirebaseData();
  const { toast } = useToast();

  const [subTab, setSubTab] = useState<SubTab>('streams');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Attendance filters
  const [selectedMeetingId, setSelectedMeetingId] = useState<string>('all');
  const [attendanceQuery, setAttendanceQuery] = useState('');

  // Global ban form
  const [banSearchUid, setBanSearchUid] = useState('');
  const [banReason, setBanReason] = useState('');
  const [banSubmitting, setBanSubmitting] = useState(false);

  // Confirm modals
  const [streamToEnd, setStreamToEnd] = useState<LiveStreamItem | null>(null);
  const [meetingToEnd, setMeetingToEnd] = useState<LiveMeetingItem | null>(null);
  const [banToLift, setBanToLift] = useState<MeetingBanRecord | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Live 1-second ticker for Go-Live Countdowns
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const activeStreamsCount = useMemo(
    () => liveStreams.filter((s) => s.status === 'live').length,
    [liveStreams]
  );
  const activeMeetingsCount = useMemo(
    () => liveMeetings.filter((m) => m.status === 'live').length,
    [liveMeetings]
  );
  const scheduledTotalCount = useMemo(
    () =>
      liveStreams.filter((s) => s.status === 'scheduled').length +
      liveMeetings.filter((m) => m.status === 'scheduled').length,
    [liveStreams, liveMeetings]
  );

  const filteredStreams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return liveStreams.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      const resolvedHost = userMap.get(s.hostUid)?.name.toLowerCase() ?? '';
      return (
        s.title.toLowerCase().includes(q) ||
        s.agenda.toLowerCase().includes(q) ||
        s.hostName.toLowerCase().includes(q) ||
        resolvedHost.includes(q) ||
        s.hostUid.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q)
      );
    });
  }, [liveStreams, searchQuery, statusFilter, userMap]);

  const filteredMeetings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return liveMeetings.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (!q) return true;
      const resolvedHost = userMap.get(m.hostUid)?.name.toLowerCase() ?? '';
      return (
        m.title.toLowerCase().includes(q) ||
        m.agenda.toLowerCase().includes(q) ||
        m.hostName.toLowerCase().includes(q) ||
        resolvedHost.includes(q) ||
        m.hostUid.toLowerCase().includes(q) ||
        m.pdfTitle.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q)
      );
    });
  }, [liveMeetings, searchQuery, statusFilter, userMap]);

  const filteredBans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return meetingBans;
    return meetingBans.filter((b) => {
      const resolvedUser = userMap.get(b.uid)?.name.toLowerCase() ?? '';
      return (
        b.uid.toLowerCase().includes(q) ||
        b.userName.toLowerCase().includes(q) ||
        resolvedUser.includes(q) ||
        b.meetingTitle.toLowerCase().includes(q) ||
        b.reason.toLowerCase().includes(q)
      );
    });
  }, [meetingBans, searchQuery, userMap]);

  const attendanceMeetingOptions = useMemo(() => {
    const map = new Map<string, string>();
    liveMeetings.forEach((m) => map.set(m.id, m.title));
    meetingAttendance.forEach((a) => {
      if (!map.has(a.meetingId)) {
        map.set(a.meetingId, a.meetingTitle || a.meetingId);
      }
    });
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }));
  }, [liveMeetings, meetingAttendance]);

  const filteredAttendance = useMemo(() => {
    const q = attendanceQuery.trim().toLowerCase();
    return meetingAttendance.filter((rec) => {
      if (selectedMeetingId !== 'all' && rec.meetingId !== selectedMeetingId) return false;
      if (!q) return true;
      const resolvedName = userMap.get(rec.uid)?.name.toLowerCase() ?? '';
      return (
        rec.userName.toLowerCase().includes(q) ||
        resolvedName.includes(q) ||
        rec.uid.toLowerCase().includes(q) ||
        rec.meetingTitle.toLowerCase().includes(q) ||
        rec.hostName.toLowerCase().includes(q)
      );
    });
  }, [attendanceQuery, meetingAttendance, selectedMeetingId, userMap]);

  const attendanceTotals = useMemo(() => {
    let totalMinutes = 0;
    let totalCoins = 0;
    let activeNow = 0;
    filteredAttendance.forEach((r) => {
      totalMinutes += r.totalActiveMinutes;
      totalCoins += r.coinsEarned;
      if (!r.leaveTime) activeNow += 1;
    });
    return {
      sessions: filteredAttendance.length,
      totalMinutes: Math.round(totalMinutes * 10) / 10,
      totalCoins,
      activeNow,
    };
  }, [filteredAttendance]);

  const handleForceEndStream = async () => {
    if (!streamToEnd) return;
    setActionBusy(true);
    try {
      await forceEndLiveStream(streamToEnd);
      toast('success', 'Live stream ended', `"${streamToEnd.title}" has been terminated immediately.`);
      setStreamToEnd(null);
    } catch {
      toast('error', 'Failed to end stream', 'Please check your connection and try again.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleForceEndMeeting = async () => {
    if (!meetingToEnd) return;
    setActionBusy(true);
    try {
      await forceEndLiveMeeting(meetingToEnd);
      toast('success', '2-Way meeting ended', `"${meetingToEnd.title}" has been terminated immediately.`);
      setMeetingToEnd(null);
    } catch {
      toast('error', 'Failed to end meeting', 'Please check your connection and try again.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleUnban = async () => {
    if (!banToLift) return;
    setActionBusy(true);
    try {
      await unbanFromMeetingOrGlobal(banToLift);
      const label = banToLift.userName || userMap.get(banToLift.uid)?.name || banToLift.uid;
      toast('success', 'Ban lifted', `${label} can now rejoin live sessions.`);
      setBanToLift(null);
    } catch {
      toast('error', 'Could not remove ban', 'Please try again.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleAddGlobalBan = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawInput = banSearchUid.trim();
    if (!rawInput) {
      toast('error', 'User required', 'Enter a User UID or pick a user to ban from Live & Meetings.');
      return;
    }

    // Allow matching either exact UID or email/name
    const lowered = rawInput.toLowerCase();
    const matched =
      userMap.get(rawInput) ??
      users.find(
        (u) =>
          u.uid.toLowerCase() === lowered ||
          u.email.toLowerCase() === lowered ||
          u.name.toLowerCase() === lowered
      );

    const targetUid = matched?.uid ?? rawInput;
    const targetName = matched?.name ?? rawInput;

    setBanSubmitting(true);
    try {
      await addGlobalMeetingBan({
        uid: targetUid,
        userName: targetName,
        reason: banReason.trim() || 'Banned from Live & Meetings by Admin',
      });
      toast('success', 'Global meeting ban added', `${targetName} has been blocked from all live sessions.`);
      setBanSearchUid('');
      setBanReason('');
    } catch {
      toast('error', 'Failed to add ban', 'Could not update meeting ban list.');
    } finally {
      setBanSubmitting(false);
    }
  };

  const renderStatusBadge = (
    status: 'live' | 'scheduled' | 'ended',
    forceEndedByAdmin: boolean
  ) => {
    if (status === 'live') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300 whitespace-nowrap">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
          Live Now
        </span>
      );
    }
    if (status === 'scheduled') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300 whitespace-nowrap">
          <CalendarClock className="h-3.5 w-3.5" />
          Scheduled
        </span>
      );
    }
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${
          forceEndedByAdmin
            ? 'border-rose-500/30 bg-rose-500/15 text-rose-300'
            : 'border-white/[0.1] bg-zinc-800/80 text-zinc-400'
        }`}
      >
        {forceEndedByAdmin ? 'Force Ended' : 'Ended'}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Top KPI Strip */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            Live &amp; Meetings Control Center
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Monitor 1-way Live broadcasts, oversee 2-way Live Meetings, manage meeting bans, and export attendance logs.
          </p>
        </div>

        {/* Sub-Tab Switcher */}
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.08] bg-[#121216] p-1 self-start lg:self-auto">
          {(
            [
              {
                key: 'streams',
                label: 'Live Streams (1-Way)',
                count: liveStreams.length,
                icon: Radio,
              },
              {
                key: 'meetings',
                label: 'Live Meetings (2-Way)',
                count: liveMeetings.length,
                icon: Video,
              },
              {
                key: 'attendance',
                label: 'Attendance Reports',
                count: meetingAttendance.length,
                icon: Users,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSubTab(tab.key)}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-amber-500 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                    active ? 'bg-black/15 text-zinc-950' : 'bg-white/[0.06] text-zinc-400'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
            <span>Active 1-Way Lives</span>
            <Radio className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-zinc-100 tabular-nums">
            {activeStreamsCount}
          </p>
          <p className="mt-0.5 text-xs text-zinc-500 tabular-nums">
            {liveStreams.length} total logged
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
            <span>Active 2-Way Meetings</span>
            <Video className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-zinc-100 tabular-nums">
            {activeMeetingsCount}
          </p>
          <p className="mt-0.5 text-xs text-zinc-500 tabular-nums">
            {liveMeetings.length} total logged
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
            <span>Scheduled Upcoming</span>
            <Timer className="h-4 w-4 text-sky-400" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-zinc-100 tabular-nums">
            {scheduledTotalCount}
          </p>
          <p className="mt-0.5 text-xs text-zinc-500">Live countdown synced</p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
            <span>Meeting &amp; Global Bans</span>
            <Ban className="h-4 w-4 text-rose-400" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-zinc-100 tabular-nums">
            {meetingBans.length}
          </p>
          <p className="mt-0.5 text-xs text-zinc-500">Active restrictions</p>
        </div>
      </div>

      {/* Search & Status Toolbar for Streams / Meetings tabs */}
      {(subTab === 'streams' || subTab === 'meetings') && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                subTab === 'streams'
                  ? 'Search host, topic, or stream ID...'
                  : 'Search host, topic, PDF, or banned UID...'
              }
              className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#121216] py-2 pl-10 pr-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.08] bg-[#121216] p-1 self-start sm:self-auto">
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'live', label: 'Live Now' },
                { key: 'scheduled', label: 'Scheduled' },
                { key: 'ended', label: 'Ended' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setStatusFilter(opt.key)}
                className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === opt.key
                    ? 'bg-amber-500 text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* TAB 1: LIVE STREAMS (1-WAY) */}
      {subTab === 'streams' && (
        <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
          {filteredStreams.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.08] bg-zinc-900 text-zinc-500">
                <Radio className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-base font-semibold text-zinc-100">
                {liveStreams.length === 0
                  ? 'No 1-Way Live Broadcasts Yet'
                  : 'No Streams Match This Filter'}
              </h3>
              <p className="mt-1.5 max-w-md text-sm text-zinc-400">
                {liveStreams.length === 0
                  ? 'When hosts schedule or go live in 1-way broadcasts, they will sync here in real time.'
                  : 'Try adjusting your search or status filter.'}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Cards (< 768px) */}
              <div className="divide-y divide-white/[0.06] md:hidden">
                {filteredStreams.map((stream) => {
                  const hostUser = stream.hostUid ? userMap.get(stream.hostUid) : undefined;
                  const hostDisplay = hostUser?.name || stream.hostName;
                  return (
                    <div key={stream.rawPath} className="space-y-3 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar src={hostUser?.avatar} name={hostDisplay} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-zinc-100">
                              {stream.title}
                            </p>
                            {onInspectUser && stream.hostUid && hostUser ? (
                              <button
                                type="button"
                                onClick={() => onInspectUser(stream.hostUid)}
                                className="truncate text-xs text-amber-400 hover:underline"
                              >
                                Host: {hostDisplay}
                              </button>
                            ) : (
                              <p className="truncate text-xs text-zinc-400">Host: {hostDisplay}</p>
                            )}
                          </div>
                        </div>
                        {renderStatusBadge(stream.status, stream.forceEndedByAdmin)}
                      </div>

                      {stream.agenda && (
                        <p className="text-xs text-zinc-400 line-clamp-2">{stream.agenda}</p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400 tabular-nums">
                        <span>
                          {stream.status === 'scheduled'
                            ? formatCountdown(stream.scheduledAt, nowMs)
                            : stream.status === 'ended'
                              ? `Ended ${formatTimestamp(stream.endedAt)}`
                              : `Started ${formatTimestamp(stream.startedAt)}`}
                        </span>
                        <span className="font-mono text-zinc-200">
                          {stream.viewerCount.toLocaleString()} viewers
                        </span>
                      </div>

                      {stream.status !== 'ended' && (
                        <button
                          type="button"
                          onClick={() => setStreamToEnd(stream)}
                          className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/22 transition-colors whitespace-nowrap"
                        >
                          <StopCircle className="h-4 w-4" />
                          Force End Stream
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table (>= 768px) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/[0.08] bg-white/[0.02] text-xs font-medium text-zinc-400">
                    <tr>
                      <th className="px-5 py-3.5">Host</th>
                      <th className="px-5 py-3.5">Topic &amp; Agenda</th>
                      <th className="px-5 py-3.5">Schedule / Countdown</th>
                      <th className="px-5 py-3.5">Viewers</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5 text-right">Control</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {filteredStreams.map((stream) => {
                      const hostUser = stream.hostUid ? userMap.get(stream.hostUid) : undefined;
                      const hostDisplay = hostUser?.name || stream.hostName;
                      return (
                        <tr
                          key={stream.rawPath}
                          className="hover:bg-white/[0.02] transition-colors"
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <UserAvatar src={hostUser?.avatar} name={hostDisplay} size="sm" />
                              <div className="min-w-0">
                                {onInspectUser && stream.hostUid && hostUser ? (
                                  <button
                                    type="button"
                                    onClick={() => onInspectUser(stream.hostUid)}
                                    className="truncate font-semibold text-zinc-100 hover:text-amber-400 transition-colors"
                                  >
                                    {hostDisplay}
                                  </button>
                                ) : (
                                  <p className="truncate font-semibold text-zinc-100">
                                    {hostDisplay}
                                  </p>
                                )}
                                {stream.hostUid && (
                                  <p className="truncate font-mono text-[11px] text-zinc-500">
                                    {stream.hostUid}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-3.5 max-w-xs">
                            <p className="truncate font-medium text-zinc-100">{stream.title}</p>
                            {stream.agenda && (
                              <p className="truncate text-xs text-zinc-400 mt-0.5">
                                {stream.agenda}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-3.5 text-xs text-zinc-300 tabular-nums whitespace-nowrap">
                            {stream.status === 'scheduled' ? (
                              <div>
                                <p className="font-semibold text-amber-300">
                                  {formatCountdown(stream.scheduledAt, nowMs)}
                                </p>
                                <p className="text-[11px] text-zinc-500">
                                  {formatTimestamp(stream.scheduledAt)}
                                </p>
                              </div>
                            ) : stream.status === 'ended' ? (
                              <div>
                                <p className="text-zinc-400">Ended</p>
                                <p className="text-[11px] text-zinc-500">
                                  {formatTimestamp(stream.endedAt ?? stream.startedAt)}
                                </p>
                              </div>
                            ) : (
                              <div>
                                <p className="text-emerald-300">Broadcasting</p>
                                <p className="text-[11px] text-zinc-500">
                                  Since {formatTimestamp(stream.startedAt)}
                                </p>
                              </div>
                            )}
                          </td>
                          <td className="px-5 py-3.5 font-mono text-sm font-semibold text-zinc-100 tabular-nums">
                            {stream.viewerCount.toLocaleString()}
                          </td>
                          <td className="px-5 py-3.5">
                            {renderStatusBadge(stream.status, stream.forceEndedByAdmin)}
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            {stream.status !== 'ended' ? (
                              <button
                                type="button"
                                onClick={() => setStreamToEnd(stream)}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/22 transition-colors whitespace-nowrap"
                              >
                                <StopCircle className="h-3.5 w-3.5" />
                                Force End Stream
                              </button>
                            ) : (
                              <span className="text-xs text-zinc-500">Closed</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {/* TAB 2: LIVE MEETINGS (2-WAY) & BAN MANAGER */}
      {subTab === 'meetings' && (
        <div className="space-y-6">
          {/* 2-Way Meetings Oversight */}
          <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
              <div>
                <h3 className="font-display text-base font-semibold text-zinc-100">
                  2-Way Interactive Meetings
                </h3>
                <p className="text-xs text-zinc-400">
                  Inspect waiting room queues, live PDF presentations, participant counts, and terminate meetings immediately.
                </p>
              </div>
            </div>

            {filteredMeetings.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.08] bg-zinc-900 text-zinc-500">
                  <VideoOff className="h-5 w-5" />
                </div>
                <h4 className="mt-4 font-display text-base font-semibold text-zinc-100">
                  {liveMeetings.length === 0
                    ? 'No 2-Way Meetings Recorded Yet'
                    : 'No Meetings Match This Filter'}
                </h4>
                <p className="mt-1.5 max-w-md text-sm text-zinc-400">
                  {liveMeetings.length === 0
                    ? 'Active and scheduled 2-way meetings will appear here automatically.'
                    : 'Try clearing your search query or changing the status filter.'}
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Cards (< 768px) */}
                <div className="divide-y divide-white/[0.06] md:hidden">
                  {filteredMeetings.map((m) => {
                    const hostUser = m.hostUid ? userMap.get(m.hostUid) : undefined;
                    const hostDisplay = hostUser?.name || m.hostName;
                    return (
                      <div key={m.rawPath} className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <UserAvatar src={hostUser?.avatar} name={hostDisplay} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-zinc-100">
                                {m.title}
                              </p>
                              <p className="truncate text-xs text-zinc-400">Host: {hostDisplay}</p>
                            </div>
                          </div>
                          {renderStatusBadge(m.status, m.forceEndedByAdmin)}
                        </div>

                        {m.agenda && (
                          <p className="text-xs text-zinc-400 line-clamp-2">{m.agenda}</p>
                        )}

                        <div className="flex flex-wrap gap-2 text-xs">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium ${
                              m.waitingRoomEnabled
                                ? 'bg-amber-500/15 text-amber-300'
                                : 'bg-white/[0.05] text-zinc-400'
                            }`}
                          >
                            {m.waitingRoomEnabled
                              ? `Waiting Room: ${m.waitingCount} waiting`
                              : 'Direct Entry'}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-md bg-white/[0.05] px-2 py-0.5 text-zinc-200 tabular-nums">
                            <Users className="h-3 w-3 text-zinc-400" />
                            {m.activeParticipantCount} active
                          </span>
                          {m.pdfPresentationActive && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-2 py-0.5 text-sky-300">
                              <FileText className="h-3 w-3" />
                              PDF: {m.pdfTitle || 'Presenting'}
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-zinc-400 tabular-nums">
                          {m.status === 'scheduled'
                            ? formatCountdown(m.scheduledAt, nowMs)
                            : m.status === 'ended'
                              ? `Ended ${formatTimestamp(m.endedAt)}`
                              : `Started ${formatTimestamp(m.startedAt)}`}
                        </p>

                        {m.status !== 'ended' && (
                          <button
                            type="button"
                            onClick={() => setMeetingToEnd(m)}
                            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/22 transition-colors whitespace-nowrap"
                          >
                            <StopCircle className="h-4 w-4" />
                            Force End Meeting
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table (>= 768px) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-white/[0.08] bg-white/[0.02] text-xs font-medium text-zinc-400">
                      <tr>
                        <th className="px-5 py-3.5">Host</th>
                        <th className="px-5 py-3.5">Meeting Topic &amp; Agenda</th>
                        <th className="px-5 py-3.5">Waiting Room &amp; PDF</th>
                        <th className="px-5 py-3.5">Participants</th>
                        <th className="px-5 py-3.5">Schedule / Countdown</th>
                        <th className="px-5 py-3.5">Status</th>
                        <th className="px-5 py-3.5 text-right">Control</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {filteredMeetings.map((m) => {
                        const hostUser = m.hostUid ? userMap.get(m.hostUid) : undefined;
                        const hostDisplay = hostUser?.name || m.hostName;
                        return (
                          <tr key={m.rawPath} className="hover:bg-white/[0.02] transition-colors">
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <UserAvatar src={hostUser?.avatar} name={hostDisplay} size="sm" />
                                <div className="min-w-0">
                                  {onInspectUser && m.hostUid && hostUser ? (
                                    <button
                                      type="button"
                                      onClick={() => onInspectUser(m.hostUid)}
                                      className="truncate font-semibold text-zinc-100 hover:text-amber-400 transition-colors"
                                    >
                                      {hostDisplay}
                                    </button>
                                  ) : (
                                    <p className="truncate font-semibold text-zinc-100">
                                      {hostDisplay}
                                    </p>
                                  )}
                                  {m.hostUid && (
                                    <p className="truncate font-mono text-[11px] text-zinc-500">
                                      {m.hostUid}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-5 py-3.5 max-w-xs">
                              <p className="truncate font-medium text-zinc-100">{m.title}</p>
                              {m.agenda && (
                                <p className="truncate text-xs text-zinc-400 mt-0.5">
                                  {m.agenda}
                                </p>
                              )}
                            </td>
                            <td className="px-5 py-3.5">
                              <div className="flex flex-col items-start gap-1 text-xs">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium ${
                                    m.waitingRoomEnabled
                                      ? 'bg-amber-500/15 text-amber-300'
                                      : 'bg-white/[0.05] text-zinc-400'
                                  }`}
                                >
                                  {m.waitingRoomEnabled
                                    ? `Waiting Room · ${m.waitingCount} waiting`
                                    : 'Open Entry'}
                                </span>
                                {m.pdfPresentationActive ? (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-2 py-0.5 text-sky-300">
                                    <FileText className="h-3 w-3" />
                                    {m.pdfTitle || 'PDF Presenting'}
                                  </span>
                                ) : (
                                  <span className="text-[11px] text-zinc-500">No PDF active</span>
                                )}
                              </div>
                            </td>
                            <td className="px-5 py-3.5 font-mono text-sm font-semibold text-zinc-100 tabular-nums">
                              {m.activeParticipantCount.toLocaleString()}
                            </td>
                            <td className="px-5 py-3.5 text-xs text-zinc-300 tabular-nums whitespace-nowrap">
                              {m.status === 'scheduled' ? (
                                <div>
                                  <p className="font-semibold text-amber-300">
                                    {formatCountdown(m.scheduledAt, nowMs)}
                                  </p>
                                  <p className="text-[11px] text-zinc-500">
                                    {formatTimestamp(m.scheduledAt)}
                                  </p>
                                </div>
                              ) : m.status === 'ended' ? (
                                <div>
                                  <p className="text-zinc-400">Ended</p>
                                  <p className="text-[11px] text-zinc-500">
                                    {formatTimestamp(m.endedAt ?? m.startedAt)}
                                  </p>
                                </div>
                              ) : (
                                <div>
                                  <p className="text-emerald-300">In Progress</p>
                                  <p className="text-[11px] text-zinc-500">
                                    Since {formatTimestamp(m.startedAt)}
                                  </p>
                                </div>
                              )}
                            </td>
                            <td className="px-5 py-3.5">
                              {renderStatusBadge(m.status, m.forceEndedByAdmin)}
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              {m.status !== 'ended' ? (
                                <button
                                  type="button"
                                  onClick={() => setMeetingToEnd(m)}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/22 transition-colors whitespace-nowrap"
                                >
                                  <StopCircle className="h-3.5 w-3.5" />
                                  Force End Meeting
                                </button>
                              ) : (
                                <span className="text-xs text-zinc-500">Closed</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          {/* Global / Meeting Ban List Manager */}
          <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
            <div className="flex flex-col gap-4 border-b border-white/[0.08] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h3 className="flex items-center gap-2 font-display text-base font-semibold text-zinc-100">
                  <ShieldAlert className="h-4 w-4 text-rose-400" />
                  Global &amp; Meeting Ban List
                </h3>
                <p className="mt-0.5 text-xs text-zinc-400">
                  View users restricted from live meetings or issue a global meeting ban, and unban users in 1 click.
                </p>
              </div>

              <form
                onSubmit={handleAddGlobalBan}
                className="flex flex-col gap-2 sm:flex-row sm:items-center"
              >
                <input
                  type="text"
                  value={banSearchUid}
                  onChange={(e) => setBanSearchUid(e.target.value)}
                  placeholder="User UID, email, or name..."
                  className="min-h-[40px] rounded-xl border border-white/[0.08] bg-[#0D0D11] px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none sm:w-52"
                />
                <input
                  type="text"
                  value={banReason}
                  onChange={(e) => setBanReason(e.target.value)}
                  placeholder="Ban reason (optional)"
                  className="min-h-[40px] rounded-xl border border-white/[0.08] bg-[#0D0D11] px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none sm:w-48"
                />
                <button
                  type="submit"
                  disabled={banSubmitting}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  <Ban className="h-3.5 w-3.5" />
                  {banSubmitting ? 'Banning...' : 'Ban from Meetings'}
                </button>
              </form>
            </div>

            {filteredBans.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-400/70" />
                <p className="mt-3 text-sm font-semibold text-zinc-200">
                  {meetingBans.length === 0
                    ? 'No Active Meeting Bans'
                    : 'No Bans Match Your Search'}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Users banned from specific 2-way meetings or globally restricted will appear here.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {filteredBans.map((ban) => {
                  const targetUser = ban.uid ? userMap.get(ban.uid) : undefined;
                  const resolvedName = ban.userName || targetUser?.name || ban.uid;
                  return (
                    <div
                      key={ban.rawPath}
                      className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <UserAvatar src={targetUser?.avatar} name={resolvedName} size="sm" />
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {onInspectUser && targetUser ? (
                              <button
                                type="button"
                                onClick={() => onInspectUser(ban.uid)}
                                className="truncate text-sm font-semibold text-zinc-100 hover:text-amber-400 transition-colors"
                              >
                                {resolvedName}
                              </button>
                            ) : (
                              <span className="truncate text-sm font-semibold text-zinc-100">
                                {resolvedName}
                              </span>
                            )}
                            <span
                              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                ban.scope === 'global'
                                  ? 'bg-rose-500/15 text-rose-300'
                                  : 'bg-amber-500/15 text-amber-300'
                              }`}
                            >
                              {ban.scope === 'global' ? 'Global Ban' : 'Meeting Ban'}
                            </span>
                            {ban.scope === 'meeting' && ban.meetingTitle && (
                              <span className="truncate text-xs text-zinc-400">
                                · {ban.meetingTitle}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-400">
                            Reason: <span className="text-zinc-200">{ban.reason}</span> · UID:{' '}
                            <span className="font-mono text-zinc-500">{ban.uid}</span> ·{' '}
                            <span className="tabular-nums">{formatTimestamp(ban.bannedAt)}</span>
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setBanToLift(ban)}
                        className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/22 transition-colors whitespace-nowrap self-start sm:self-center"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Unban User
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: ATTENDANCE REPORTS */}
      {subTab === 'attendance' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center flex-1">
              <div className="relative w-full sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={attendanceQuery}
                  onChange={(e) => setAttendanceQuery(e.target.value)}
                  placeholder="Search participant or meeting..."
                  className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#121216] py-2 pl-10 pr-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
                />
              </div>

              <select
                value={selectedMeetingId}
                onChange={(e) => setSelectedMeetingId(e.target.value)}
                aria-label="Filter by meeting"
                className="min-h-[44px] rounded-xl border border-white/[0.08] bg-[#121216] px-3.5 py-2 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none sm:max-w-xs"
              >
                <option value="all">All Meetings ({attendanceMeetingOptions.length})</option>
                {attendanceMeetingOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-4 rounded-xl border border-white/[0.08] bg-[#121216] px-4 py-2 text-xs text-zinc-300 tabular-nums">
                <span>
                  <strong className="text-zinc-100">{attendanceTotals.sessions}</strong> logs
                </span>
                <span className="text-zinc-600">·</span>
                <span>
                  <strong className="text-zinc-100">
                    {formatMinutesLabel(attendanceTotals.totalMinutes)}
                  </strong>{' '}
                  active
                </span>
                <span className="text-zinc-600">·</span>
                <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                  <Coins className="h-3.5 w-3.5" />
                  {attendanceTotals.totalCoins.toLocaleString()} coins
                </span>
              </div>

              <button
                type="button"
                disabled={filteredAttendance.length === 0}
                onClick={() => {
                  exportMeetingAttendanceCsv(filteredAttendance, userMap);
                  toast(
                    'success',
                    'CSV exported',
                    `Downloaded ${filteredAttendance.length} attendance records.`
                  );
                }}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-45 transition-colors whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                Export CSV
              </button>
            </div>
          </div>

          <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
            {filteredAttendance.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.08] bg-zinc-900 text-zinc-500">
                  <Users className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-display text-base font-semibold text-zinc-100">
                  {meetingAttendance.length === 0
                    ? 'No Attendance Logs Recorded Yet'
                    : 'No Attendance Records Match Filter'}
                </h3>
                <p className="mt-1.5 max-w-md text-sm text-zinc-400">
                  {meetingAttendance.length === 0
                    ? 'Participant join/leave times, active minutes, and coins earned in 2-way meetings will appear here automatically.'
                    : 'Try selecting a different meeting or clearing the search bar.'}
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Stacked Cards (< 768px) */}
                <div className="divide-y divide-white/[0.06] md:hidden">
                  {filteredAttendance.map((rec) => {
                    const user = rec.uid ? userMap.get(rec.uid) : undefined;
                    const userName = rec.userName || user?.name || rec.uid || 'Participant';
                    return (
                      <div key={`${rec.id}-${rec.rawPath}`} className="space-y-2.5 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <UserAvatar src={user?.avatar} name={userName} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-zinc-100">
                                {userName}
                              </p>
                              <p className="truncate text-xs text-zinc-400">{rec.meetingTitle}</p>
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-amber-300 tabular-nums shrink-0">
                            <Coins className="h-3 w-3" />
                            {rec.coinsEarned.toLocaleString()}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs text-zinc-400 tabular-nums">
                          <div>
                            <span className="text-zinc-500">Joined:</span>{' '}
                            {formatTimestamp(rec.joinTime)}
                          </div>
                          <div>
                            <span className="text-zinc-500">Left:</span>{' '}
                            {rec.leaveTime ? (
                              formatTimestamp(rec.leaveTime)
                            ) : (
                              <span className="font-semibold text-emerald-300">Still Active</span>
                            )}
                          </div>
                        </div>

                        <p className="text-xs font-medium text-zinc-200 tabular-nums">
                          Active Duration: {formatMinutesLabel(rec.totalActiveMinutes)}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table (>= 768px) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-white/[0.08] bg-white/[0.02] text-xs font-medium text-zinc-400">
                      <tr>
                        <th className="px-5 py-3.5">User Name</th>
                        <th className="px-5 py-3.5">Meeting &amp; Host</th>
                        <th className="px-5 py-3.5">Join Time</th>
                        <th className="px-5 py-3.5">Leave Time</th>
                        <th className="px-5 py-3.5">Total Active Minutes</th>
                        <th className="px-5 py-3.5 text-right">Coins Earned</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {filteredAttendance.map((rec) => {
                        const user = rec.uid ? userMap.get(rec.uid) : undefined;
                        const userName = rec.userName || user?.name || rec.uid || 'Participant';
                        return (
                          <tr
                            key={`${rec.id}-${rec.rawPath}`}
                            className="hover:bg-white/[0.02] transition-colors"
                          >
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <UserAvatar src={user?.avatar} name={userName} size="sm" />
                                <div className="min-w-0">
                                  {onInspectUser && user ? (
                                    <button
                                      type="button"
                                      onClick={() => onInspectUser(rec.uid)}
                                      className="truncate font-semibold text-zinc-100 hover:text-amber-400 transition-colors"
                                    >
                                      {userName}
                                    </button>
                                  ) : (
                                    <p className="truncate font-semibold text-zinc-100">
                                      {userName}
                                    </p>
                                  )}
                                  {rec.uid && (
                                    <p className="truncate font-mono text-[11px] text-zinc-500">
                                      {rec.uid}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-5 py-3.5 max-w-xs">
                              <p className="truncate font-medium text-zinc-100">
                                {rec.meetingTitle}
                              </p>
                              {rec.hostName && (
                                <p className="truncate text-xs text-zinc-400">
                                  Host: {rec.hostName}
                                </p>
                              )}
                            </td>
                            <td className="px-5 py-3.5 text-xs text-zinc-300 tabular-nums whitespace-nowrap">
                              {formatTimestamp(rec.joinTime)}
                            </td>
                            <td className="px-5 py-3.5 text-xs tabular-nums whitespace-nowrap">
                              {rec.leaveTime ? (
                                <span className="text-zinc-300">
                                  {formatTimestamp(rec.leaveTime)}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-300">
                                  Still Active
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-3.5 font-mono text-sm font-medium text-zinc-100 tabular-nums">
                              {formatMinutesLabel(rec.totalActiveMinutes)}
                            </td>
                            <td className="px-5 py-3.5 text-right font-mono text-sm font-semibold text-amber-300 tabular-nums">
                              +{rec.coinsEarned.toLocaleString()}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* Confirm Force End 1-Way Stream */}
      <ConfirmModal
        open={Boolean(streamToEnd)}
        title="Force End Live Stream?"
        description={
          streamToEnd
            ? `This will immediately terminate "${streamToEnd.title}" by ${streamToEnd.hostName} and disconnect all viewers in real time.`
            : ''
        }
        confirmLabel="Force End Stream"
        tone="danger"
        busy={actionBusy}
        onConfirm={() => void handleForceEndStream()}
        onCancel={() => setStreamToEnd(null)}
      />

      {/* Confirm Force End 2-Way Meeting */}
      <ConfirmModal
        open={Boolean(meetingToEnd)}
        title="Force End 2-Way Meeting?"
        description={
          meetingToEnd
            ? `This will immediately close "${meetingToEnd.title}" (${meetingToEnd.activeParticipantCount} active participants) and end the session in the app.`
            : ''
        }
        confirmLabel="Force End Meeting"
        tone="danger"
        busy={actionBusy}
        onConfirm={() => void handleForceEndMeeting()}
        onCancel={() => setMeetingToEnd(null)}
      />

      {/* Confirm Unban User */}
      <ConfirmModal
        open={Boolean(banToLift)}
        title="Remove Meeting Ban?"
        description={
          banToLift
            ? `Unban ${banToLift.userName || userMap.get(banToLift.uid)?.name || banToLift.uid} so they can participate in live sessions again?`
            : ''
        }
        confirmLabel="Unban User"
        tone="amber"
        busy={actionBusy}
        onConfirm={() => void handleUnban()}
        onCancel={() => setBanToLift(null)}
      />
    </div>
  );
}
