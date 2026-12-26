import { useState } from 'react';
import { Award, ChevronDown, ChevronUp, AlertTriangle } from 'lucide-react';
import { formatLakhs } from '../utils/formatters.js';

export default function LeaderboardPanel({ leaderboard }) {
  const entries = leaderboard?.entries || [];
  const missingDataPlayers = leaderboard?.missingDataPlayers || [];
  const [expandedCode, setExpandedCode] = useState(entries[0]?.team_code || null);

  return (
    <div className="space-y-3 animate-enter">
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 space-y-1">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-[var(--accent-price)]" />
          <h3 className="font-display font-bold text-base text-[var(--text-main)]">
            Best XI Leaderboard
          </h3>
        </div>
        <p className="text-[11px] text-[var(--text-muted)]">
          Tier points: Elite 10 · Star 8 · Good 6 · Useful 4 · Filler 2. Picks 1 WK + 5 bowling options + best remaining (max 4 OS). -5 pts per missing WK or bowling option. Ties broken by remaining purse.
        </p>
      </div>

      {missingDataPlayers.length > 0 && (
        <div className="rounded-xl border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/10 p-3 text-xs space-y-1">
          <div className="flex items-center gap-1.5 font-semibold text-[var(--accent-primary)]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Missing Player Data for Leaderboard
          </div>
          <p className="text-[11px] text-[var(--text-main)]">
            {missingDataPlayers.map((m) => `${m.name} (${m.city})`).join(', ')}
          </p>
        </div>
      )}

      {entries.length === 0 ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] py-8 text-center text-xs text-[var(--text-muted)]">
          No teams available to rank yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {entries.map((entry) => {
            const isOpen = expandedCode === entry.team_code;
            return (
              <div
                key={entry.team_code}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setExpandedCode(isOpen ? null : entry.team_code)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-card-elevated)]/40 transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-display font-bold text-lg text-[var(--accent-price)] w-6 text-center shrink-0 tabular-nums">
                      #{entry.rank}
                    </span>
                    <span
                      className="px-2 py-0.5 rounded text-[11px] font-bold shrink-0"
                      style={{ backgroundColor: entry.color, color: entry.textColor }}
                    >
                      {entry.city}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--text-main)] truncate">
                        {entry.ownerUsername || 'Unclaimed'}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] font-mono">
                        Purse {formatLakhs(entry.remaining_purse)} · XI {entry.xi.length}/11 · OS {entry.overseasCount}/4
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="text-right">
                      <div className="font-price font-bold text-xl text-[var(--accent-price)] leading-none tabular-nums">
                        {entry.score} pts
                      </div>
                      {entry.penalty > 0 ? (
                        <div className="text-[10px] font-semibold text-[var(--accent-primary)] tabular-nums">
                          {entry.baseScore} - {entry.penalty} pen
                        </div>
                      ) : (
                        <div className="text-[10px] text-[var(--accent-tab)] font-semibold">No penalty</div>
                      )}
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-[var(--text-muted)]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[var(--text-muted)]" />
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div className="px-3.5 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2">
                    {entry.penalties.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {entry.penalties.map((pen, idx) => (
                          <span
                            key={idx}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]"
                          >
                            {pen.label}: -{pen.points} pts
                          </span>
                        ))}
                      </div>
                    )}

                    {entry.xi.length === 0 ? (
                      <div className="text-xs text-[var(--text-muted)] py-2">No players in squad.</div>
                    ) : (
                      <div className="divide-y divide-[var(--border-subtle)]">
                        {entry.xi.map((p, idx) => (
                          <div
                            key={p.player_id}
                            className="py-1.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-mono text-[10px] text-[var(--text-muted)] w-4 shrink-0">
                                {idx + 1}.
                              </span>
                              <span className="font-medium text-[var(--text-main)] truncate">{p.name}</span>
                              {p.is_overseas && (
                                <span className="text-[9px] px-1 py-0.5 rounded bg-[var(--bg-card)] text-[var(--text-muted)] shrink-0">
                                  OS
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0 text-[11px]">
                              <span className="text-[var(--text-muted)]">{p.role}</span>
                              <span className="px-1.5 py-0.5 rounded bg-[var(--accent-tab)]/20 text-[var(--accent-tab)] font-semibold">
                                {p.tier || 'Missing'} ({p.points})
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
