import { useMemo, useState } from 'react';
import { AlertTriangle, Code2, Copy, Database, Search } from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import type { RawJsonTarget, RawNodeMap } from '../../types/honybee';
import { isRecord } from '../../utils/adapters';

type NodeName = keyof RawNodeMap;

const EXPLORER_NODES: Array<{ key: NodeName; label: string }> = [
  { key: 'users', label: '/users' },
  { key: 'chats', label: '/chats' },
  { key: 'userChats', label: '/userChats' },
  { key: 'likes', label: '/likes' },
  { key: 'transactions', label: '/transactions' },
  { key: 'calls', label: '/calls' },
  { key: 'callLogs', label: '/callLogs' },
  { key: 'callHistory', label: '/callHistory' },
  { key: 'appConfig', label: '/appConfig' },
  { key: 'adminNotifications', label: '/adminNotifications' },
  { key: 'aiPersonas', label: '/aiPersonas' },
  { key: 'hostApplications', label: '/hostApplications' },
  { key: 'hostWithdrawals', label: '/hostWithdrawals' },
  { key: 'hostEarnings', label: '/hostEarnings' },
  { key: 'referralEarnings', label: '/referralEarnings' },
  { key: 'ratings', label: '/ratings' },
  { key: 'violations', label: '/violations' },
  { key: 'rechargeRequests', label: '/rechargeRequests' },
  { key: 'hostDutyLogs', label: '/hostDutyLogs' },
];

interface DbExplorerModuleProps {
  onOpenRawJson: (target: RawJsonTarget) => void;
}

export function DbExplorerModule({ onOpenRawJson }: DbExplorerModuleProps) {
  const { rawNodes, nodeErrors, connected } = useFirebaseData();
  const { toast } = useToast();

  const [selectedNode, setSelectedNode] = useState<NodeName>('users');
  const [searchTerm, setSearchTerm] = useState('');

  const currentData = rawNodes[selectedNode];
  const currentError = nodeErrors[selectedNode];

  const getKeyCount = (val: unknown): number => {
    if (Array.isArray(val)) return val.length;
    if (isRecord(val)) return Object.keys(val).length;
    return val === null || val === undefined ? 0 : 1;
  };

  const formattedJson = useMemo(() => {
    if (currentData === null || currentData === undefined) return 'null';
    try {
      return JSON.stringify(currentData, null, 2);
    } catch {
      return String(currentData);
    }
  }, [currentData]);

  const filteredLines = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return formattedJson;
    const lines = formattedJson.split('\n');
    const matched = lines.filter((line) => line.toLowerCase().includes(q));
    return matched.length > 0 ? matched.join('\n') : '// No matching lines in this node';
  }, [formattedJson, searchTerm]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formattedJson);
      toast('info', `Copied /${selectedNode} JSON to clipboard`);
    } catch {
      toast('error', 'Clipboard copy failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-100">
            Advanced Database Backup &amp; Inspector
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Read-only technical view of the live database records synced between this Admin Panel
            and the HoneyBee Android app.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-zinc-400">
          <Database className="h-4 w-4 text-amber-400" />
          <span>{connected ? 'Live sync active' : 'Waiting for connection'}</span>
        </div>
      </div>

      {/* Node Selector Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/[0.08] bg-[#121216] p-2">
        {EXPLORER_NODES.map((node) => {
          const active = selectedNode === node.key;
          const hasErr = Boolean(nodeErrors[node.key]);
          const count = getKeyCount(rawNodes[node.key]);

          return (
            <button
              key={node.key}
              type="button"
              onClick={() => setSelectedNode(node.key)}
              className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 font-mono text-xs transition-colors whitespace-nowrap ${
                active
                  ? 'bg-amber-500 text-zinc-950 font-semibold'
                  : hasErr
                    ? 'bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
              }`}
            >
              <span>{node.label}</span>
              <span className="opacity-75 tabular-nums">({hasErr ? 'err' : count})</span>
            </button>
          );
        })}
      </div>

      {/* Active Node Inspector */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
        <div className="flex flex-col gap-3 border-b border-white/[0.08] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-mono text-sm font-semibold text-zinc-100">/{selectedNode}</h3>
            <p className="mt-0.5 text-xs text-zinc-500 tabular-nums">
              {currentError
                ? 'Blocked by Firebase error'
                : `${getKeyCount(currentData)} top-level keys · ${formattedJson.length.toLocaleString()} bytes`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter JSON lines..."
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] py-1.5 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-zinc-100"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy JSON
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenRawJson({
                  title: `Database Node: /${selectedNode}`,
                  path: selectedNode,
                  data: currentData ?? {},
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
            >
              <Code2 className="h-3.5 w-3.5" />
              Edit Node
            </button>
          </div>
        </div>

        {currentError ? (
          <div className="flex items-start gap-3 p-6 text-rose-300">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <p className="text-sm font-semibold text-rose-100">
                Unable to read /{selectedNode} from Firebase
              </p>
              <p className="mt-1 font-mono text-xs text-rose-300/90">{currentError}</p>
            </div>
          </div>
        ) : currentData === null || currentData === undefined ? (
          <div className="px-6 py-16 text-center text-sm text-zinc-500">
            Node <span className="font-mono text-zinc-300">/{selectedNode}</span> is currently empty
            (<span className="font-mono">null</span>) in Firebase Realtime Database.
          </div>
        ) : (
          <pre className="max-h-[600px] overflow-auto bg-[#09090B] p-5 font-mono text-xs leading-6 text-zinc-300">
            {filteredLines}
          </pre>
        )}
      </section>
    </div>
  );
}
