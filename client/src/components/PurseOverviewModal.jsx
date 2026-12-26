import { X } from 'lucide-react';
import { formatLakhs } from '../utils/formatters.js';

export default function PurseOverviewModal({ teams = [], settings, highestBidderTeamCode, onClose }) {
  const maxSquad = settings?.maxSquad ?? 25;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-xl h-[82dvh] sm:h-auto sm:max-h-[85vh] sm:rounded-xl rounded-t-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl flex flex-col overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between shrink-0">
          <h3 className="font-display font-bold text-sm text-[var(--text-main)]">
            All Franchises — Purse & Squads
          </h3>
          <button
            onClick={onClose}
            className="touch-manipulation p-1 rounded-md hover:bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-main)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Fixed column header matching every data row grid */}
        <div className="shrink-0 px-3 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 grid grid-cols-[minmax(0,1fr)_58px_124px] sm:grid-cols-[minmax(0,1fr)_76px_150px] items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          <div>Team & Owner</div>
          <div className="text-right">Squad / OS</div>
          <div className="text-right">Purse · Net / Val</div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[var(--border-subtle)]">
          {teams.map((t) => {
            const isLeading = t.team_code === highestBidderTeamCode;
            const netSpent = t.netSpent ?? 12000 - (t.remaining_purse || 0);
            const squadValue =
              t.squadValue ??
              (t.squad || []).reduce((sum, p) => sum + Number(p.sold_price || 0), 0);

            return (
              <div
                key={t.team_code}
                className={`px-3 py-2 grid grid-cols-[minmax(0,1fr)_58px_124px] sm:grid-cols-[minmax(0,1fr)_76px_150px] items-center gap-2 ${
                  isLeading ? 'bg-[var(--accent-tab)]/15' : ''
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: t.color }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-display font-bold text-sm text-[var(--text-main)] truncate">
                        {t.city}
                      </span>
                      {isLeading && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[var(--accent-tab)] text-white shrink-0 leading-none">
                          Lead
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] truncate">
                      {t.ownerUsername || 'Empty'}
                    </div>
                  </div>
                </div>

                <div className="text-right text-[11px] leading-tight tabular-nums">
                  <div className="font-mono text-[var(--text-main)]">
                    {t.squadCount}/{maxSquad}
                  </div>
                  <div className="font-mono text-[var(--text-muted)]">OS {t.overseasCount}/8</div>
                </div>

                <div className="text-right leading-tight tabular-nums">
                  <div className="font-price font-bold text-sm text-[var(--accent-price)]">
                    {formatLakhs(t.remaining_purse)}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)] font-mono whitespace-nowrap">
                    Net {formatLakhs(netSpent)} · Val {formatLakhs(squadValue)}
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
