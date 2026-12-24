import { Gavel } from 'lucide-react';
import { TEAM_MAP } from '../constants/teams.js';
import { formatLakhs } from '../utils/formatters.js';

const CONFETTI_PARTICLES = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * Math.PI * 2;
  const dist = 65 + (i % 4) * 28;
  return {
    id: i,
    cx: Math.round(Math.cos(angle) * dist),
    cy: Math.round(Math.sin(angle) * dist + 45),
    cr: (i % 2 === 0 ? 1 : -1) * (160 + i * 25)
  };
});

export default function SaleOverlay({ outcome, onSkip }) {
  if (!outcome) return null;

  const isSold = outcome.type === 'sold';
  const team = outcome.teamCode ? TEAM_MAP[outcome.teamCode] : null;
  const accentColor = team?.color || '#22d3ee';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSkip}
      onKeyDown={(e) => {
        if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') onSkip?.();
      }}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 cursor-pointer"
    >
      <div
        className={`relative w-full max-w-sm rounded-2xl border bg-[#0D1526] p-5 text-center shadow-2xl overflow-hidden ${
          isSold ? 'animate-card-shake border-slate-700' : 'border-slate-700/80'
        }`}
        style={isSold ? { borderColor: accentColor } : undefined}
      >
        {isSold && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
            {CONFETTI_PARTICLES.map((p) => (
              <span
                key={p.id}
                style={{
                  '--cx': `${p.cx}px`,
                  '--cy': `${p.cy}px`,
                  '--cr': `${p.cr}deg`,
                  backgroundColor: p.id % 3 === 0 ? accentColor : p.id % 3 === 1 ? '#22d3ee' : '#34d399'
                }}
                className="absolute w-2 h-2.5 rounded-[2px] animate-confetti"
              />
            ))}
          </div>
        )}

        {isSold ? (
          <div className="relative space-y-3">
            <div className="flex items-center justify-center gap-3">
              <Gavel className="w-8 h-8 animate-hammer-swing" style={{ color: accentColor }} />
              <div
                className="animate-stamp-slam inline-block px-4 py-1 rounded-lg border-2 font-display font-bold text-2xl tracking-wider uppercase"
                style={{ borderColor: accentColor, color: accentColor }}
              >
                SOLD!
              </div>
            </div>

            <div>
              <div className="font-display font-bold text-xl text-white leading-tight">
                {outcome.player?.name}
              </div>
              <div className="mt-2 flex items-center justify-center gap-2">
                {team && (
                  <span
                    className="px-3 py-1 rounded-md text-xs font-bold"
                    style={{ backgroundColor: team.color, color: team.textColor }}
                  >
                    {team.city}
                  </span>
                )}
                <span className="font-display font-bold text-xl tabular-nums text-emerald-400">
                  {formatLakhs(outcome.price)}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="relative space-y-2.5 py-2">
            <div className="animate-stamp-slam inline-block px-4 py-1 rounded-lg border-2 border-slate-500 text-slate-400 font-display font-bold text-2xl tracking-wider uppercase">
              UNSOLD
            </div>
            <div className="font-display font-bold text-lg text-slate-200">
              {outcome.player?.name}
            </div>
          </div>
        )}

        <div className="mt-3 text-[10px] uppercase tracking-wider text-slate-500">
          Tap anywhere to skip
        </div>
      </div>
    </div>
  );
}
