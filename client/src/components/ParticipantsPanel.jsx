import { Crown, Shield, UserMinus, Eye } from 'lucide-react';
import { TEAM_MAP } from '../constants/teams.js';

export default function ParticipantsPanel({
  participants = [],
  room,
  mySessionId,
  isEffectiveHost,
  onAppointCoHost,
  onKick
}) {
  const players = participants.filter((p) => Boolean(p.team_code));
  const spectators = participants.filter((p) => !p.team_code);
  const onlinePlayers = players.filter((p) => p.is_online).length;
  const onlineSpectators = spectators.filter((p) => p.is_online).length;

  const renderParticipantRow = (p) => {
    const team = p.team_code ? TEAM_MAP[p.team_code] : null;
    const isMainHost = p.session_id === room.host_session_id;
    const isTempHost = p.session_id === room.temp_host_session_id;
    const isCoHost = p.session_id === room.co_host_session_id;
    const isMe = p.session_id === mySessionId;

    return (
      <div key={p.session_id} className="px-4 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              p.is_online ? 'bg-[var(--accent-tab)]' : 'bg-[var(--text-muted)]/40'
            }`}
            title={p.is_online ? 'Online' : 'Offline'}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-medium text-sm text-[var(--text-main)] truncate">
                {p.username} {isMe && <span className="text-xs text-[var(--accent-tab)]">(You)</span>}
              </span>
              {(isMainHost || isTempHost) && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]">
                  <Crown className="w-3 h-3" /> {isTempHost && !isMainHost ? 'Temp Host' : 'Host'}
                </span>
              )}
              {isCoHost && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--accent-tab)]/20 text-[var(--accent-tab)]">
                  <Shield className="w-3 h-3" /> Co-Host
                </span>
              )}
            </div>
            <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5 mt-0.5">
              {team ? (
                <span
                  className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                  style={{ backgroundColor: team.color, color: team.textColor }}
                >
                  {team.city}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px]">
                  <Eye className="w-3 h-3" /> Spectator
                </span>
              )}
            </div>
          </div>
        </div>

        {isEffectiveHost && !isMainHost && !isMe && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => onAppointCoHost(isCoHost ? null : p.session_id)}
              className={`touch-manipulation text-xs px-2.5 py-1 rounded-md border transition ${
                isCoHost
                  ? 'border-[var(--accent-tab)] bg-[var(--accent-tab)]/15 text-[var(--accent-tab)]'
                  : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              {isCoHost ? 'Remove Co-Host' : 'Make Co-Host'}
            </button>
            <button
              onClick={() => onKick(p.session_id)}
              className="touch-manipulation p-1.5 rounded-md border border-[var(--accent-primary)]/40 text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/15 transition"
              title="Kick participant"
            >
              <UserMinus className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
        <h3 className="font-display font-bold text-sm text-[var(--text-main)]">
          Players ({players.length}/10)
        </h3>
        <div className="flex items-center gap-2.5 text-xs font-mono text-[var(--text-muted)]">
          <span>{onlinePlayers} online</span>
          {spectators.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <Eye className="w-3.5 h-3.5" /> {onlineSpectators}/{spectators.length}
            </span>
          )}
        </div>
      </div>

      <div className="divide-y divide-[var(--border-subtle)] max-h-[460px] overflow-y-auto">
        {players.map(renderParticipantRow)}
        {players.length === 0 && (
          <div className="px-4 py-4 text-xs text-[var(--text-muted)]">
            No franchise claimed yet (0/10 teams).
          </div>
        )}
        {spectators.length > 0 && (
          <>
            <div className="px-4 py-1.5 bg-[var(--bg-surface)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center justify-between">
              <span className="inline-flex items-center gap-1">
                <Eye className="w-3 h-3" /> Spectators ({spectators.length})
              </span>
              <span className="font-mono font-normal">{onlineSpectators} online</span>
            </div>
            {spectators.map(renderParticipantRow)}
          </>
        )}
      </div>
    </div>
  );
}
