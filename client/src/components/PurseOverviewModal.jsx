import { X } from 'lucide-react';
import { formatLakhs } from '../utils/formatters.js';

export default function PurseOverviewModal({ teams = [], settings, highestBidderTeamCode, onClose }) {
  const maxSquad = settings?.maxSquad ?? 25;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-xl h-[80dvh] sm:h-auto sm:max-h-[85vh] sm:rounded-xl rounded-t-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] shadow-2xl flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080F1D] flex items-center justify-between">
          <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
            All Franchises — Purse & Squads
          </h3>
          <button
            onClick={onClose}
            className="touch-manipulation p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800/70">
          {teams.map((t) => {
            const isLeading = t.team_code === highestBidderTeamCode;
            return (
              <div
                key={t.team_code}
                className={`px-4 py-2.5 flex items-center justify-between gap-3 ${
                  isLeading ? 'bg-cyan-500/10' : ''
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: t.color }}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-display font-bold text-sm text-slate-900 dark:text-white">
                        {t.city}
                      </span>
                      {isLeading && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-400">
                          Leading
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {t.ownerUsername || 'Empty'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4 text-right shrink-0">
                  <div className="text-[11px] text-slate-500">
                    <div>
                      Squad <span className="font-mono text-slate-300">{t.squadCount}/{maxSquad}</span>
                    </div>
                    <div>
                      OS <span className="font-mono text-slate-300">{t.overseasCount}/8</span>
                    </div>
                  </div>
                  <div className="min-w-[100px]">
                    <div className="font-display font-bold text-sm tabular-nums text-emerald-400">
                      {formatLakhs(t.remaining_purse)}
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      Net: {formatLakhs(t.netSpent ?? (12000 - (t.remaining_purse || 0)))} · Val:{' '}
                      {formatLakhs(
                        t.squadValue ??
                          (t.squad || []).reduce((sum, p) => sum + Number(p.sold_price || 0), 0)
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
