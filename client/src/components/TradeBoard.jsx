import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  X,
  RefreshCw,
  ArrowRight,
  Lock,
  Info
} from 'lucide-react';
import { TEAM_MAP } from '../constants/teams.js';
import { formatLakhs } from '../utils/formatters.js';

const CASH_CHIPS = [
  { label: '+50L', lakhs: 50 },
  { label: '+1 Cr', lakhs: 100 },
  { label: '+2 Cr', lakhs: 200 },
  { label: '+5 Cr', lakhs: 500 }
];

function computeTeamFinancials({
  team,
  givingPlayers,
  receivingPlayers,
  cashPaid,
  cashReceived
}) {
  const givenValue = givingPlayers.reduce((sum, p) => sum + Number(p.sold_price ?? p.original_price ?? 0), 0);
  const receivedValue = receivingPlayers.reduce((sum, p) => sum + Number(p.sold_price ?? p.original_price ?? 0), 0);
  const cPaid = Number(cashPaid || 0);
  const cRec = Number(cashReceived || 0);

  let mode = 'player_swap';
  let netDelta = cRec - cPaid;
  let buyoutPaid = 0;
  let buyoutReceived = 0;

  if (givingPlayers.length === 0 && receivingPlayers.length > 0) {
    mode = 'all_cash_buy';
    buyoutPaid = receivedValue;
    netDelta = -receivedValue;
  } else if (givingPlayers.length > 0 && receivingPlayers.length === 0) {
    mode = 'all_cash_sale';
    buyoutReceived = givenValue;
    netDelta = givenValue;
  }

  const oldPurse = Number(team?.remaining_purse || 0);
  const newPurse = oldPurse + netDelta;

  return {
    mode,
    givenValue,
    receivedValue,
    buyoutPaid,
    buyoutReceived,
    cashPaid: cPaid,
    cashReceived: cRec,
    netDelta,
    oldPurse,
    newPurse
  };
}

function PurseDeltaLabel({ delta }) {
  if (delta > 0) {
    return (
      <span className="font-semibold text-[var(--accent-tab)]">
        increases by {formatLakhs(delta)}
      </span>
    );
  }
  if (delta < 0) {
    return (
      <span className="font-semibold text-[var(--accent-primary)]">
        decreases by {formatLakhs(Math.abs(delta))}
      </span>
    );
  }
  return <span className="font-semibold text-[var(--text-muted)]">remains unchanged</span>;
}

