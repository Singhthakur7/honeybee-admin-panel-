import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FolderKanban, Search } from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import type { RawJsonTarget, RawNodeMap } from '../../types/honybee';
import { isRecord } from '../../utils/adapters';

type NodeName = keyof RawNodeMap;

const SECTION_LIST: Array<{ key: NodeName; label: string }> = [
  { key: 'users', label: 'Users & Profiles' },
  { key: 'chats', label: 'Chat Conversations' },
  { key: 'userChats', label: 'User Chat Index' },
  { key: 'likes', label: 'Likes & Matches' },
  { key: 'transactions', label: 'Wallet Transactions' },
  { key: 'calls', label: 'Active Calls' },
  { key: 'callLogs', label: 'Call Logs' },
  { key: 'callHistory', label: 'Call History' },
  { key: 'appConfig', label: 'App Settings & Rules' },
  { key: 'adminNotifications', label: 'Push Notifications' },
  { key: 'aiPersonas', label: 'AI Companions' },
  { key: 'hostApplications', label: 'Host Applications' },
  { key: 'hostWithdrawals', label: 'Host Withdrawals' },
  { key: 'hostEarnings', label: 'Host Earnings' },
  { key: 'referralEarnings', label: 'Referral Earnings' },
  { key: 'ratings', label: 'User Ratings' },
  { key: 'violations', label: 'Policy Warnings' },
  { key: 'rechargeRequests', label: 'Coin Recharges' },
  { key: 'hostDutyLogs', label: 'Host Duty Logs' },
];

