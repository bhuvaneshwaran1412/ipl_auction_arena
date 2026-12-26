import { Trophy, ArrowRight, X } from 'lucide-react';

const CONFETTI_BITS = Array.from({ length: 12 }, (_, i) => {
  const angle = (i / 12) * Math.PI * 2;
  const dist = 60 + (i % 3) * 28;
  return {
    id: i,
    cx: Math.round(Math.cos(angle) * dist),
    cy: Math.round(Math.sin(angle) * dist + 35),
    cr: (i % 2 === 0 ? 1 : -1) * (150 + i * 20)
  };
});

export default function AwardsModal({
  awards = [],
  step = 0,
  isEffectiveHost = false,
  localMode = false,
  onNext,
  onClose
}) {
  if (!awards || awards.length === 0) {
    return (
      <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start justify-center pt-12 sm:pt-20 p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0D1526] p-5 text-center space-y-3">
          <Trophy className="w-8 h-8 text-amber-400 mx-auto" />
          <h3 className="font-display font-bold text-lg text-white">No Awards Available</h3>
          <p className="text-xs text-slate-400">
            Not enough auction sales or bids were recorded in this room to calculate awards.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-cyan-400 text-slate-950 font-semibold text-xs"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  const isSummary = step >= awards.length;
  const currentAward = !isSummary ? awards[step] : null;
  const leadWinner = currentAward?.winners?.[0];
  const accentColor = leadWinner?.color || '#22d3ee';

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start justify-center pt-10 sm:pt-16 p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[var(--accent-price)]" />
            <span className="font-display font-bold text-sm text-[var(--text-main)]">
              {isSummary ? 'Auction Awards Summary' : `Award ${step + 1} of ${awards.length}`}
            </span>
          </div>
          {(isEffectiveHost || localMode) && (
            <button
              type="button"
              onClick={onClose}
              className="touch-manipulation p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)]"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {isSummary ? (
          <div className="space-y-2.5">
            {awards.map((aw) => (
              <div
                key={aw.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-xs uppercase tracking-wider text-[var(--accent-price)]">
                    {aw.title}
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">{aw.subtitle}</span>
                </div>
                <div className="space-y-1">
                  {aw.winners.map((w, idx) => (
                    <div
                      key={`${aw.id}-${w.teamCode}-${idx}`}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-bold shrink-0"
                          style={{ backgroundColor: w.color, color: w.textColor }}
                        >
                          {w.city}
                        </span>
                        <span className="font-semibold text-[var(--text-main)] truncate">{w.playerName}</span>
                      </div>
                      <span className="font-mono text-[11px] text-[var(--accent-price)] shrink-0">{w.metric}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div key={currentAward.id} className="space-y-4 py-1">
            <div className="animate-award-title text-center space-y-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--accent-price)]/15 border border-[var(--accent-price)]/35 text-[var(--accent-price)] text-[11px] font-semibold uppercase tracking-wider">
                <Trophy className="w-3.5 h-3.5" />
                {currentAward.title}
              </div>
              <p className="text-xs text-[var(--text-muted)]">{currentAward.subtitle}</p>
            </div>

            <div
              className="animate-award-flip relative rounded-xl border p-4 text-center space-y-3 overflow-hidden bg-[var(--bg-surface)]"
              style={{ borderColor: accentColor }}
            >
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
                {CONFETTI_BITS.map((b) => (
                  <span
                    key={b.id}
                    style={{
                      '--cx': `${b.cx}px`,
                      '--cy': `${b.cy}px`,
                      '--cr': `${b.cr}deg`,
                      backgroundColor: b.id % 2 === 0 ? accentColor : '#E9C46A'
                    }}
                    className="absolute w-2 h-2 rounded-[2px] animate-confetti"
                  />
                ))}
              </div>

              {currentAward.winners.length > 1 && (
                <div className="relative text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-price)]">
                  Tied Winners ({currentAward.winners.length})
                </div>
              )}

              <div className="relative space-y-3">
                {currentAward.winners.map((w, idx) => (
                  <div
                    key={`${w.teamCode}-${idx}`}
                    className={idx > 0 ? 'pt-3 border-t border-[var(--border-subtle)]' : ''}
                  >
                    <span
                      className="inline-block px-3 py-1 rounded-md text-xs font-bold shadow-sm"
                      style={{ backgroundColor: w.color, color: w.textColor }}
                    >
                      {w.city}
                    </span>
                    <div className="font-display font-bold text-xl text-[var(--text-main)] mt-2 leading-tight">
                      {w.playerName}
                    </div>
                    <div className="font-price font-semibold text-sm text-[var(--accent-price)] mt-1">
                      {w.metric}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          {!isSummary ? (
            isEffectiveHost || localMode ? (
              <button
                type="button"
                onClick={onNext}
                className="touch-manipulation w-full py-2.5 px-4 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-black font-display font-bold text-sm flex items-center justify-center gap-1.5 transition"
              >
                <span>{step === awards.length - 1 ? 'View Summary' : 'Next Award'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <div className="w-full text-center text-xs text-[var(--text-muted)] py-2">
                Waiting for host to advance...
              </div>
            )
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="touch-manipulation w-full py-2.5 px-4 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-card-elevated)] text-[var(--text-main)] border border-[var(--border-subtle)] font-semibold text-xs transition"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