function SideSummaryCard({ title, team, givingPlayers, receivingPlayers, financials, showAfterPurse = true }) {
  return (
    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2 text-xs">
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="px-2 py-0.5 rounded text-[11px] font-bold shrink-0"
            style={{ backgroundColor: team?.color, color: team?.textColor }}
          >
            {team?.city || team?.team_code}
          </span>
          <span className="font-display font-bold text-[var(--text-main)] truncate">{title}</span>
        </div>
        {financials.netDelta !== 0 && (
          <span
            className={`font-mono font-bold px-2 py-0.5 rounded text-[11px] shrink-0 ${
              financials.netDelta > 0
                ? 'bg-[var(--accent-tab)]/20 text-[var(--accent-tab)]'
                : 'bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]'
            }`}
          >
            {financials.netDelta > 0 ? `+${formatLakhs(financials.netDelta)}` : `-${formatLakhs(Math.abs(financials.netDelta))}`}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">Giving</div>
          <ul className="space-y-0.5">
            {givingPlayers.map((p) => (
              <li key={p.player_id} className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-200">
                <span className="truncate">{p.name}</span>
                <span className="font-mono text-slate-400 shrink-0">{formatLakhs(p.sold_price ?? p.original_price)}</span>
              </li>
            ))}
            {financials.buyoutPaid > 0 && (
              <li className="flex items-center justify-between gap-2 text-[var(--accent-primary)] font-medium">
                <span>All-cash buyout</span>
                <span className="font-mono shrink-0">{formatLakhs(financials.buyoutPaid)}</span>
              </li>
            )}
            {financials.mode === 'player_swap' && financials.cashPaid > 0 && (
              <li className="flex items-center justify-between gap-2 text-amber-400 font-medium">
                <span>Additional cash</span>
                <span className="font-mono shrink-0">{formatLakhs(financials.cashPaid)}</span>
              </li>
            )}
            {givingPlayers.length === 0 && financials.buyoutPaid === 0 && financials.cashPaid === 0 && (
              <li className="text-slate-500 italic">None</li>
            )}
          </ul>
        </div>

        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">Receiving</div>
          <ul className="space-y-0.5">
            {receivingPlayers.map((p) => (
              <li key={p.player_id} className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-200">
                <span className="truncate">{p.name}</span>
                <span className="font-mono text-emerald-400 shrink-0">{formatLakhs(p.sold_price ?? p.original_price)}</span>
              </li>
            ))}
            {financials.buyoutReceived > 0 && (
              <li className="flex items-center justify-between gap-2 text-emerald-400 font-medium">
                <span>All-cash buyout</span>
                <span className="font-mono shrink-0">{formatLakhs(financials.buyoutReceived)}</span>
              </li>
            )}
            {financials.mode === 'player_swap' && financials.cashReceived > 0 && (
              <li className="flex items-center justify-between gap-2 text-emerald-400 font-medium">
                <span>Additional cash</span>
                <span className="font-mono shrink-0">{formatLakhs(financials.cashReceived)}</span>
              </li>
            )}
            {receivingPlayers.length === 0 && financials.buyoutReceived === 0 && financials.cashReceived === 0 && (
              <li className="text-slate-500 italic">None</li>
            )}
          </ul>
        </div>
      </div>

      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
        {financials.mode === 'player_swap' ? (
          <>
            <div className="flex justify-between">
              <span>Player swap purse diff:</span>
              <span className="font-mono text-slate-800 dark:text-slate-200">₹0 (User cash only)</span>
            </div>
            {financials.cashPaid > 0 && (
              <div className="flex justify-between text-amber-400">
                <span>Additional cash paid:</span>
                <span className="font-mono">-{formatLakhs(financials.cashPaid)}</span>
              </div>
            )}
            {financials.cashReceived > 0 && (
              <div className="flex justify-between text-emerald-400">
                <span>Additional cash received:</span>
                <span className="font-mono">+{formatLakhs(financials.cashReceived)}</span>
              </div>
            )}
          </>
        ) : (
          <div className="flex justify-between">
            <span>Bought-price cash transfer:</span>
            <span className="font-mono text-slate-800 dark:text-slate-200">
              {financials.buyoutPaid > 0 ? `-${formatLakhs(financials.buyoutPaid)}` : `+${formatLakhs(financials.buyoutReceived)}`}
            </span>
          </div>
        )}
        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-main)]">
          <span>
            Purse <PurseDeltaLabel delta={financials.netDelta} />
          </span>
          {showAfterPurse && (
            <span className="font-mono text-[11px] text-[var(--text-muted)]">
              {formatLakhs(financials.oldPurse)} <ArrowRight className="w-3 h-3 inline mx-0.5" />{' '}
              <strong className={financials.newPurse < 0 ? 'text-[var(--accent-primary)]' : 'text-[var(--accent-price)]'}>
                {formatLakhs(financials.newPurse)}
              </strong>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export default function TradeBoard({
  teams = [],
  trades = [],
  roomPlayers = [],
  settings,
  myTeamCode,
  isSpectator,
  onProposeTrade,
  onRespondTrade
}) {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [targetTeam, setTargetTeam] = useState('');
  const [offerPlayerIds, setOfferPlayerIds] = useState([]);
  const [requestPlayerIds, setRequestPlayerIds] = useState([]);
  const [cashDirection, setCashDirection] = useState('none'); // 'none' | 'me_to_them' | 'them_to_me'
  const [cashLakhs, setCashLakhs] = useState(0);
  const [cashInputCr, setCashInputCr] = useState('');
  const [counteringTradeId, setCounteringTradeId] = useState(null);
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'pending' | 'completed' | 'rejected'
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const myTeam = teams.find((t) => t.team_code === myTeamCode);
  const otherOccupiedTeams = teams.filter((t) => t.team_code !== myTeamCode && t.owner_session_id);
  const selectedTarget = teams.find((t) => t.team_code === targetTeam);

  const playerMap = useMemo(
    () => Object.fromEntries(roomPlayers.map((p) => [p.player_id, p])),
    [roomPlayers]
  );

  // Players locked in an active pending trade (excluding the trade being countered)
  const pendingLockedPlayerIds = useMemo(() => {
    const locked = new Set();
    for (const tr of trades) {
      if (tr.status === 'pending' && tr.id !== counteringTradeId) {
        for (const id of tr.offer_player_ids || []) locked.add(id);
        for (const id of tr.request_player_ids || []) locked.add(id);
      }
    }
    return locked;
  }, [trades, counteringTradeId]);

  const availableForTrade = roomPlayers.filter((p) => p.status === 'sold' && p.available_for_trade);

  const toggleId = (list, setList, id) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const setCashValue = (lakhs) => {
    const clean = Math.max(0, Math.round(lakhs));
    setCashLakhs(clean);
    setCashInputCr(clean > 0 ? String(Number((clean / 100).toFixed(2))) : '');
  };

  const handleCashCrChange = (val) => {
    setCashInputCr(val);
    if (val === '' || Number.isNaN(Number(val))) {
      setCashLakhs(0);
      return;
    }
    setCashLakhs(Math.max(0, Math.round(Number(val) * 100)));
  };

  const offeredPlayers = useMemo(
    () => offerPlayerIds.map((id) => playerMap[id]).filter(Boolean),
    [offerPlayerIds, playerMap]
  );
  const requestedPlayers = useMemo(
    () => requestPlayerIds.map((id) => playerMap[id]).filter(Boolean),
    [requestPlayerIds, playerMap]
  );

  const isPlayerSwap = offerPlayerIds.length > 0 && requestPlayerIds.length > 0;
  const isAllCashTrade =
    (offerPlayerIds.length === 0 && requestPlayerIds.length > 0) ||
    (offerPlayerIds.length > 0 && requestPlayerIds.length === 0);

  const offerCash = isPlayerSwap && cashDirection === 'me_to_them' ? cashLakhs : 0;
  const requestCash = isPlayerSwap && cashDirection === 'them_to_me' ? cashLakhs : 0;

  const myPreview = useMemo(
    () =>
      computeTeamFinancials({
        team: myTeam,
        givingPlayers: offeredPlayers,
        receivingPlayers: requestedPlayers,
        cashPaid: offerCash,
        cashReceived: requestCash
      }),
    [myTeam, offeredPlayers, requestedPlayers, offerCash, requestCash]
  );

  const targetPreview = useMemo(
    () =>
      computeTeamFinancials({
        team: selectedTarget,
        givingPlayers: requestedPlayers,
        receivingPlayers: offeredPlayers,
        cashPaid: requestCash,
        cashReceived: offerCash
      }),
    [selectedTarget, requestedPlayers, offeredPlayers, requestCash, offerCash]
  );

  // Pre-flight client validation hint so user understands before clicking send
  const builderWarning = useMemo(() => {
    if (!myTeam || !selectedTarget) return '';
    if (offerPlayerIds.length === 0 && requestPlayerIds.length === 0) {
      return 'Select at least 1 player to swap or transfer in an all-cash bought-price trade.';
    }
    const maxSquad = settings?.maxSquad ?? 25;
    const myNewSize = myTeam.squadCount - offeredPlayers.length + requestedPlayers.length;
    const targetNewSize = selectedTarget.squadCount - requestedPlayers.length + offeredPlayers.length;
    if (myNewSize > maxSquad) return `${myTeam.city} would exceed max squad limit (${maxSquad}).`;
    if (targetNewSize > maxSquad) return `${selectedTarget.city} would exceed max squad limit (${maxSquad}).`;

    const myNewOs =
      myTeam.overseasCount -
      offeredPlayers.filter((p) => p.is_overseas).length +
      requestedPlayers.filter((p) => p.is_overseas).length;
    const targetNewOs =
      selectedTarget.overseasCount -
      requestedPlayers.filter((p) => p.is_overseas).length +
      offeredPlayers.filter((p) => p.is_overseas).length;
    if (myNewOs > 8) return `${myTeam.city} would exceed the 8 overseas players limit.`;
    if (targetNewOs > 8) return `${selectedTarget.city} would exceed the 8 overseas players limit.`;

    if (myPreview.newPurse < 0) return `${myTeam.city} does not have enough purse for this trade.`;
    if (targetPreview.newPurse < 0) return `${selectedTarget.city} does not have enough purse for this trade.`;
    return '';
  }, [myTeam, selectedTarget, offerPlayerIds, requestPlayerIds, offeredPlayers, requestedPlayers, myPreview, targetPreview, settings]);

  const resetForm = () => {
    setOfferPlayerIds([]);
    setRequestPlayerIds([]);
    setCashDirection('none');
    setCashLakhs(0);
    setCashInputCr('');
    setTargetTeam('');
    setCounteringTradeId(null);
    setError('');
    setIsFormOpen(false);
  };

  const handlePropose = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await onProposeTrade({
        targetTeam,
        offerPlayerIds,
        offerCash,
        requestPlayerIds,
        requestCash,
        parentTradeId: counteringTradeId
      });
      resetForm();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const startCounter = (trade) => {
    setCounteringTradeId(trade.id);
    setTargetTeam(trade.proposer_team);
    setOfferPlayerIds(trade.request_player_ids || []);
    setRequestPlayerIds(trade.offer_player_ids || []);
    if ((trade.request_cash || 0) > 0) {
      setCashDirection('me_to_them');
      setCashValue(trade.request_cash);
    } else if ((trade.offer_cash || 0) > 0) {
      setCashDirection('them_to_me');
      setCashValue(trade.offer_cash);
    } else {
      setCashDirection('none');
      setCashValue(0);
    }
    setError('');
    setIsFormOpen(true);
  };

  const filteredTrades = useMemo(() => {
    if (filterTab === 'pending') return trades.filter((t) => t.status === 'pending');
    if (filterTab === 'completed') return trades.filter((t) => t.status === 'accepted');
    if (filterTab === 'rejected') return trades.filter((t) => t.status === 'rejected' || t.status === 'cancelled' || t.status === 'countered');
    return trades;
  }, [trades, filterTab]);

  const sortedTargetSquad = useMemo(() => {
    if (!selectedTarget) return [];
    return [...selectedTarget.squad].sort((a, b) => Number(Boolean(b.available_for_trade)) - Number(Boolean(a.available_for_trade)));
  }, [selectedTarget]);

  return (
    <div className="space-y-3.5">
      {/* Available for Trade Players */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h3 className="font-display font-bold text-xs uppercase tracking-wider text-[var(--text-muted)]">
            Available for Trade ({availableForTrade.length})
          </h3>
          <span className="text-[11px] text-[var(--text-muted)]">Any squad player can also be requested</span>
        </div>
        {availableForTrade.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">No players marked available for trade yet.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {availableForTrade.map((p) => {
              const t = TEAM_MAP[p.team_code];
              return (
                <button
                  key={p.player_id}
                  type="button"
                  onClick={() => {
                    if (isSpectator || p.team_code === myTeamCode) return;
                    setTargetTeam(p.team_code);
                    setRequestPlayerIds([p.player_id]);
                    setIsFormOpen(true);
                  }}
                  className="px-2.5 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-tab)] text-xs flex items-center gap-2 transition"
                >
                  <span
                    className="font-semibold px-1.5 py-0.5 rounded text-[10px]"
                    style={{ backgroundColor: t?.color, color: t?.textColor }}
                  >
                    {t?.city}
                  </span>
                  <span className="font-medium text-[var(--text-main)]">{p.name}</span>
                  <span className="text-[var(--accent-price)] font-mono text-[11px]">{formatLakhs(p.sold_price)}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Two-Column Trade Builder */}
      {!isSpectator && myTeam && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-sm text-[var(--text-main)] flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-[var(--accent-tab)]" />
                {counteringTradeId ? 'Counteroffer Builder' : 'Trade Builder'}
              </h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                Player swaps exchange players with ₹0 purse change unless you add optional cash. One-sided selections trade strictly at bought price.
              </p>
            </div>
            {isFormOpen ? (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium px-2.5 py-1 rounded-md border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)]"
              >
                Close
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsFormOpen(true)}
                className="touch-manipulation px-3.5 py-1.5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-black font-semibold text-xs transition shrink-0"
              >
                + New Trade Offer
              </button>
            )}
          </div>

          {isFormOpen && (
            <form onSubmit={handlePropose} className="space-y-3.5 pt-3 border-t border-[var(--border-subtle)]">
              {error && (
                <div className="p-2.5 rounded-lg bg-[var(--accent-primary)]/15 border border-[var(--accent-primary)]/40 text-[var(--accent-primary)] text-xs">
                  {error}
                </div>
              )}

              {/* Step 1: Select Opponent Team */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                  Step 1 · Select Opponent Team
                </label>
                {otherOccupiedTeams.length === 0 ? (
                  <p className="text-xs text-[var(--accent-price)]">No other occupied franchises available to trade with yet.</p>
                ) : (
                  <select
                    value={targetTeam}
                    onChange={(e) => {
                      setTargetTeam(e.target.value);
                      setRequestPlayerIds([]);
                    }}
                    required
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-main)]"
                  >
                    <option value="">Choose opponent franchise...</option>
                    {otherOccupiedTeams.map((t) => (
                      <option key={t.team_code} value={t.team_code}>
                        {t.city} — {t.squadCount} players · Purse: {formatLakhs(t.remaining_purse)}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {targetTeam && selectedTarget && (
                <>
                  {/* Steps 2 & 3: Clear Team A vs Team B Two-Column Selection */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {/* TEAM A — YOUR TEAM */}
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080F1D] overflow-hidden flex flex-col">
                      <div
                        className="px-3 py-2 flex items-center justify-between gap-2"
                        style={{ backgroundColor: myTeam.color, color: myTeam.textColor }}
                      >
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider opacity-85">
                            TEAM A — YOUR TEAM
                          </div>
                          <div className="font-display font-bold text-sm leading-tight">{myTeam.city}</div>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] uppercase opacity-80">Purse</div>
                          <div className="font-mono font-bold text-xs">{formatLakhs(myTeam.remaining_purse)}</div>
                        </div>
                      </div>

                      <div className="p-2.5 flex items-center justify-between text-[11px] border-b border-slate-200 dark:border-slate-800">
                        <span className="text-slate-400">Step 2 · Players You Give ({offerPlayerIds.length})</span>
                        <span className="font-mono font-semibold text-emerald-400">
                          {formatLakhs(myPreview.givenValue)}
                        </span>
                      </div>

                      <div className="p-2 max-h-48 overflow-y-auto divide-y divide-slate-200/60 dark:divide-slate-800/60">
                        {myTeam.squad.length === 0 ? (
                          <p className="text-xs text-slate-500 p-2">You have no players in your squad yet.</p>
                        ) : (
                          myTeam.squad.map((p) => {
                            const isLocked = pendingLockedPlayerIds.has(p.player_id);
                            const isChecked = offerPlayerIds.includes(p.player_id);
                            return (
                              <label
                                key={p.player_id}
                                className={`flex items-center gap-2 text-xs py-1.5 px-1.5 rounded ${
                                  isLocked ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer hover:bg-slate-800/30'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  disabled={isLocked}
                                  checked={isChecked}
                                  onChange={() => toggleId(offerPlayerIds, setOfferPlayerIds, p.player_id)}
                                  className="rounded accent-cyan-400"
                                />
                                <span className="text-slate-800 dark:text-slate-100 font-medium truncate">
                                  {p.name}
                                </span>
                                {p.is_overseas && (
                                  <span className="text-[9px] px-1 rounded bg-violet-500/20 text-violet-300 shrink-0">OS</span>
                                )}
                                {isLocked && (
                                  <Lock className="w-3 h-3 text-amber-400 shrink-0" title="In pending trade" />
                                )}
                                <span className="ml-auto font-mono font-semibold text-emerald-400 shrink-0">
                                  {formatLakhs(p.sold_price)}
                                </span>
                              </label>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* TEAM B — OPPONENT TEAM */}
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080F1D] overflow-hidden flex flex-col">
                      <div
                        className="px-3 py-2 flex items-center justify-between gap-2"
                        style={{ backgroundColor: selectedTarget.color, color: selectedTarget.textColor }}
                      >
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider opacity-85">
                            TEAM B — OPPONENT TEAM
                          </div>
                          <div className="font-display font-bold text-sm leading-tight">{selectedTarget.city}</div>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] uppercase opacity-80">Purse</div>
                          <div className="font-mono font-bold text-xs">{formatLakhs(selectedTarget.remaining_purse)}</div>
                        </div>
                      </div>

                      <div className="p-2.5 flex items-center justify-between text-[11px] border-b border-slate-200 dark:border-slate-800">
                        <span className="text-slate-400">Step 3 · Players You Receive ({requestPlayerIds.length})</span>
                        <span className="font-mono font-semibold text-emerald-400">
                          {formatLakhs(myPreview.receivedValue)}
                        </span>
                      </div>

                      <div className="p-2 max-h-48 overflow-y-auto divide-y divide-slate-200/60 dark:divide-slate-800/60">
                        {sortedTargetSquad.length === 0 ? (
                          <p className="text-xs text-slate-500 p-2">{selectedTarget.city} has no players yet.</p>
                        ) : (
                          sortedTargetSquad.map((p) => {
                            const isLocked = pendingLockedPlayerIds.has(p.player_id);
                            const isChecked = requestPlayerIds.includes(p.player_id);
                            return (
                              <label
                                key={p.player_id}
                                className={`flex items-center gap-2 text-xs py-1.5 px-1.5 rounded ${
                                  isLocked ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer hover:bg-slate-800/30'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  disabled={isLocked}
                                  checked={isChecked}
                                  onChange={() => toggleId(requestPlayerIds, setRequestPlayerIds, p.player_id)}
                                  className="rounded accent-cyan-400"
                                />
                                <span className="text-slate-800 dark:text-slate-100 font-medium truncate">
                                  {p.name}
                                </span>
                                {p.available_for_trade && (
                                  <span className="text-[9px] px-1 rounded bg-emerald-500/20 text-emerald-400 shrink-0">
                                    Open
                                  </span>
                                )}
                                {p.is_overseas && (
                                  <span className="text-[9px] px-1 rounded bg-violet-500/20 text-violet-300 shrink-0">OS</span>
                                )}
                                {isLocked && (
                                  <Lock className="w-3 h-3 text-amber-400 shrink-0" title="In pending trade" />
                                )}
                                <span className="ml-auto font-mono font-semibold text-emerald-400 shrink-0">
                                  {formatLakhs(p.sold_price)}
                                </span>
                              </label>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Step 4: Additional Cash Direction + Amount (Swap only) or All-Cash Buyout notice */}
                  {isPlayerSwap ? (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080F1D] p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Step 4 · Additional Cash (Optional)
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Default ₹0 · Only user-selected cash moves
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setCashDirection('none');
                          setCashValue(0);
                        }}
                        className={`py-1.5 px-2.5 rounded-md text-xs font-medium border transition ${
                          cashDirection === 'none'
                            ? 'border-cyan-400 bg-cyan-500/15 text-cyan-300 font-semibold'
                            : 'border-slate-200 dark:border-slate-700 text-slate-400'
                        }`}
                      >
                        No Additional Cash
                      </button>
                      <button
                        type="button"
                        onClick={() => setCashDirection('me_to_them')}
                        className={`py-1.5 px-2.5 rounded-md text-xs font-medium border transition ${
                          cashDirection === 'me_to_them'
                            ? 'border-amber-400 bg-amber-500/15 text-amber-300 font-semibold'
                            : 'border-slate-200 dark:border-slate-700 text-slate-400'
                        }`}
                      >
                        {myTeam.city} pays {selectedTarget.city}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCashDirection('them_to_me')}
                        className={`py-1.5 px-2.5 rounded-md text-xs font-medium border transition ${
                          cashDirection === 'them_to_me'
                            ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300 font-semibold'
                            : 'border-slate-200 dark:border-slate-700 text-slate-400'
                        }`}
                      >
                        {selectedTarget.city} pays {myTeam.city}
                      </button>
                    </div>

                    {cashDirection !== 'none' && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-slate-400">₹</span>
                          <input
                            type="number"
                            min="0"
                            step="0.1"
                            placeholder="e.g. 2"
                            value={cashInputCr}
                            onChange={(e) => handleCashCrChange(e.target.value)}
                            className="w-24 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#060B16] px-2.5 py-1 text-xs font-mono text-white"
                          />
                          <span className="text-xs text-slate-400">Cr</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {CASH_CHIPS.map((c) => (
                            <button
                              key={c.lakhs}
                              type="button"
                              onClick={() => setCashValue(cashLakhs + c.lakhs)}
                              className="px-2 py-1 rounded bg-white dark:bg-[#0D1526] border border-slate-300 dark:border-slate-700 text-[11px] font-mono hover:border-cyan-400"
                            >
                              {c.label}
                            </button>
                          ))}
                          {cashLakhs > 0 && (
                            <button
                              type="button"
                              onClick={() => setCashValue(0)}
                              className="px-2 py-1 rounded text-[11px] text-rose-400 hover:underline"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        <span className="ml-auto text-xs font-mono text-slate-300">
                          Cash: <strong className="text-emerald-400">{formatLakhs(cashLakhs)}</strong>
                        </span>
                      </div>
                    )}
                  </div>
                  ) : isAllCashTrade ? (
                  <div className="rounded-lg border border-[var(--accent-tab)]/40 bg-[var(--accent-tab)]/10 p-3 text-xs text-[var(--text-main)] flex items-center justify-between gap-2">
                    <span>
                      <strong>All-Cash Trade:</strong> Strictly transfers the traded player(s) bought auction price ({formatLakhs(Math.abs(myPreview.netDelta))}).
                    </span>
                  </div>
                  ) : null}

                  {/* Step 5: Complete Clear Trade Summary */}
                  {(offerPlayerIds.length > 0 || requestPlayerIds.length > 0) && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Step 5 · Trade Summary
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        <SideSummaryCard
                          title="YOUR TEAM"
                          team={myTeam}
                          givingPlayers={offeredPlayers}
                          receivingPlayers={requestedPlayers}
                          financials={myPreview}
                        />
                        <SideSummaryCard
                          title="OPPONENT TEAM"
                          team={selectedTarget}
                          givingPlayers={requestedPlayers}
                          receivingPlayers={offeredPlayers}
                          financials={targetPreview}
                        />
                      </div>
                    </div>
                  )}

                  {builderWarning && (
                    <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-start gap-2">
                      <Info className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{builderWarning}</span>
                    </div>
                  )}
                </>
              )}

              <button
                type="submit"
                disabled={submitting || !targetTeam || Boolean(builderWarning)}
                className="touch-manipulation w-full sm:w-auto px-5 py-2 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-40 text-black font-semibold text-xs transition"
              >
                {submitting ? 'Sending Offer...' : counteringTradeId ? 'Send Counteroffer' : 'Send Trade Offer'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Common Room Trade Board */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] divide-y divide-[var(--border-subtle)] overflow-hidden">
        <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display font-bold text-sm text-[var(--text-main)]">
            Room Trade Board ({trades.length})
          </h3>
          <div className="flex flex-wrap gap-1">
            {[
              { id: 'all', label: 'All' },
              { id: 'pending', label: `Pending (${trades.filter((t) => t.status === 'pending').length})` },
              { id: 'completed', label: `Completed (${trades.filter((t) => t.status === 'accepted').length})` },
              { id: 'rejected', label: 'Closed' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
                  filterTab === tab.id
                    ? 'bg-[var(--accent-tab)] text-white font-semibold'
                    : 'bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredTrades.length === 0 ? (
          <p className="p-4 text-xs text-slate-500">No trades in this category yet.</p>
        ) : (
          filteredTrades.map((tr) => {
            const pTeam = teams.find((t) => t.team_code === tr.proposer_team) || TEAM_MAP[tr.proposer_team];
            const tTeam = teams.find((t) => t.team_code === tr.target_team) || TEAM_MAP[tr.target_team];
            const isTargetOwner = myTeamCode === tr.target_team;
            const isProposerOwner = myTeamCode === tr.proposer_team;

            const offerList =
              Array.isArray(tr.offer_players) && tr.offer_players.length > 0
                ? tr.offer_players
                : (tr.offer_player_ids || []).map((id) => playerMap[id]).filter(Boolean);
            const requestList =
              Array.isArray(tr.request_players) && tr.request_players.length > 0
                ? tr.request_players
                : (tr.request_player_ids || []).map((id) => playerMap[id]).filter(Boolean);

            const proposerFin =
              tr.status === 'accepted' && tr.proposer_net_delta !== null && tr.proposer_net_delta !== undefined
                ? {
                    mode:
                      offerList.length === 0 && requestList.length > 0
                        ? 'all_cash_buy'
                        : requestList.length === 0 && offerList.length > 0
                        ? 'all_cash_sale'
                        : 'player_swap',
                    givenValue: tr.offered_players_price || 0,
                    receivedValue: tr.requested_players_price || 0,
                    buyoutPaid: offerList.length === 0 && requestList.length > 0 ? tr.requested_players_price || 0 : 0,
                    buyoutReceived: requestList.length === 0 && offerList.length > 0 ? tr.offered_players_price || 0 : 0,
                    cashPaid: tr.offer_cash || 0,
                    cashReceived: tr.request_cash || 0,
                    netDelta: tr.proposer_net_delta,
                    oldPurse: tr.proposer_purse_before,
                    newPurse: tr.proposer_purse_after
                  }
                : computeTeamFinancials({
                    team: pTeam,
                    givingPlayers: offerList,
                    receivingPlayers: requestList,
                    cashPaid: tr.offer_cash,
                    cashReceived: tr.request_cash
                  });

            const targetFin =
              tr.status === 'accepted' && tr.target_net_delta !== null && tr.target_net_delta !== undefined
                ? {
                    mode:
                      requestList.length === 0 && offerList.length > 0
                        ? 'all_cash_buy'
                        : offerList.length === 0 && requestList.length > 0
                        ? 'all_cash_sale'
                        : 'player_swap',
                    givenValue: tr.requested_players_price || 0,
                    receivedValue: tr.offered_players_price || 0,
                    buyoutPaid: requestList.length === 0 && offerList.length > 0 ? tr.offered_players_price || 0 : 0,
                    buyoutReceived: offerList.length === 0 && requestList.length > 0 ? tr.requested_players_price || 0 : 0,
                    cashPaid: tr.request_cash || 0,
                    cashReceived: tr.offer_cash || 0,
                    netDelta: tr.target_net_delta,
                    oldPurse: tr.target_purse_before,
                    newPurse: tr.target_purse_after
                  }
                : computeTeamFinancials({
                    team: tTeam,
                    givingPlayers: requestList,
                    receivingPlayers: offerList,
                    cashPaid: tr.request_cash,
                    cashReceived: tr.offer_cash
                  });

            const roleBadge =
              tr.status === 'pending' && tr.parent_trade_id
                ? 'Counteroffer'
                : tr.status === 'pending' && isTargetOwner
                ? 'Offer Received'
                : tr.status === 'pending' && isProposerOwner
                ? 'Offer Sent'
                : tr.status;

            return (
              <div key={tr.id} className="p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <span className="px-2 py-0.5 rounded" style={{ backgroundColor: pTeam?.color, color: pTeam?.textColor }}>
                      {pTeam?.city}
                    </span>
                    <ArrowLeftRight className="w-3.5 h-3.5 text-slate-500" />
                    <span className="px-2 py-0.5 rounded" style={{ backgroundColor: tTeam?.color, color: tTeam?.textColor }}>
                      {tTeam?.city}
                    </span>
                    {tr.parent_trade_id && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                        Counter
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded ${
                      tr.status === 'accepted'
                        ? 'bg-[var(--accent-tab)]/20 text-[var(--accent-tab)]'
                        : tr.status === 'rejected' || tr.status === 'cancelled' || tr.status === 'countered'
                        ? 'bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]'
                        : 'bg-[var(--accent-price)]/20 text-[var(--accent-price)]'
                    }`}
                  >
                    {roleBadge}
                  </span>
                </div>

                {/* Clear Summary for Pending Offers & Accepted History */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <SideSummaryCard
                    title={isProposerOwner ? 'YOUR TEAM' : pTeam?.city}
                    team={pTeam}
                    givingPlayers={offerList}
                    receivingPlayers={requestList}
                    financials={proposerFin}
                    showAfterPurse={tr.status === 'pending' || tr.status === 'accepted'}
                  />
                  <SideSummaryCard
                    title={isTargetOwner ? 'YOUR TEAM' : tTeam?.city}
                    team={tTeam}
                    givingPlayers={requestList}
                    receivingPlayers={offerList}
                    financials={targetFin}
                    showAfterPurse={tr.status === 'pending' || tr.status === 'accepted'}
                  />
                </div>

                {tr.status === 'pending' && (isTargetOwner || isProposerOwner) && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {isTargetOwner && (
                      <>
                        <button
                          onClick={() => onRespondTrade(tr.id, 'accept')}
                          className="touch-manipulation px-3.5 py-1.5 rounded-md bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-black text-xs font-semibold flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" /> Accept Trade
                        </button>
                        <button
                          onClick={() => onRespondTrade(tr.id, 'reject')}
                          className="touch-manipulation px-3 py-1.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--accent-primary)] text-xs font-semibold flex items-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" /> Reject
                        </button>
                        <button
                          onClick={() => startCounter(tr)}
                          className="touch-manipulation px-3 py-1.5 rounded-md bg-[var(--accent-tab)]/20 text-[var(--accent-tab)] text-xs font-semibold flex items-center gap-1"
                        >
                          <RefreshCw className="w-3.5 h-3.5" /> Counteroffer
                        </button>
                      </>
                    )}
                    {isProposerOwner && (
                      <button
                        onClick={() => onRespondTrade(tr.id, 'cancel')}
                        className="touch-manipulation px-3 py-1.5 rounded-md border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-main)]"
                      >
                        Cancel Offer
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
