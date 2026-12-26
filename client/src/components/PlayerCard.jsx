import { useEffect, useMemo, useState } from 'react';
import { Gavel, List, User, Wallet, Star } from 'lucide-react';
import { formatLakhs, getCountryFlag } from '../utils/formatters.js';
import { TEAM_MAP } from '../constants/teams.js';

const HIKE_OPTIONS = [
  { label: '+50 L', lakhs: 50 },
  { label: '+1 Cr', lakhs: 100 },
  { label: '+2 Cr', lakhs: 200 }
];

const SOLD_CONFETTI = Array.from({ length: 12 }, (_, i) => {
  const angle = (i / 12) * Math.PI * 2;
  const dist = 48 + (i % 4) * 20;
  return {
    id: i,
    cx: Math.round(Math.cos(angle) * dist),
    cy: Math.round(Math.sin(angle) * dist + 14),
    cr: (i % 2 === 0 ? 1 : -1) * (150 + i * 24)
  };
});

export function formatPlayerStatsLine(player) {
  const stats = player?.stats;
  if (!stats || !stats.m || Number(stats.m) <= 0) {
    return 'New talent';
  }
  const m = Number(stats.m);
  const r = Number(stats.r || 0);
  const w = Number(stats.w || 0);
  const sr = stats.sr !== null && stats.sr !== undefined ? Math.round(Number(stats.sr)) : null;
  const econ = stats.econ !== null && stats.econ !== undefined ? Number(stats.econ).toFixed(1) : null;
  const role = player.role || '';

  const fmtInt = (n) => Number(n).toLocaleString('en-US');

  if (m >= 1 && m <= 9) {
    if (role === 'Batter' || role === 'Wicket-Keeper') {
      return `New · ${m} M · ${fmtInt(r)} R`;
    }
    if (w > 0) {
      return `New · ${m} M · ${w} W`;
    }
    if (r > 0) {
      return `New · ${m} M · ${fmtInt(r)} R`;
    }
    return `New · ${m} M · 0 W`;
  }

  if (role === 'All-Rounder') {
    return `T20 · ${fmtInt(r)} R · SR ${sr ?? '-'} · ${w} W`;
  }
  if (role === 'Fast Bowler' || role === 'Spinner' || role === 'Bowler') {
    return `T20 · ${m} M · ${w} W · E ${econ ?? '-'}`;
  }
  return `T20 · ${m} M · ${fmtInt(r)} R · SR ${sr ?? '-'}`;
}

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
    const max15CrPlayers = settings?.max15CrPlayers === undefined ? 3 : Number(settings.max15CrPlayers || 0);
    const max20CrPlayers = settings?.max20CrPlayers === undefined ? 1 : Number(settings.max20CrPlayers || 0);
    const mySquad = myTeam?.squad || [];

    if (auctionPhase === 'min_squad_completion' && myTeam?.squadCount >= minSquad) {
      return 'Min Squad Complete';
    }
    if (myTeam?.squadCount >= maxSquad) {
      return `Max Squad (${maxSquad}) Full`;
    }
    if (player.is_overseas && myTeam?.overseasCount >= 8) {
      return '8/8 Overseas Limit';
    }
    if (amount >= 2000 && max20CrPlayers > 0) {
      const c20 = mySquad.filter((p) => Number(p.sold_price || 0) >= 2000).length;
      if (c20 >= max20CrPlayers) return `Max ₹20Cr+ (${max20CrPlayers})`;
    }
    if (amount >= 1500 && max15CrPlayers > 0) {
      const c15 = mySquad.filter((p) => Number(p.sold_price || 0) >= 1500).length;
      if (c15 >= max15CrPlayers) return `Max ₹15Cr+ (${max15CrPlayers})`;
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

  const max15Cap = settings?.max15CrPlayers === undefined ? 3 : Number(settings.max15CrPlayers || 0);
  const max20Cap = settings?.max20CrPlayers === undefined ? 1 : Number(settings.max20CrPlayers || 0);
  const mySquadList = myTeam?.squad || [];
  const used15 = mySquadList.filter((p) => Number(p.sold_price || 0) >= 1500).length;
  const used20 = mySquadList.filter((p) => Number(p.sold_price || 0) >= 2000).length;
  const left15 = Math.max(0, max15Cap - used15);
  const left20 = Math.max(0, max20Cap - used20);
  const maxSafeBid =
    settings?.maxPlayerPrice > 0 ? Math.min(maxAffordableBid, settings.maxPlayerPrice) : maxAffordableBid;

  return (
    <div className="bg-[var(--bg-card)] border-t border-[var(--border-subtle)]">
      {!isSpectator && myTeam && (
        <div className="px-2.5 py-0.5 sm:px-3.5 bg-[var(--bg-surface)]/80 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[10px] font-mono text-[var(--text-muted)]">
          <span className="truncate">
            Max Safe:{' '}
            <strong className="text-[var(--accent-price)]">{formatLakhs(maxSafeBid)}</strong>
          </span>
          <span className="shrink-0 flex items-center gap-2">
            {max15Cap > 0 && (
              <span>
                ₹15Cr+ <strong className={left15 === 0 ? 'text-[var(--accent-primary)]' : 'text-[var(--text-main)]'}>{left15}/{max15Cap}</strong>
              </span>
            )}
            {max20Cap > 0 && (
              <span>
                ₹20Cr+ <strong className={left20 === 0 ? 'text-[var(--accent-primary)]' : 'text-[var(--text-main)]'}>{left20}/{max20Cap}</strong>
              </span>
            )}
          </span>
        </div>
      )}
      {!isSpectator && player && (
        <div className="px-2.5 pt-1.5 pb-1 sm:px-3.5 flex items-center gap-1.5 overflow-x-auto">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] shrink-0 mr-0.5">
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
                className="touch-manipulation px-2 py-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-tab)] hover:text-[var(--accent-tab)] disabled:opacity-35 disabled:cursor-not-allowed text-[11px] font-mono font-semibold text-[var(--text-main)] shrink-0 transition"
              >
                {opt.label}
              </button>
            );
          })}
          {hikeCooldownSec > 0 && (
            <span className="ml-auto shrink-0 text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[var(--accent-primary)]/20 border border-[var(--accent-primary)]/40 text-[var(--accent-primary)] tabular-nums">
              {hikeCooldownSec}s
            </span>
          )}
        </div>
      )}

      <div className="px-2.5 py-1.5 sm:px-3.5 flex items-center justify-between gap-2">
        <div className="shrink-0">
          {isSpectator ? (
            <div className="text-[11px] text-[var(--text-muted)]">
              <span className="font-semibold text-[var(--text-main)] block">Spectator</span>
              <span className="text-[10px]">View Only</span>
            </div>
          ) : (
            <div className="text-[10px] text-[var(--text-muted)] leading-tight">
              Purse
              <span className="font-price font-bold text-base tabular-nums text-[var(--accent-price)] block leading-none mt-0.5">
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
            className="touch-manipulation flex-1 py-2.5 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] disabled:opacity-50 text-[var(--text-main)] font-display font-semibold text-sm transition flex items-center justify-center gap-1.5"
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
            className="touch-manipulation flex-1 py-2.5 px-3 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] disabled:bg-[var(--bg-surface)] disabled:text-[var(--text-muted)] disabled:cursor-not-allowed text-black font-display font-bold text-base active:scale-[0.98] transition flex items-center justify-center gap-1.5 shadow-sm"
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
            className="touch-manipulation px-2 py-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-tab)] text-[var(--text-main)] transition flex flex-col items-center justify-center min-w-[42px]"
            title="All Franchises Purse & Squads"
          >
            <Wallet className="w-3.5 h-3.5 text-[var(--accent-price)]" />
            <span className="text-[9px] font-medium leading-tight mt-0.5 text-[var(--text-muted)]">Purse</span>
          </button>
          <button
            type="button"
            onClick={onOpenPlayersModal}
            className="touch-manipulation px-2 py-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-tab)] text-[var(--text-main)] transition flex flex-col items-center justify-center min-w-[42px]"
            title="View Sets & Players"
          >
            <List className="w-3.5 h-3.5 text-[var(--accent-tab)]" />
            <span className="text-[9px] font-medium leading-tight mt-0.5 text-[var(--text-muted)]">Sets</span>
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
  myTeamCode = null,
  saleOutcome = null,
  recentBids = [],
  phaseEndsAt,
  serverClockOffsetMs = 0,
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
      const correctedNow = Date.now() + serverClockOffsetMs;
      const rem = Math.max(0, endMs - correctedNow);
      const pct = Math.min(100, (rem / totalMs) * 100);
      setProgress(pct);
      if (rem > 0) rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [phaseEndsAt, serverClockOffsetMs, totalDurationSec, isPaused, pausedRemainingMs]);

  const highestTeam = highestBidderTeamCode ? TEAM_MAP[highestBidderTeamCode] : null;
  const flag = player ? getCountryFlag(player.country_code, player.nationality) : '';
  const isUrgent = !isPaused && secondsLeft > 0 && secondsLeft <= 3;
  const statsLine = useMemo(() => (player ? formatPlayerStatsLine(player) : ''), [player]);

  const isLeading = Boolean(!isSpectator && myTeamCode && highestBidderTeamCode === myTeamCode);
  const isOutbid = Boolean(!isSpectator && myTeamCode && highestBidderTeamCode && highestBidderTeamCode !== myTeamCode);

  const soldTeam = saleOutcome?.teamCode ? TEAM_MAP[saleOutcome.teamCode] : null;
  const soldAccent = soldTeam?.color || '#F4A261';

  return (
    <div
      className={`rounded-xl border bg-[var(--bg-card)] shadow-sm overflow-hidden transition-shadow duration-300 ${
        saleOutcome?.type === 'sold'
          ? 'animate-card-shake'
          : watchlistGlow
          ? 'border-[var(--accent-price)] ring-2 ring-[var(--accent-price)]/50'
          : 'border-[var(--border-subtle)]'
      }`}
      style={saleOutcome?.type === 'sold' ? { borderColor: soldAccent } : undefined}
    >
      <div className="h-1 w-full bg-[var(--bg-surface)] overflow-hidden">
        <div
          className={`h-full transition-colors duration-200 ${
            saleOutcome
              ? 'bg-[var(--accent-tab)]'
              : isPaused
              ? 'bg-[var(--text-muted)]'
              : isUrgent
              ? 'bg-[var(--accent-primary)]'
              : 'bg-[var(--accent-tab)]'
          }`}
          style={{
            width: saleOutcome ? '100%' : `${progress}%`,
            backgroundColor: saleOutcome?.type === 'sold' ? soldAccent : undefined
          }}
        />
      </div>

      {/* Fixed card body height so SOLD animation & live player card never shift layout or push chat */}
      <div className="relative h-[116px] sm:h-[124px] px-3 py-2 sm:px-4 sm:py-2.5 flex flex-col justify-center overflow-hidden">
        {saleOutcome ? (
          <div key={`outcome-${saleOutcome.type}-${saleOutcome.player?.id || saleOutcome.player?.player_id || 'x'}`} className="relative w-full flex items-center justify-between gap-2.5">
            {saleOutcome.type === 'sold' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
                {SOLD_CONFETTI.map((p) => (
                  <span
                    key={p.id}
                    style={{
                      '--cx': `${p.cx}px`,
                      '--cy': `${p.cy}px`,
                      '--cr': `${p.cr}deg`,
                      backgroundColor: p.id % 3 === 0 ? soldAccent : p.id % 3 === 1 ? '#E9C46A' : '#2A9D8F'
                    }}
                    className="absolute w-1.5 h-2 rounded-[2px] animate-confetti"
                  />
                ))}
              </div>
            )}

            <div className="relative flex items-center gap-2.5 min-w-0">
              <div className="w-12 h-14 sm:w-14 sm:h-16 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center overflow-hidden shrink-0">
                {saleOutcome.player?.image_url ? (
                  <img
                    src={saleOutcome.player.image_url}
                    alt={saleOutcome.player.name}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <User className="w-5 h-5 text-[var(--text-muted)]" />
                )}
              </div>

              <div className="min-w-0">
                {saleOutcome.type === 'sold' ? (
                  <div className="flex items-center gap-1.5">
                    <Gavel className="w-5 h-5 animate-hammer-swing shrink-0" style={{ color: soldAccent }} />
                    <span
                      className="animate-stamp-slam inline-block px-2 py-0.5 rounded border-2 font-display font-bold text-sm tracking-wider uppercase leading-none"
                      style={{ borderColor: soldAccent, color: soldAccent }}
                    >
                      SOLD!
                    </span>
                  </div>
                ) : (
                  <span className="animate-stamp-slam inline-block px-2 py-0.5 rounded border-2 border-[var(--text-muted)] text-[var(--text-muted)] font-display font-bold text-sm tracking-wider uppercase leading-none">
                    UNSOLD
                  </span>
                )}

                <h2 className="font-display font-bold text-lg sm:text-xl text-[var(--text-main)] truncate leading-tight mt-1">
                  {saleOutcome.player?.name}
                </h2>
                {saleOutcome.type === 'sold' && soldTeam ? (
                  <span
                    className="inline-block mt-0.5 text-[10px] font-bold px-2 py-0.5 rounded"
                    style={{ backgroundColor: soldTeam.color, color: soldTeam.textColor }}
                  >
                    {soldTeam.city}
                  </span>
                ) : (
                  <span className="text-[11px] text-[var(--text-muted)] block mt-0.5">
                    Moves to Unsold round
                  </span>
                )}
              </div>
            </div>

            {saleOutcome.type === 'sold' && (
              <div className="relative text-right shrink-0">
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Final Price</div>
                <div className="font-price font-bold text-2xl sm:text-3xl tabular-nums text-[var(--accent-price)] leading-none mt-0.5">
                  {formatLakhs(saleOutcome.price)}
                </div>
              </div>
            )}
          </div>
        ) : !player ? (
          <div className="w-full text-center text-xs text-[var(--text-muted)]">
            Waiting for next player...
          </div>
        ) : (
          <div className="w-full flex flex-col gap-1">
            <div className="w-full flex items-center gap-2.5">
              <div className="relative shrink-0">
                <div className="w-12 h-14 sm:w-14 sm:h-16 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center overflow-hidden">
                  {player.image_url && !imgError ? (
                    <img
                      src={player.image_url}
                      alt={player.name}
                      onError={() => setImgError(true)}
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <User className="w-5 h-5 text-[var(--text-muted)]" />
                  )}
                </div>
                <span
                  className={`absolute -top-1.5 -right-1.5 px-1.5 py-0.5 rounded-full font-mono font-bold text-[11px] leading-none shadow-md ${
                    isPaused
                      ? 'bg-[var(--bg-surface)] text-[var(--text-main)] border border-[var(--border-subtle)]'
                      : isUrgent
                      ? 'bg-[var(--accent-primary)] text-black animate-pulse-fast'
                      : 'bg-[var(--accent-tab)] text-white'
                  }`}
                >
                  {isPaused ? '||' : `${secondsLeft}s`}
                </span>
              </div>

              <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1 text-[11px] text-[var(--text-muted)] truncate">
                    <span className="font-semibold text-[var(--accent-tab)] shrink-0">{player.role}</span>
                    <span>·</span>
                    <span className="truncate">{flag} {player.nationality}</span>
                    <span>·</span>
                    <span className="font-mono shrink-0">{player.set_name}</span>
                  </div>

                  <div className="flex items-center gap-1 min-w-0 mt-0.5">
                    <h2 className="font-display font-bold text-lg sm:text-xl text-[var(--text-main)] truncate leading-tight">
                      {player.name}
                    </h2>
                    {!isSpectator && onToggleWatchlist && (
                      <button
                        type="button"
                        onClick={() => onToggleWatchlist(player.player_id)}
                        className="touch-manipulation p-0.5 rounded hover:bg-[var(--bg-surface)] transition shrink-0"
                        title={isWatchlisted ? 'Remove from private watchlist' : 'Add to private watchlist'}
                        aria-label="Toggle watchlist"
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${
                            isWatchlisted ? 'fill-[var(--accent-price)] text-[var(--accent-price)]' : 'text-[var(--text-muted)]'
                          }`}
                        />
                      </button>
                    )}
                  </div>

                  <div className="text-[11px] text-[var(--text-muted)] truncate leading-tight mt-0.5">
                    {player.batting_hand}
                    {player.bowling_style && player.bowling_style !== 'N/A' ? ` · ${player.bowling_style}` : ''}
                  </div>
                </div>

                <div className="text-right shrink-0 flex flex-col items-end">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] leading-none">
                    {highestTeam ? 'Current Bid' : 'Base'}
                  </div>
                  <div className="font-price font-bold text-xl sm:text-2xl tabular-nums text-[var(--accent-price)] leading-none mt-0.5">
                    {currentBid > 0 ? formatLakhs(currentBid) : formatLakhs(player.base_price)}
                  </div>
                  {highestTeam && (
                    <div className="mt-1 flex items-center gap-1 justify-end flex-nowrap">
                      <span
                        className="text-[10px] font-bold px-1.5 py-0.5 rounded leading-none"
                        style={{ backgroundColor: highestTeam.color, color: highestTeam.textColor }}
                      >
                        {highestTeam.city}
                      </span>
                      {isLeading && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded leading-none bg-[var(--accent-tab)] text-white">
                          You're leading
                        </span>
                      )}
                      {isOutbid && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded leading-none bg-[#EF4444] text-black">
                          Outbid
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="text-[11px] text-[var(--text-muted)] whitespace-nowrap truncate leading-none pt-0.5">
              {statsLine}
            </div>
          </div>
        )}
      </div>

      {/* Fixed height recent bids strip so card never jumps in height */}
      <div className="h-[26px] px-3 sm:px-4 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center gap-1.5 overflow-x-auto text-[11px] text-[var(--text-muted)]">
        {player && !saleOutcome && recentBids.length > 0 ? (
          recentBids.map((b, idx) => {
            const t = TEAM_MAP[b.teamCode];
            return (
              <span key={`${b.teamCode}-${b.amount}-${idx}`} className="inline-flex items-center gap-1 shrink-0">
                {idx > 0 && <span className="opacity-50">→</span>}
                <span className="font-semibold" style={{ color: t?.color }}>{t?.city}</span>
                <span className="font-mono text-[10px] text-[var(--text-price)]">{formatLakhs(b.amount)}</span>
              </span>
            );
          })
        ) : (
          <span className="text-[10px] opacity-70 truncate">
            {saleOutcome ? 'Loading next player...' : player ? `Set ${player.set_name} · Base ${formatLakhs(player.base_price)}` : ''}
          </span>
        )}
      </div>
    </div>
  );
}
