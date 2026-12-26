import { useState } from 'react';
import { ArrowLeftRight, Users, RotateCcw } from 'lucide-react';
import { formatLakhs, getCountryFlag } from '../utils/formatters.js';

export default function SquadView({
  teams = [],
  myTeamCode,
  trades = [],
  settings,
  onToggleTradeAvailability,
  isHostOrCoHost = false,
  canReauction = false,
  onReauctionPlayer,
  isSpectator = false,
  onClaimTeam
}) {
  const [selectedCode, setSelectedCode] = useState(myTeamCode || teams[0]?.team_code || 'CSK');
  const activeTeam = teams.find((t) => t.team_code === selectedCode) || teams[0];
  const minSquad = settings?.minSquad ?? 18;
  const maxSquad = settings?.maxSquad ?? 25;

  if (!activeTeam) return null;

  const isMyTeam = activeTeam.team_code === myTeamCode;
  const canClaim = isSpectator && !activeTeam.owner_session_id && settings?.lateJoin !== false && onClaimTeam;
  const teamTrades = trades.filter(
    (tr) => tr.proposer_team === activeTeam.team_code || tr.target_team === activeTeam.team_code
  );

  return (
    <div className="space-y-3">
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {teams.map((t) => {
          const isSelected = t.team_code === activeTeam.team_code;
          return (
            <button
              key={t.team_code}
              onClick={() => setSelectedCode(t.team_code)}
              className={`touch-manipulation px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 border transition flex items-center gap-1.5 ${
                isSelected
                  ? 'border-transparent font-semibold shadow-sm'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
              style={isSelected ? { backgroundColor: t.color, color: t.textColor } : undefined}
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
              <span>{t.city}</span>
              <span className="opacity-70 font-mono text-[11px]">({t.squadCount})</span>
            </button>
          );
        })}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1526] overflow-hidden">
        <div
          className="px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          style={{ backgroundColor: activeTeam.color, color: activeTeam.textColor }}
        >
          <div>
            <h3 className="font-display font-bold text-xl leading-none">{activeTeam.city}</h3>
            <p className="text-xs opacity-90 mt-1">
              Owner: {activeTeam.ownerUsername || 'Available'}
            </p>
          </div>
          <div className="flex items-center gap-4 text-right">
            {canClaim && (
              <button
                onClick={() => onClaimTeam(activeTeam.team_code)}
                className="px-3 py-1.5 rounded-md bg-black/25 hover:bg-black/40 text-xs font-semibold transition"
              >
                Claim Team
              </button>
            )}
            <div>
              <div className="text-[10px] uppercase tracking-wider opacity-80">Purse Left</div>
              <div className="font-display font-bold text-lg tabular-nums">
                {formatLakhs(activeTeam.remaining_purse)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider opacity-80">Net Spent</div>
              <div className="font-display font-bold text-lg tabular-nums">
                {formatLakhs(activeTeam.netSpent ?? (12000 - (activeTeam.remaining_purse || 0)))}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider opacity-80">Squad Value</div>
              <div className="font-display font-bold text-lg tabular-nums">
                {formatLakhs(
                  activeTeam.squadValue ??
                    (activeTeam.squad || []).reduce((sum, p) => sum + Number(p.sold_price || 0), 0)
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-4 divide-x divide-slate-200 dark:divide-slate-800/80 border-b border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#080F1D] text-center">
          <div className="py-2 px-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Squad</div>
            <div className="font-display font-bold text-sm tabular-nums text-slate-900 dark:text-white">
              {activeTeam.squadCount} <span className="text-xs font-normal text-slate-500">/ {minSquad}-{maxSquad}</span>
            </div>
          </div>
          <div className="py-2 px-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Indian</div>
            <div className="font-display font-bold text-sm tabular-nums text-emerald-400">{activeTeam.indianCount}</div>
          </div>
          <div className="py-2 px-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Overseas</div>
            <div className="font-display font-bold text-sm tabular-nums text-cyan-400">
              {activeTeam.overseasCount} <span className="text-xs font-normal text-slate-500">/ 8</span>
            </div>
          </div>
          <div className="py-2 px-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Trades</div>
            <div className="font-display font-bold text-sm tabular-nums text-sky-400">{teamTrades.length}</div>
          </div>
        </div>

        <div className="p-3.5">
          {activeTeam.squad.length === 0 ? (
            <div className="py-8 text-center text-slate-500 text-xs flex flex-col items-center gap-2">
              <Users className="w-6 h-6 opacity-40" />
              <span>No players purchased yet.</span>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800/70">
              {activeTeam.squad.map((p) => (
                <div key={p.player_id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-sm text-slate-900 dark:text-white">{p.name}</span>
                      <span className="text-xs">{getCountryFlag(p.country_code, p.nationality)}</span>
                      {p.is_overseas && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300">OS</span>
                      )}
                      {p.available_for_trade && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400">
                          Trade Open
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      {p.role} · {p.batting_hand}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="font-display font-bold text-sm tabular-nums text-emerald-400">
                      {formatLakhs(p.sold_price)}
                    </span>
                    {isMyTeam && (
                      <button
                        onClick={() => onToggleTradeAvailability(p.player_id)}
                        className={`touch-manipulation text-xs px-2.5 py-1 rounded-md border transition flex items-center gap-1 ${
                          p.available_for_trade
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                            : 'border-slate-300 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                        title="Toggle trade availability"
                      >
                        <ArrowLeftRight className="w-3 h-3" />
                        <span className="hidden sm:inline">
                          {p.available_for_trade ? 'Listed' : 'Mark Trade'}
                        </span>
                      </button>
                    )}
                    {isHostOrCoHost && canReauction && onReauctionPlayer && (
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Re-auction ${p.name} as the next player? (${activeTeam.city} will be refunded ${formatLakhs(p.sold_price)})`)) {
                            onReauctionPlayer(p.player_id);
                          }
                        }}
                        className="touch-manipulation text-xs px-2 py-1 rounded-md border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 font-semibold flex items-center gap-1 transition"
                        title="Re-auction spammed player as next player"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span className="hidden sm:inline">Re-Auction</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
