import React from 'react';
import { Clock, Trash2, Link2, MessageSquareWarning, Mail, KeyRound } from 'lucide-react';

const TAB_ICONS = {
  link: Link2,
  sms: MessageSquareWarning,
  password: KeyRound,
  email: Mail,
};

export default function RecentHistory({ history, onSelect, onClear }) {
  if (!history || history.length === 0) return null;

  return (
    <section className="glass-card rounded-2xl p-5 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-cyan-400" />
          <h2 className="text-sm font-semibold text-slate-200 tracking-wide">
            Recent Scans History
          </h2>
          <span className="text-xs font-mono text-slate-400 bg-slate-800/80 px-2 py-0.5 rounded-full">
            {history.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {history.map((item) => {
          const Icon = TAB_ICONS[item.type] || Link2;
          const isSafe = item.verdict === 'Safe';
          const isDanger = item.verdict === 'Phishing' || item.verdict === 'High Risk';
          const badgeColor = isSafe
            ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30'
            : isDanger
            ? 'text-rose-400 bg-rose-500/10 border-rose-500/30'
            : 'text-amber-400 bg-amber-500/10 border-amber-500/30';

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item)}
              className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-900/60 hover:bg-slate-800/70 border border-slate-800 hover:border-cyan-500/35 text-left transition-all cursor-pointer group"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-lg bg-slate-800/90 text-cyan-400 group-hover:text-emerald-400 transition-colors shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-mono text-slate-200 truncate">{item.target}</p>
                  <p className="text-[11px] text-slate-500">{item.timeLabel}</p>
                </div>
              </div>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${badgeColor}`}
              >
                {item.riskPercentage}%
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