function humanizeFieldName(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatCleanSummary(val: Record<string, unknown>): string {
  const friendlyKeys = ['name', 'title', 'email', 'phone', 'status', 'role', 'coins', 'amountInr', 'reason'];
  const entries = Object.entries(val);
  const prioritized = [
    ...entries.filter(([k]) => friendlyKeys.includes(k)),
    ...entries.filter(([k]) => !friendlyKeys.includes(k)),
  ].filter(([, v]) => typeof v !== 'object' && v !== null && String(v).trim() !== '');

  if (prioritized.length === 0) {
    return `${entries.length} details saved`;
  }

  return prioritized
    .slice(0, 3)
    .map(([k, v]) => `${humanizeFieldName(k)}: ${String(v).slice(0, 48)}`)
    .join(' · ');
}

interface DbExplorerModuleProps {
  onOpenRawJson: (target: RawJsonTarget) => void;
}

export function DbExplorerModule(_props: DbExplorerModuleProps) {
  const { rawNodes, nodeErrors, connected } = useFirebaseData();

  const [selectedNode, setSelectedNode] = useState<NodeName>('users');
  const [searchTerm, setSearchTerm] = useState('');

  const currentData = rawNodes[selectedNode];
  const currentError = nodeErrors[selectedNode];
  const selectedLabel =
    SECTION_LIST.find((item) => item.key === selectedNode)?.label ?? selectedNode;

  const getKeyCount = (val: unknown): number => {
    if (Array.isArray(val)) return val.length;
    if (isRecord(val)) return Object.keys(val).length;
    return val === null || val === undefined ? 0 : 1;
  };

  const summaryRows = useMemo(() => {
    if (!currentData) return [];
    const rows: Array<{ id: string; title: string; summary: string }> = [];

    if (Array.isArray(currentData)) {
      currentData.forEach((item, idx) => {
        if (isRecord(item)) {
          const title =
            typeof item.name === 'string' && item.name.trim()
              ? item.name.trim()
              : typeof item.title === 'string' && item.title.trim()
                ? item.title.trim()
                : `Entry #${idx + 1}`;
          rows.push({ id: `row-${idx}`, title, summary: formatCleanSummary(item) });
        } else {
          rows.push({ id: `row-${idx}`, title: `Entry #${idx + 1}`, summary: String(item) });
        }
      });
    } else if (isRecord(currentData)) {
      let idx = 0;
      for (const [key, val] of Object.entries(currentData)) {
        idx += 1;
        if (isRecord(val)) {
          const title =
            typeof val.name === 'string' && val.name.trim()
              ? val.name.trim()
              : typeof val.title === 'string' && val.title.trim()
                ? val.title.trim()
                : typeof val.userName === 'string' && val.userName.trim()
                  ? val.userName.trim()
                  : `Record #${idx}`;
          rows.push({ id: key, title, summary: formatCleanSummary(val) });
        } else if (Array.isArray(val)) {
          rows.push({
            id: key,
            title: humanizeFieldName(key),
            summary: `${val.length} items`,
          });
        } else {
          rows.push({
            id: key,
            title: humanizeFieldName(key),
            summary: String(val),
          });
        }
      }
    } else {
      rows.push({ id: selectedLabel, title: selectedLabel, summary: String(currentData) });
    }

    const q = searchTerm.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) => r.title.toLowerCase().includes(q) || r.summary.toLowerCase().includes(q)
    );
  }, [currentData, searchTerm, selectedLabel]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            Live Records Summary
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Quick overview of all live sections currently synced with the HoneyBee app.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-400">
          {connected ? (
            <>
              <CheckCircle2 className="h-4 w-4" />
              <span>Live Sync Active</span>
            </>
          ) : (
            <>
              <FolderKanban className="h-4 w-4 text-amber-400" />
              <span className="text-amber-400">Reconnecting...</span>
            </>
          )}
        </div>
      </div>

      {/* Category Switcher */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/[0.08] bg-[#121216] p-2.5">
        {SECTION_LIST.map((item) => {
          const active = selectedNode === item.key;
          const hasErr = Boolean(nodeErrors[item.key]);
          const count = getKeyCount(rawNodes[item.key]);

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setSelectedNode(item.key)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 py-2 text-xs transition-colors whitespace-nowrap ${
                active
                  ? 'bg-amber-500 text-zinc-950 font-semibold'
                  : hasErr
                    ? 'bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                    : 'text-zinc-300 hover:bg-white/[0.05] hover:text-zinc-100'
              }`}
            >
              <span>{item.label}</span>
              <span className="opacity-75 tabular-nums">({hasErr ? '—' : count})</span>
            </button>
          );
        })}
      </div>

      {/* Active Section Summary */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
        <div className="flex flex-col gap-3 border-b border-white/[0.07] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">{selectedLabel}</h3>
            <p className="mt-0.5 text-xs text-zinc-400 tabular-nums">
              {currentError
                ? 'Temporarily unavailable'
                : `${getKeyCount(currentData)} total records`}
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search records..."
              className="min-h-[44px] sm:min-h-[38px] w-full rounded-xl border border-white/[0.08] bg-[#09090B] py-2 pl-10 pr-3.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
            />
          </div>
        </div>

        {currentError ? (
          <div className="flex items-start gap-3 p-6 text-rose-300">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <p className="text-sm font-semibold text-rose-100">
                Unable to load {selectedLabel}
              </p>
              <p className="mt-1 text-xs text-rose-200/80">
                Please check your connection or refresh the page to try again.
              </p>
            </div>
          </div>
        ) : currentData === null || currentData === undefined || summaryRows.length === 0 ? (
          <div className="px-6 py-16 text-center text-sm text-zinc-400">
            No records found in <span className="text-zinc-200">{selectedLabel}</span> yet.
          </div>
        ) : (
          <div className="max-h-[560px] overflow-y-auto divide-y divide-white/[0.06]">
            {summaryRows.map((row) => (
              <div
                key={row.id}
                className="flex flex-col gap-1 px-5 py-3.5 text-xs sm:flex-row sm:items-center sm:justify-between hover:bg-white/[0.02]"
              >
                <span className="font-semibold text-zinc-100">{row.title}</span>
                <span className="text-zinc-400 sm:max-w-2xl sm:text-right break-words">
                  {row.summary}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
