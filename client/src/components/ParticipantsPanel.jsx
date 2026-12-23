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
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1526] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between">
        <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
          Participants ({participants.length})
        </h3>
        <span className="text-xs font-mono text-slate-500">
          {participants.filter((p) => p.is_online).length} online
        </span>
      </div>

      <div className="divide-y divide-slate-200 dark:divide-slate-800/70 max-h-[460px] overflow-y-auto">
        {participants.map((p) => {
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
                    p.is_online ? 'bg-emerald-400' : 'bg-slate-500'
                  }`}
                  title={p.is_online ? 'Online' : 'Offline'}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-medium text-sm text-slate-900 dark:text-white truncate">
                      {p.username} {isMe && <span className="text-xs text-cyan-400">(You)</span>}
                    </span>
                    {(isMainHost || isTempHost) && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400">
                        <Crown className="w-3 h-3" /> {isTempHost && !isMainHost ? 'Temp Host' : 'Host'}
                      </span>
                    )}
                    {isCoHost && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-400">
                        <Shield className="w-3 h-3" /> Co-Host
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                    {team ? (
                      <span
                        className="text-[10px] font-semibold px-1.5 py-0.5 rounded"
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
                        ? 'border-sky-500/40 bg-sky-500/10 text-sky-400 hover:bg-sky-500/20'
                        : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {isCoHost ? 'Remove Co-Host' : 'Make Co-Host'}
                  </button>
                  <button
                    onClick={() => onKick(p.session_id)}
                    className="touch-manipulation p-1.5 rounded-md border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 transition"
                    title="Kick participant"
                  >
                    <UserMinus className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
