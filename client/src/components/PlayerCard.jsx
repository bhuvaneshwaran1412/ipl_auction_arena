import { useEffect, useMemo, useState } from 'react';
import { Gavel, List, User, Wallet, Star } from 'lucide-react';
import { formatLakhs, getCountryFlag } from '../utils/formatters.js';
import { TEAM_MAP } from '../constants/teams.js';

const HIKE_OPTIONS = [
  { label: '+50 L', lakhs: 50 },
  { label: '+1 Cr', lakhs: 100 },
  { label: '+2 Cr', lakhs: 200 }
];

export function BidDock({
  player,
  currentBid = 0,
  highestBidderTeamCode,
  isPaused = false,
  auctionPhase = 'normal',
  settings = {},
  isSpectator = false,
  myTeam = null,
  nextBid = 0,
  increment = 0,
  isHighestBidder = false,
  canBid = false,
  onBid,
  onOpenPlayersModal,
  onOpenPurseModal,
  onOpenClaimTeam,
  onOpenSquads,
  lateJoinEnabled = true,
  occupiedCount = 0,
  hikeCooldownEndsAt = null,
  hikeCooldownMs = 0
}) {
  const [submitting, setSubmitting] = useState(false);
  const [hikeCooldownSec, setHikeCooldownSec] = useState(0);

  useEffect(() => {
    setSubmitting(false);
  }, [player?.player_id]);

  useEffect(() => {
    if (!hikeCooldownEndsAt) {
      setHikeCooldownSec(0);
      return;
    }

    const fallbackRemMs = new Date(hikeCooldownEndsAt).getTime() - Date.now();
    const initialMs = hikeCooldownMs > 0 ? hikeCooldownMs : fallbackRemMs;
    if (initialMs <= 0) {
      setHikeCooldownSec(0);
      return;
    }

    const targetEndMs = Date.now() + initialMs;
    const update = () => {
      const rem = Math.max(0, Math.ceil((targetEndMs - Date.now()) / 1000));
      setHikeCooldownSec(rem);
    };

    update();
    const id = setInterval(update, 100);
    return () => clearInterval(id);
  }, [hikeCooldownEndsAt, player?.player_id]);

  const maxAffordableBid = useMemo(() => {
    if (!myTeam) return 0;
    const minSquad = settings?.minSquad ?? 18;
    const remainingSlots = Math.max(0, minSquad - (myTeam.squadCount + 1));
    const reserveNeeded = remainingSlots * 30;
    return Math.max(0, myTeam.remaining_purse - reserveNeeded);
  }, [myTeam, settings]);

  const getBlockReasonForAmount = (amount) => {
    if (!player) return 'Waiting for player';
    if (isPaused) return 'Paused';
    if (!canBid) return 'Bidding closed';
    if (isSpectator) return null;
    if (isHighestBidder) return 'Highest Bidder';

    const minSquad = settings?.minSquad ?? 18;
    const maxSquad = settings?.maxSquad ?? 25;

    if (auctionPhase === 'min_squad_completion' && myTeam?.squadCount >= minSquad) {
      return 'Min Squad Complete';
    }
    if (myTeam?.squadCount >= maxSquad) {
      return `Max Squad (${maxSquad}) Full`;
    }
    if (player.is_overseas && myTeam?.overseasCount >= 8) {
      return '8/8 Overseas Limit';
    }
    if (myTeam && myTeam.remaining_purse < amount) {
      return 'Insufficient Purse';
    }
    if (settings?.maxPlayerPrice > 0 && amount > settings.maxPlayerPrice) {
      return `Max Cap ${formatLakhs(settings.maxPlayerPrice)}`;
    }
    if (amount > maxAffordableBid) {
      const remainingSlots = Math.max(0, minSquad - (myTeam.squadCount + 1));
      return `Reserve ₹${remainingSlots * 30}L`;
    }
    return null;
  };

  const bidBlockReason = getBlockReasonForAmount(nextBid);

  const handleSeamlessBid = async (amount) => {
    const target = amount ?? nextBid;
    if (submitting || getBlockReasonForAmount(target) || isSpectator) return;
    setSubmitting(true);
    try {
      await onBid?.(target);
    } finally {
      setTimeout(() => setSubmitting(false), 180);
    }
  };

  const highestTeam = highestBidderTeamCode ? TEAM_MAP[highestBidderTeamCode] : null;
  const hikeBase = currentBid > 0 ? currentBid : (player?.base_price || 0);

  return (
    <div className="bg-white dark:bg-[#0B1324] border-t border-slate-200 dark:border-slate-800/90">
      {/* Quick Hike Options Row (Owner Only, when live/active) */}
      {!isSpectator && player && (
        <div className="px-3 pt-2 pb-1 sm:px-4 flex items-center gap-1.5 overflow-x-auto">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 shrink-0 mr-0.5">
            Hike:
          </span>
          {HIKE_OPTIONS.map((opt) => {
            const hikeTarget = hikeBase + opt.lakhs;
            const disabled = Boolean(getBlockReasonForAmount(hikeTarget)) || submitting || hikeCooldownSec > 0;
            return (
              <button
                key={opt.lakhs}
                type="button"
                disabled={disabled}
                onClick={() => handleSeamlessBid(hikeTarget)}
                title={
                  hikeCooldownSec > 0
                    ? `Hike cooldown active for all teams (${hikeCooldownSec}s)`
                    : `Jump bid to ${formatLakhs(hikeTarget)}`
                }
                className="touch-manipulation px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700/80 bg-slate-50 dark:bg-[#131E36] hover:border-cyan-400/70 hover:text-cyan-400 disabled:opacity-35 disabled:cursor-not-allowed text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-200 shrink-0 transition"
              >
                {opt.label}
              </button>
            );
          })}
          {hikeCooldownSec > 0 && (
            <span className="ml-auto shrink-0 text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-400 tabular-nums">
              Cooldown {hikeCooldownSec}s
            </span>
          )}
        </div>
      )}

      {/* Main Static Bid Row */}
      <div className="px-3 py-2 sm:px-4 flex items-center justify-between gap-2">
        <div className="shrink-0">
          {isSpectator ? (
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-800 dark:text-slate-200 block">Spectator</span>
              <span className="text-[10px]">View Only</span>
            </div>
          ) : (
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Purse
              <span className="font-display font-bold text-sm tabular-nums text-emerald-400 block leading-tight">
                {formatLakhs(myTeam?.remaining_purse)}
              </span>
            </div>
          )}
        </div>

        {isSpectator ? (
          <button
            type="button"
            onClick={() => lateJoinEnabled && occupiedCount < 10 && (onOpenClaimTeam || onOpenSquads)?.()}
            disabled={!lateJoinEnabled || occupiedCount >= 10}
            className="touch-manipulation flex-1 py-2.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131E36] disabled:opacity-50 text-slate-700 dark:text-slate-200 font-display font-semibold text-xs sm:text-sm transition flex items-center justify-center gap-1.5"
          >
            <Gavel className="w-3.5 h-3.5 shrink-0 opacity-75" />
            <span className="truncate">
              {lateJoinEnabled && occupiedCount < 10
                ? 'Claim a Team to Bid'
                : `Bid ${formatLakhs(nextBid)} (Spectator)`}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleSeamlessBid(nextBid)}
            disabled={Boolean(bidBlockReason) || submitting}
            className="touch-manipulation flex-1 py-2.5 px-3.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:bg-slate-200 dark:disabled:bg-slate-800/90 disabled:text-slate-500 dark:disabled:text-slate-400 disabled:cursor-not-allowed text-slate-950 font-display font-bold text-sm sm:text-base active:scale-[0.98] transition flex items-center justify-center gap-1.5 shadow-sm"
          >
            <Gavel className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {bidBlockReason
                ? bidBlockReason
                : highestTeam
                ? `BID ${formatLakhs(nextBid)} (+${formatLakhs(increment).replace('₹', '')})`
                : `BID ${formatLakhs(nextBid)}`}
            </span>
          </button>
        )}

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenPurseModal}
            className="touch-manipulation p-2.5 rounded-xl border border-slate-300 dark:border-slate-700/80 bg-slate-50 dark:bg-[#131E36] hover:border-cyan-400/50 text-slate-600 dark:text-slate-200 transition"
            title="All Franchises Purse & Squads"
          >
            <Wallet className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenPlayersModal}
            className="touch-manipulation p-2.5 rounded-xl border border-slate-300 dark:border-slate-700/80 bg-slate-50 dark:bg-[#131E36] hover:border-cyan-400/50 text-slate-600 dark:text-slate-200 transition"
            title="View Sets & Players"
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function PlayerCard({
  player,
  currentBid,
  highestBidderTeamCode,
  recentBids = [],
  phaseEndsAt,
  totalDurationSec = 10,
  secondsLeft = 0,
  isPaused = false,
  pausedRemainingMs = null,
  isSpectator = false,
  isWatchlisted = false,
  watchlistGlow = false,
  onToggleWatchlist
}) {
  const [imgError, setImgError] = useState(false);
  const [progress, setProgress] = useState(100);

  useEffect(() => {
    setImgError(false);
  }, [player?.player_id]);

  useEffect(() => {
    const totalMs = Math.max(1000, totalDurationSec * 1000);
    if (isPaused) {
      if (pausedRemainingMs !== null && pausedRemainingMs !== undefined) {
        setProgress(Math.min(100, Math.max(0, (pausedRemainingMs / totalMs) * 100)));
      }
      return;
    }
    if (!phaseEndsAt) {
      setProgress(0);
      return;
    }

    let rafId;
    const endMs = new Date(phaseEndsAt).getTime();

    const tick = () => {
      const rem = Math.max(0, endMs - Date.now());
      const pct = Math.min(100, (rem / totalMs) * 100);
      setProgress(pct);
      if (rem > 0) rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [phaseEndsAt, totalDurationSec, isPaused, pausedRemainingMs]);

  const highestTeam = highestBidderTeamCode ? TEAM_MAP[highestBidderTeamCode] : null;
  const flag = player ? getCountryFlag(player.country_code, player.nationality) : '';
  const isUrgent = !isPaused && secondsLeft > 0 && secondsLeft <= 3;

  return (
    <div
      className={`rounded-xl border bg-white dark:bg-[#0D1526] shadow-sm overflow-hidden transition-shadow duration-300 ${
        watchlistGlow
          ? 'border-amber-400/80 ring-2 ring-amber-400/50 shadow-[0_0_24px_rgba(251,191,36,0.22)]'
          : 'border-slate-200 dark:border-slate-800/90'
      }`}
    >
      <div className="h-1 w-full bg-slate-200 dark:bg-[#060B16] overflow-hidden">
        <div
          className={`h-full transition-colors duration-200 ${
            isPaused ? 'bg-slate-500' : isUrgent ? 'bg-rose-500' : 'bg-cyan-400'
          }`}
          style={{ width: `${progress}%` }}
        />
      </div>

      {!player ? (
        <div className="p-5 text-center">
          <p className="text-sm text-slate-400 animate-pulse">Preparing next player...</p>
        </div>
      ) : (
        <div className="px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-center gap-3.5">
          <div className="relative shrink-0">
            <div className="w-14 h-16 sm:w-16 sm:h-20 rounded-xl bg-slate-100 dark:bg-[#131E36] border border-slate-200 dark:border-slate-700/80 flex items-center justify-center overflow-hidden">
              {player.image_url && !imgError ? (
                <img
                  src={player.image_url}
                  alt={player.name}
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <User className="w-6 h-6 text-slate-400 dark:text-slate-500" />
              )}
            </div>
            <span
              className={`absolute -top-1.5 -right-1.5 px-1.5 py-0.5 rounded-full font-mono font-bold text-[11px] leading-none shadow-md ${
                isPaused
                  ? 'bg-slate-600 text-white'
                  : isUrgent
                  ? 'bg-rose-500 text-white animate-pulse-fast'
                  : 'bg-cyan-400 text-slate-950'
              }`}
            >
              {isPaused ? '||' : `${secondsLeft}s`}
            </span>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-slate-400 mb-0.5">
              <span className="font-semibold text-cyan-500 dark:text-cyan-400">{player.role}</span>
              <span>·</span>
              <span>{flag} {player.nationality}</span>
              <span>·</span>
              <span className="font-mono text-slate-500">{player.set_name}</span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h2 className="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-white truncate leading-tight">
                    {player.name}
                  </h2>
                  {!isSpectator && onToggleWatchlist && (
                    <button
                      type="button"
                      onClick={() => onToggleWatchlist(player.player_id)}
                      className="touch-manipulation p-1 rounded-md hover:bg-slate-800/50 transition shrink-0"
                      title={isWatchlisted ? 'Remove from private watchlist' : 'Add to private watchlist'}
                      aria-label="Toggle watchlist"
                    >
                      <Star
                        className={`w-4 h-4 ${
                          isWatchlisted ? 'fill-amber-400 text-amber-400' : 'text-slate-400 hover:text-amber-300'
                        }`}
                      />
                    </button>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {player.batting_hand}
                  {player.bowling_style && player.bowling_style !== 'N/A' ? ` · ${player.bowling_style}` : ''}
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  {highestTeam ? 'Current' : 'Base'}
                </div>
                <div className="font-display font-bold text-lg sm:text-2xl tabular-nums text-emerald-400 leading-none">
                  {currentBid > 0 ? formatLakhs(currentBid) : formatLakhs(player.base_price)}
                </div>
                {highestTeam && (
                  <span
                    className="inline-block mt-1 text-[10px] font-semibold px-2 py-0.5 rounded"
                    style={{ backgroundColor: highestTeam.color, color: highestTeam.textColor }}
                  >
                    {highestTeam.city}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {player && recentBids.length > 0 && (
        <div className="px-3.5 py-1 sm:px-4 border-t border-slate-200/70 dark:border-slate-800/70 bg-slate-50/50 dark:bg-[#080F1D] flex items-center gap-1.5 overflow-x-auto text-[11px] text-slate-400">
          {recentBids.map((b, idx) => {
            const t = TEAM_MAP[b.teamCode];
            return (
              <span key={`${b.teamCode}-${b.amount}-${idx}`} className="inline-flex items-center gap-1 shrink-0">
                {idx > 0 && <span className="text-slate-600">→</span>}
                <span className="font-medium" style={{ color: t?.color }}>{t?.city}</span>
                <span className="font-mono text-[10px] text-slate-300">{formatLakhs(b.amount)}</span>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
