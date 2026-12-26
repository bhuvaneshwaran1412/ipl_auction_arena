import { useMemo, useState } from 'react';
import { ArrowLeftRight, Users, RotateCcw } from 'lucide-react';
import { formatLakhs, getCountryFlag } from '../utils/formatters.js';

const SQUAD_GROUPS = [
  { id: 'Wicket-Keeper', label: 'Wicketkeepers', roles: ['Wicket-Keeper'] },
  { id: 'Batter', label: 'Batters', roles: ['Batter'] },
  { id: 'All-Rounder', label: 'All-rounders', roles: ['All-Rounder'] },
  { id: 'Spinner', label: 'Spinners', roles: ['Spinner'] },
  { id: 'Fast Bowler', label: 'Pace bowlers', roles: ['Fast Bowler'] }
];

export default function SquadView({
  teams = [],
  myTeamCode,
  trades = [],
  settings,
  onToggleTradeAvailability,
  isHost = false,
  canReauction = false,
  onReauctionPlayer,
  isSpectator = false,
  onClaimTeam,
  boundedHeight = false
}) {
  const [selectedCode, setSelectedCode] = useState(myTeamCode || teams[0]?.team_code || 'CSK');
  const activeTeam = teams.find((t) => t.team_code === selectedCode) || teams[0];
  const minSquad = settings?.minSquad ?? 18;
  const maxSquad = settings?.maxSquad ?? 25;

  const groupedSquad = useMemo(() => {
    const squad = activeTeam?.squad || [];
    const byGroup = SQUAD_GROUPS.map((g) => ({
      ...g,
      players: squad.filter((p) => g.roles.includes(p.role))
    }));
    const knownRoles = new Set(SQUAD_GROUPS.flatMap((g) => g.roles));
    const missingOrUnknown = squad.filter((p) => !knownRoles.has(p.role));
    return { byGroup, missingOrUnknown };
  }, [activeTeam?.squad]);

  if (!activeTeam) return null;

  const isMyTeam = activeTeam.team_code === myTeamCode;
  const canClaim = isSpectator && !activeTeam.owner_session_id && settings?.lateJoin !== false && onClaimTeam;
  const teamTrades = trades.filter(
    (tr) => tr.proposer_team === activeTeam.team_code || tr.target_team === activeTeam.team_code
  );
  const squadValue =
    activeTeam.squadValue ??
    (activeTeam.squad || []).reduce((sum, p) => sum + Number(p.sold_price || 0), 0);
  const netSpent = activeTeam.netSpent ?? 12000 - (activeTeam.remaining_purse || 0);

  return (
    <div className={`flex flex-col gap-2 ${boundedHeight ? 'h-full min-h-0' : ''}`}>
      {/* Franchise selector chips */}
      <div className="shrink-0 flex gap-1.5 overflow-x-auto pb-0.5">
        {teams.map((t) => {
          const isSelected = t.team_code === activeTeam.team_code;
          return (
            <button
              key={t.team_code}
              onClick={() => setSelectedCode(t.team_code)}
              className={`touch-manipulation px-2.5 py-1 rounded-lg text-xs font-medium shrink-0 border transition flex items-center gap-1.5 ${
                isSelected
                  ? 'border-transparent font-bold shadow-sm'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
              style={isSelected ? { backgroundColor: t.color, color: t.textColor } : undefined}
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
              <span>{t.city}</span>
              <span className="opacity-75 font-mono text-[11px]">({t.squadCount})</span>
            </button>
          );
        })}
      </div>

      {/* Main Card: compact fixed header + independently scrolling squad list */}
      <div
        className={`rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden flex flex-col ${
          boundedHeight ? 'flex-1 min-h-0' : 'max-h-[68vh]'
        }`}
      >
        {/* Compact Header Card */}
        <div
          className="shrink-0 px-3 py-2 flex items-center justify-between gap-2"
          style={{ backgroundColor: activeTeam.color, color: activeTeam.textColor }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="font-display font-bold text-lg leading-none truncate">{activeTeam.city}</h3>
              {canClaim && (
                <button
                  onClick={() => onClaimTeam(activeTeam.team_code)}
                  className="px-2 py-0.5 rounded bg-black/25 hover:bg-black/40 text-[10px] font-bold transition shrink-0"
                >
                  Claim
                </button>
              )}
            </div>
            <p className="text-[11px] opacity-90 truncate mt-0.5">
              {activeTeam.ownerUsername || 'Available'}
            </p>
          </div>

          <div className="flex items-center gap-3 text-right shrink-0">
            <div>
              <div className="text-[9px] uppercase tracking-wider opacity-80 leading-none">Purse</div>
              <div className="font-price font-bold text-base tabular-nums leading-tight">
                {formatLakhs(activeTeam.remaining_purse)}
              </div>
            </div>
            <div>
              <div className="text-[9px] uppercase tracking-wider opacity-80 leading-none">Net</div>
              <div className="font-price font-bold text-sm tabular-nums leading-tight">
                {formatLakhs(netSpent)}
              </div>
            </div>
            <div>
              <div className="text-[9px] uppercase tracking-wider opacity-80 leading-none">Val</div>
              <div className="font-price font-bold text-sm tabular-nums leading-tight">
                {formatLakhs(squadValue)}
              </div>
            </div>
          </div>
        </div>

        {/* Compact Metrics Bar */}
        <div className="shrink-0 grid grid-cols-4 divide-x divide-[var(--border-subtle)] border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center py-1">
          <div>
            <span className="text-[10px] text-[var(--text-muted)] mr-1">Squad</span>
            <strong className="font-price text-xs text-[var(--text-main)] tabular-nums">
              {activeTeam.squadCount}/{minSquad}-{maxSquad}
            </strong>
          </div>
          <div>
            <span className="text-[10px] text-[var(--text-muted)] mr-1">IND</span>
            <strong className="font-price text-xs text-[var(--accent-tab)] tabular-nums">
              {activeTeam.indianCount}
            </strong>
          </div>
          <div>
            <span className="text-[10px] text-[var(--text-muted)] mr-1">OS</span>
            <strong className="font-price text-xs text-[var(--accent-price)] tabular-nums">
              {activeTeam.overseasCount}/8
            </strong>
          </div>
          <div>
            <span className="text-[10px] text-[var(--text-muted)] mr-1">Trades</span>
            <strong className="font-price text-xs text-[var(--text-main)] tabular-nums">
              {teamTrades.length}
            </strong>
          </div>
        </div>

        {/* Only the Player List Scrolls */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-3">
          {activeTeam.squad.length === 0 ? (
            <div className="py-8 text-center text-[var(--text-muted)] text-xs flex flex-col items-center gap-2">
              <Users className="w-6 h-6 opacity-40" />
              <span>No players purchased yet.</span>
            </div>
          ) : (
            <>
              {groupedSquad.byGroup.map((group) => (
                <div key={group.id} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-tab)] border-b border-[var(--border-subtle)] pb-0.5">
                    <span>{group.label}</span>
                    <span className="font-mono text-[var(--text-muted)]">{group.players.length}</span>
                  </div>

                  {group.players.length === 0 ? (
                    <div className="text-[11px] text-[var(--text-muted)] opacity-65 py-1 italic">
                      None
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--border-subtle)]">
                      {group.players.map((p) => (
                        <div key={p.player_id} className="py-1.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-medium text-xs sm:text-sm text-[var(--text-main)] truncate">
                                {p.name}
                              </span>
                              <span className="text-xs">{getCountryFlag(p.country_code, p.nationality)}</span>
                              {p.is_overseas && (
                                <span className="text-[9px] font-semibold px-1 py-0.5 rounded bg-[var(--bg-surface)] text-[var(--text-muted)] border border-[var(--border-subtle)]">
                                  OS
                                </span>
                              )}
                              {p.available_for_trade && (
                                <span className="text-[9px] font-semibold px-1 py-0.5 rounded bg-[var(--accent-tab)]/20 text-[var(--accent-tab)]">
                                  Trade Open
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-[var(--text-muted)]">{p.batting_hand}</div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="font-price font-bold text-sm tabular-nums text-[var(--accent-price)]">
                              {formatLakhs(p.sold_price)}
                            </span>
                            {isMyTeam && (
                              <button
                                onClick={() => onToggleTradeAvailability(p.player_id)}
                                className={`touch-manipulation text-[11px] px-2 py-1 rounded-md border transition flex items-center gap-1 ${
                                  p.available_for_trade
                                    ? 'border-[var(--accent-tab)] bg-[var(--accent-tab)]/15 text-[var(--accent-tab)]'
                                    : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                                }`}
                                title="Toggle trade availability"
                              >
                                <ArrowLeftRight className="w-3 h-3" />
                                <span className="hidden sm:inline">
                                  {p.available_for_trade ? 'Listed' : 'Trade'}
                                </span>
                              </button>
                            )}
                            {isHost && canReauction && onReauctionPlayer && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (
                                    confirm(
                                      `Undo sale and re-auction ${p.name} as the next player? (${activeTeam.city} will be refunded ${formatLakhs(p.sold_price)})`
                                    )
                                  ) {
                                    onReauctionPlayer(p.player_id);
                                  }
                                }}
                                className="touch-manipulation text-[11px] px-2 py-1 rounded-md border border-[var(--accent-tab)]/50 bg-[var(--accent-tab)]/15 hover:bg-[var(--accent-tab)]/25 text-[var(--text-main)] font-semibold flex items-center gap-1 transition"
                                title="Undo sale (Host only)"
                              >
                                <RotateCcw className="w-3 h-3 text-[var(--accent-tab)]" />
                                <span className="hidden sm:inline">Undo</span>
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {groupedSquad.missingOrUnknown.length > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary)] border-b border-[var(--border-subtle)] pb-0.5">
                    <span>Missing Bowling Type / Role</span>
                    <span className="font-mono">{groupedSquad.missingOrUnknown.length}</span>
                  </div>
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {groupedSquad.missingOrUnknown.map((p) => (
                      <div key={p.player_id} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[var(--text-main)] truncate">
                          {p.name} ({p.role || 'Unknown'})
                        </span>
                        <span className="font-price font-bold text-[var(--accent-price)] tabular-nums shrink-0">
                          {formatLakhs(p.sold_price)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
