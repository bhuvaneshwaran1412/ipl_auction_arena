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
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-slate-700/80 bg-[#0D1526] p-4 sm:p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            <span className="font-display font-bold text-sm text-white">
              {isSummary ? 'Auction Awards Summary' : `Award ${step + 1} of ${awards.length}`}
            </span>
          </div>
          {(isEffectiveHost || localMode) && (
            <button
              type="button"
              onClick={onClose}
              className="touch-manipulation p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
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
                className="rounded-xl border border-slate-800 bg-[#080F1D] p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-xs uppercase tracking-wider text-amber-400">
                    {aw.title}
                  </span>
                  <span className="text-[10px] text-slate-500">{aw.subtitle}</span>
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
                        <span className="font-semibold text-white truncate">{w.playerName}</span>
                      </div>
                      <span className="font-mono text-[11px] text-emerald-400 shrink-0">{w.metric}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div key={currentAward.id} className="space-y-4 py-1">
            {/* Step 1: Title Drops In */}
            <div className="animate-award-title text-center space-y-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[11px] font-semibold uppercase tracking-wider">
                <Trophy className="w-3.5 h-3.5" />
                {currentAward.title}
              </div>
              <p className="text-xs text-slate-400">{currentAward.subtitle}</p>
            </div>

            {/* Step 2 (after short pause): Winner Card Flips with Light Confetti */}
            <div
              className="animate-award-flip relative rounded-xl border p-4 text-center space-y-3 overflow-hidden bg-[#080F1D]"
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
                      backgroundColor: b.id % 2 === 0 ? accentColor : '#fbbf24'
                    }}
                    className="absolute w-2 h-2 rounded-[2px] animate-confetti"
                  />
                ))}
              </div>

              {currentAward.winners.length > 1 && (
                <div className="relative text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                  Tied Winners ({currentAward.winners.length})
                </div>
              )}

              <div className="relative space-y-3">
                {currentAward.winners.map((w, idx) => (
                  <div
                    key={`${w.teamCode}-${idx}`}
                    className={idx > 0 ? 'pt-3 border-t border-slate-800/80' : ''}
                  >
                    <span
                      className="inline-block px-3 py-1 rounded-md text-xs font-bold shadow-sm"
                      style={{ backgroundColor: w.color, color: w.textColor }}
                    >
                      {w.city}
                    </span>
                    <div className="font-display font-bold text-xl text-white mt-2 leading-tight">
                      {w.playerName}
                    </div>
                    <div className="font-mono font-semibold text-sm text-emerald-400 mt-1">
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
                className="touch-manipulation w-full py-2.5 px-4 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-1.5 transition"
              >
                <span>{step === awards.length - 1 ? 'View Summary' : 'Next Award'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <div className="w-full text-center text-xs text-slate-400 py-2">
                Waiting for host to advance...
              </div>
            )
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="touch-manipulation w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs transition"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
