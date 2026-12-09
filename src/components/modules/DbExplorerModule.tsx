import { useMemo, useState } from 'react';
import { AlertTriangle, Database, Search } from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import type { RawJsonTarget, RawNodeMap } from '../../types/honybee';
import { isRecord } from '../../utils/adapters';

type NodeName = keyof RawNodeMap;

const EXPLORER_NODES: Array<{ key: NodeName; label: string }> = [
  { key: 'users', label: 'Users & Profiles' },
  { key: 'chats', label: 'Chat Conversations' },
  { key: 'userChats', label: 'User Chat Index' },
  { key: 'likes', label: 'Likes & Matches' },
  { key: 'transactions', label: 'Wallet Transactions' },
  { key: 'calls', label: 'Active Calls' },
  { key: 'callLogs', label: 'Call Logs' },
  { key: 'callHistory', label: 'Call History' },
  { key: 'appConfig', label: 'App Settings & Rules' },
  { key: 'adminNotifications', label: 'Push Notification History' },
  { key: 'aiPersonas', label: 'AI Companion Profiles' },
  { key: 'hostApplications', label: 'Host Applications' },
  { key: 'hostWithdrawals', label: 'Host Withdrawals' },
  { key: 'hostEarnings', label: 'Host Earnings' },
  { key: 'referralEarnings', label: 'Referral Earnings' },
  { key: 'ratings', label: 'User Ratings & Reviews' },
  { key: 'violations', label: 'Policy Warnings' },
  { key: 'rechargeRequests', label: 'Coin Recharge Requests' },
  { key: 'hostDutyLogs', label: 'Host Duty Logs' },
];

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
    EXPLORER_NODES.find((item) => item.key === selectedNode)?.label ?? selectedNode;

  const getKeyCount = (val: unknown): number => {
    if (Array.isArray(val)) return val.length;
    if (isRecord(val)) return Object.keys(val).length;
    return val === null || val === undefined ? 0 : 1;
  };

  const summaryRows = useMemo(() => {
    if (!currentData) return [];
    const rows: Array<{ id: string; summary: string }> = [];

    if (Array.isArray(currentData)) {
      currentData.forEach((item, idx) => {
        if (isRecord(item)) {
          const preview = Object.entries(item)
            .slice(0, 4)
            .map(([k, v]) => `${k}: ${typeof v === 'object' ? '...' : String(v)}`)
            .join(' · ');
          rows.push({ id: `Record #${idx + 1}`, summary: preview || 'Record entry' });
        } else {
          rows.push({ id: `Record #${idx + 1}`, summary: String(item) });
        }
      });
    } else if (isRecord(currentData)) {
      for (const [key, val] of Object.entries(currentData)) {
        if (isRecord(val)) {
          const preview = Object.entries(val)
            .slice(0, 4)
            .map(([k, v]) => `${k}: ${typeof v === 'object' ? '...' : String(v)}`)
            .join(' · ');
          rows.push({ id: key, summary: preview || `${Object.keys(val).length} fields` });
        } else if (Array.isArray(val)) {
          rows.push({ id: key, summary: `${val.length} items` });
        } else {
          rows.push({ id: key, summary: String(val) });
        }
      }
    } else {
      rows.push({ id: selectedLabel, summary: String(currentData) });
    }

    const q = searchTerm.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) => r.id.toLowerCase().includes(q) || r.summary.toLowerCase().includes(q)
    );
  }, [currentData, searchTerm, selectedLabel]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-100">
            Advanced Database Backup &amp; Inspector
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Read-only overview of the live records synced between this Admin Panel and the HoneyBee
            Android app.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-zinc-400">
          <Database className="h-4 w-4 text-amber-400" />
          <span>{connected ? 'Live sync active' : 'Waiting for connection'}</span>
        </div>
      </div>

      {/* Section Selector Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/[0.08] bg-[#121216] p-2">
        {EXPLORER_NODES.map((item) => {
          const active = selectedNode === item.key;
          const hasErr = Boolean(nodeErrors[item.key]);
          const count = getKeyCount(rawNodes[item.key]);

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setSelectedNode(item.key)}
              className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs transition-colors whitespace-nowrap ${
                active
                  ? 'bg-amber-500 text-zinc-950 font-semibold'
                  : hasErr
                    ? 'bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
              }`}
            >
              <span>{item.label}</span>
              <span className="opacity-75 tabular-nums">({hasErr ? 'err' : count})</span>
            </button>
          );
        })}
      </div>

      {/* Active Section Summary */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
        <div className="flex flex-col gap-3 border-b border-white/[0.08] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">{selectedLabel}</h3>
            <p className="mt-0.5 text-xs text-zinc-500 tabular-nums">
              {currentError
                ? 'Unable to read records'
                : `${getKeyCount(currentData)} total records`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search records..."
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] py-1.5 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {currentError ? (
          <div className="flex items-start gap-3 p-6 text-rose-300">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <p className="text-sm font-semibold text-rose-100">
                Unable to load {selectedLabel}
              </p>
              <p className="mt-1 font-mono text-xs text-rose-300/90">{currentError}</p>
            </div>
          </div>
        ) : currentData === null || currentData === undefined || summaryRows.length === 0 ? (
          <div className="px-6 py-16 text-center text-sm text-zinc-500">
            No records found in <span className="text-zinc-300">{selectedLabel}</span> yet.
          </div>
        ) : (
          <div className="max-h-[600px] overflow-auto divide-y divide-white/[0.06]">
            {summaryRows.map((row) => (
              <div
                key={row.id}
                className="flex flex-col gap-1 px-5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between hover:bg-white/[0.02]"
              >
                <span className="font-mono font-semibold text-zinc-200">{row.id}</span>
                <span className="truncate text-zinc-400 sm:max-w-2xl">{row.summary}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
