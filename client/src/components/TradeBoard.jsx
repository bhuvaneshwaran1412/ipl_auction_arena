import { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, X, RefreshCw, Banknote, Scale } from 'lucide-react';
import { TEAM_MAP } from '../constants/teams.js';
import { formatLakhs } from '../utils/formatters.js';

const CASH_CHIPS = [
  { label: '+50L', lakhs: 50 },
  { label: '+1 Cr', lakhs: 100 },
  { label: '+2 Cr', lakhs: 200 },
  { label: '+5 Cr', lakhs: 500 }
];

export default function TradeBoard({
  teams = [],
  trades = [],
  roomPlayers = [],
  myTeamCode,
  isSpectator,
  onProposeTrade,
  onRespondTrade
}) {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [tradeMode, setTradeMode] = useState('swap'); // 'swap' | 'all_cash'
  const [targetTeam, setTargetTeam] = useState('');
  const [offerPlayerIds, setOfferPlayerIds] = useState([]);
  const [requestPlayerIds, setRequestPlayerIds] = useState([]);
  const [offerCash, setOfferCash] = useState(0);
  const [requestCash, setRequestCash] = useState(0);
  const [counteringTradeId, setCounteringTradeId] = useState(null);
  const [error, setError] = useState('');

  const myTeam = teams.find((t) => t.team_code === myTeamCode);
  const otherOccupiedTeams = teams.filter((t) => t.team_code !== myTeamCode && t.owner_session_id);
  const selectedTarget = teams.find((t) => t.team_code === targetTeam);

  const playerMap = useMemo(
    () => Object.fromEntries(roomPlayers.map((p) => [p.player_id, p])),
    [roomPlayers]
  );
  const availableForTrade = roomPlayers.filter((p) => p.status === 'sold' && p.available_for_trade);

  const toggleId = (list, setList, id) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  // Value calculations for plain-English price-difference balancing
  const offeredValue = useMemo(
    () => offerPlayerIds.reduce((sum, id) => sum + (playerMap[id]?.sold_price || 0), 0),
    [offerPlayerIds, playerMap]
  );
  const requestedValue = useMemo(
    () => requestPlayerIds.reduce((sum, id) => sum + (playerMap[id]?.sold_price || 0), 0),
    [requestPlayerIds, playerMap]
  );
  const valueDiff = requestedValue - offeredValue; // > 0 means their players cost more than yours

  const handleAutoBalance = () => {
    if (tradeMode === 'all_cash') {
      setOfferCash(requestedValue);
      setRequestCash(0);
      return;
    }
    if (valueDiff > 0) {
      setOfferCash(valueDiff);
      setRequestCash(0);
    } else if (valueDiff < 0) {
      setOfferCash(0);
      setRequestCash(Math.abs(valueDiff));
    } else {
      setOfferCash(0);
      setRequestCash(0);
    }
  };

  const resetForm = () => {
    setOfferPlayerIds([]);
    setRequestPlayerIds([]);
    setOfferCash(0);
    setRequestCash(0);
    setTargetTeam('');
    setCounteringTradeId(null);
    setIsFormOpen(false);
  };

  const handlePropose = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await onProposeTrade({
        targetTeam,
        offerPlayerIds: tradeMode === 'all_cash' ? [] : offerPlayerIds,
        offerCash: Number(offerCash || 0),
        requestPlayerIds,
        requestCash: tradeMode === 'all_cash' ? 0 : Number(requestCash || 0),
        parentTradeId: counteringTradeId
      });
      resetForm();
    } catch (err) {
      setError(err.message);
    }
  };

  const startCounter = (trade) => {
    setCounteringTradeId(trade.id);
    setTargetTeam(trade.proposer_team);
    const hasMyOfferedPlayers = (trade.request_player_ids || []).length > 0;
    setTradeMode(hasMyOfferedPlayers ? 'swap' : 'all_cash');
    setOfferPlayerIds(trade.request_player_ids || []);
    setRequestPlayerIds(trade.offer_player_ids || []);
    setOfferCash(trade.request_cash || 0);
    setRequestCash(trade.offer_cash || 0);
    setIsFormOpen(true);
  };

  const formatSideSummary = (playerIds = [], cash = 0) => {
    const names = playerIds.map((id) => playerMap[id]?.name || `#${id}`);
    if (names.length === 0 && cash > 0) return `${formatLakhs(cash)} (All-Cash)`;
    if (names.length > 0 && cash > 0) return `${names.join(', ')} + ${formatLakhs(cash)}`;
    if (names.length > 0) return names.join(', ');
    return 'Nothing selected';
  };

  const myPurseAfter = myTeam ? myTeam.remaining_purse - Number(offerCash || 0) + Number(tradeMode === 'all_cash' ? 0 : requestCash || 0) : 0;
  const targetPurseAfter = selectedTarget ? selectedTarget.remaining_purse + Number(offerCash || 0) - Number(tradeMode === 'all_cash' ? 0 : requestCash || 0) : 0;

  return (
    <div className="space-y-3.5">
      {/* Available for Trade Players */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1526] p-3.5">
        <h3 className="font-display font-bold text-xs uppercase tracking-wider text-slate-500 mb-2">
          Available for Trade ({availableForTrade.length})
        </h3>
        {availableForTrade.length === 0 ? (
          <p className="text-xs text-slate-500">No players marked available for trade yet.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {availableForTrade.map((p) => {
              const t = TEAM_MAP[p.team_code];
              return (
                <div
                  key={p.player_id}
                  className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080F1D] text-xs flex items-center gap-2"
                >
                  <span
                    className="font-semibold px-1.5 py-0.5 rounded text-[10px]"
                    style={{ backgroundColor: t?.color, color: t?.textColor }}
                  >
                    {t?.city}
                  </span>
                  <span className="font-medium text-slate-900 dark:text-white">{p.name}</span>
                  <span className="text-emerald-400 font-mono text-[11px]">{formatLakhs(p.sold_price)}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Trade Center Proposal Drawer */}
      {!isSpectator && myTeam && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1526] p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-cyan-400" />
              {counteringTradeId ? 'Counteroffer Trade' : 'Trade Center'}
            </h3>
            {isFormOpen ? (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium text-slate-400 hover:text-white"
              >
                Close
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsFormOpen(true)}
                className="touch-manipulation px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs transition"
              >
                + Propose Trade
              </button>
            )}
          </div>

          {isFormOpen && (
            <form onSubmit={handlePropose} className="space-y-3.5 pt-3 border-t border-slate-200 dark:border-slate-800/80">
              {error && (
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
                  {error}
                </div>
              )}

              {/* Clear Mode Selector: Player Swap vs All-Cash Buy */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-slate-100 dark:bg-[#060B16] border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setTradeMode('swap')}
                  className={`py-1.5 px-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                    tradeMode === 'swap'
                      ? 'bg-cyan-400 text-slate-950'
                      : 'text-slate-500 hover:text-white'
                  }`}
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" /> Player Swap (+ Cash)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTradeMode('all_cash');
                    setOfferPlayerIds([]);
                    setRequestCash(0);
                  }}
                  className={`py-1.5 px-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                    tradeMode === 'all_cash'
                      ? 'bg-emerald-400 text-slate-950'
                      : 'text-slate-500 hover:text-white'
                  }`}
                >
                  <Banknote className="w-3.5 h-3.5" /> All-Cash Buy
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Target Franchise
                </label>
                <select
                  value={targetTeam}
                  onChange={(e) => {
                    setTargetTeam(e.target.value);
                    setRequestPlayerIds([]);
                  }}
                  required
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700/80 bg-slate-50 dark:bg-[#060B16] px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  <option value="">Select a franchise...</option>
                  {otherOccupiedTeams.map((t) => (
                    <option key={t.team_code} value={t.team_code}>
                      {t.city} ({t.squadCount} players, {formatLakhs(t.remaining_purse)} left)
                    </option>
                  ))}
                </select>
              </div>

              {targetTeam && selectedTarget && (
                <div className="space-y-3">
                  <div className={`grid grid-cols-1 ${tradeMode === 'swap' ? 'md:grid-cols-2' : ''} gap-3`}>
                    {/* YOUR SIDE (Only show player checklist in Swap mode; in All-Cash mode show Cash offer) */}
                    {tradeMode === 'swap' && (
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080F1D] p-3 space-y-2">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                          <span>You Give ({myTeam.city})</span>
                          <span className="font-mono text-emerald-400">{formatLakhs(offeredValue)}</span>
                        </div>
                        <div className="max-h-36 overflow-y-auto space-y-1">
                          {myTeam.squad.length === 0 ? (
                            <p className="text-xs text-slate-500 py-2">No players in squad (use All-Cash Buy).</p>
                          ) : (
                            myTeam.squad.map((p) => (
                              <label key={p.player_id} className="flex items-center gap-2 text-xs cursor-pointer py-1">
                                <input
                                  type="checkbox"
                                  checked={offerPlayerIds.includes(p.player_id)}
                                  onChange={() => toggleId(offerPlayerIds, setOfferPlayerIds, p.player_id)}
                                  className="rounded accent-cyan-400"
                                />
                                <span className="text-slate-800 dark:text-slate-200">{p.name}</span>
                                <span className="text-emerald-400 font-medium ml-auto">{formatLakhs(p.sold_price)}</span>
                              </label>
                            ))
                          )}
                        </div>
                        <div className="pt-1 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-400">Add Cash: <strong className="text-emerald-400">{formatLakhs(offerCash)}</strong></span>
                            {offerCash > 0 && (
                              <button type="button" onClick={() => setOfferCash(0)} className="text-rose-400 hover:underline">
                                Clear
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {CASH_CHIPS.map((c) => (
                              <button
                                key={c.lakhs}
                                type="button"
                                onClick={() => setOfferCash((prev) => Number(prev || 0) + c.lakhs)}
                                className="px-2 py-1 rounded bg-white dark:bg-[#0D1526] border border-slate-300 dark:border-slate-700 text-[11px] font-mono hover:border-cyan-400"
                              >
                                {c.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* TARGET SIDE */}
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080F1D] p-3 space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                        <span>You Get ({selectedTarget.city})</span>
                        <span className="font-mono text-emerald-400">{formatLakhs(requestedValue)}</span>
                      </div>
                      <div className="max-h-36 overflow-y-auto space-y-1">
                        {selectedTarget.squad.length === 0 ? (
                          <p className="text-xs text-slate-500 py-2">No players in {selectedTarget.city}&apos;s squad.</p>
                        ) : (
                          selectedTarget.squad.map((p) => (
                            <label key={p.player_id} className="flex items-center gap-2 text-xs cursor-pointer py-1">
                              <input
                                type="checkbox"
                                checked={requestPlayerIds.includes(p.player_id)}
                                onChange={() => toggleId(requestPlayerIds, setRequestPlayerIds, p.player_id)}
                                className="rounded accent-cyan-400"
                              />
                              <span className="text-slate-800 dark:text-slate-200">{p.name}</span>
                              <span className="text-emerald-400 font-medium ml-auto">{formatLakhs(p.sold_price)}</span>
                            </label>
                          ))
                        )}
                      </div>

                      {tradeMode === 'swap' ? (
                        <div className="pt-1 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-400">Request Cash: <strong className="text-emerald-400">{formatLakhs(requestCash)}</strong></span>
                            {requestCash > 0 && (
                              <button type="button" onClick={() => setRequestCash(0)} className="text-rose-400 hover:underline">
                                Clear
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {CASH_CHIPS.map((c) => (
                              <button
                                key={c.lakhs}
                                type="button"
                                onClick={() => setRequestCash((prev) => Number(prev || 0) + c.lakhs)}
                                className="px-2 py-1 rounded bg-white dark:bg-[#0D1526] border border-slate-300 dark:border-slate-700 text-[11px] font-mono hover:border-cyan-400"
                              >
                                {c.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-400">Cash You Pay: <strong className="text-emerald-400">{formatLakhs(offerCash)}</strong></span>
                            {offerCash > 0 && (
                              <button type="button" onClick={() => setOfferCash(0)} className="text-rose-400 hover:underline text-[11px]">
                                Clear
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {CASH_CHIPS.map((c) => (
                              <button
                                key={c.lakhs}
                                type="button"
                                onClick={() => setOfferCash((prev) => Number(prev || 0) + c.lakhs)}
                                className="px-2.5 py-1 rounded bg-white dark:bg-[#0D1526] border border-slate-300 dark:border-slate-700 text-xs font-mono hover:border-emerald-400"
                              >
                                {c.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 1-Tap Auto-Balance Price Difference Helper */}
                  {requestPlayerIds.length > 0 && (tradeMode === 'all_cash' || (offerPlayerIds.length > 0 && valueDiff !== 0)) && (
                    <button
                      type="button"
                      onClick={handleAutoBalance}
                      className="w-full py-2 px-3 rounded-lg border border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/15 text-cyan-400 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                    >
                      <Scale className="w-3.5 h-3.5" />
                      {tradeMode === 'all_cash'
                        ? `Set Cash to Auction Price (${formatLakhs(requestedValue)})`
                        : valueDiff > 0
                        ? `Auto-Balance Difference: Add ${formatLakhs(valueDiff)} Cash (${formatLakhs(requestedValue)} − ${formatLakhs(offeredValue)})`
                        : `Auto-Balance Difference: Request ${formatLakhs(Math.abs(valueDiff))} Cash`}
                    </button>
                  )}

                  {/* Plain-English Live Deal Preview */}
                  <div className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-100/70 dark:bg-[#060B16] p-3 text-xs space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-white">Deal Summary</div>
                    <div className="text-slate-600 dark:text-slate-300">
                      <strong>{myTeam.city} gives:</strong>{' '}
                      {formatSideSummary(tradeMode === 'all_cash' ? [] : offerPlayerIds, offerCash)}
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">
                      <strong>{selectedTarget.city} gives:</strong>{' '}
                      {formatSideSummary(requestPlayerIds, tradeMode === 'all_cash' ? 0 : requestCash)}
                    </div>
                    <div className="pt-1 text-[11px] text-slate-500 flex flex-wrap gap-x-4">
                      <span>{myTeam.city} Purse: {formatLakhs(myTeam.remaining_purse)} → <strong className="text-emerald-400">{formatLakhs(myPurseAfter)}</strong></span>
                      <span>{selectedTarget.city} Purse: {formatLakhs(selectedTarget.remaining_purse)} → <strong className="text-emerald-400">{formatLakhs(targetPurseAfter)}</strong></span>
                    </div>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={!targetTeam || requestPlayerIds.length === 0}
                className="touch-manipulation w-full sm:w-auto px-5 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 text-slate-950 font-semibold text-xs transition"
              >
                Send Trade Offer
              </button>
            </form>
          )}
        </div>
      )}

      {/* Shared Trade Feed */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1526] divide-y divide-slate-200 dark:divide-slate-800/70 overflow-hidden">
        <div className="px-4 py-2.5 flex items-center justify-between">
          <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
            Room Trade Board ({trades.length})
          </h3>
        </div>
        {trades.length === 0 ? (
          <p className="p-4 text-xs text-slate-500">No trades proposed yet.</p>
        ) : (
          trades.map((tr) => {
            const pTeam = TEAM_MAP[tr.proposer_team];
            const tTeam = TEAM_MAP[tr.target_team];
            const isTargetOwner = myTeamCode === tr.target_team;
            const isProposerOwner = myTeamCode === tr.proposer_team;

            return (
              <div key={tr.id} className="p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <span className="px-2 py-0.5 rounded" style={{ backgroundColor: pTeam?.color, color: pTeam?.textColor }}>
                      {pTeam?.city}
                    </span>
                    <ArrowLeftRight className="w-3.5 h-3.5 text-slate-500" />
                    <span className="px-2 py-0.5 rounded" style={{ backgroundColor: tTeam?.color, color: tTeam?.textColor }}>
                      {tTeam?.city}
                    </span>
                  </div>
                  <span
                    className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded ${
                      tr.status === 'accepted'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : tr.status === 'rejected' || tr.status === 'cancelled'
                        ? 'bg-rose-500/15 text-rose-400'
                        : 'bg-cyan-500/15 text-cyan-400'
                    }`}
                  >
                    {tr.status}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  <div>
                    <span className="text-slate-500">{pTeam?.city} gives: </span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {formatSideSummary(tr.offer_player_ids, tr.offer_cash)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">{tTeam?.city} gives: </span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {formatSideSummary(tr.request_player_ids, tr.request_cash)}
                    </span>
                  </div>
                </div>

                {tr.status === 'pending' && (isTargetOwner || isProposerOwner) && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {isTargetOwner && (
                      <>
                        <button
                          onClick={() => onRespondTrade(tr.id, 'accept')}
                          className="touch-manipulation px-3 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" /> Accept
                        </button>
                        <button
                          onClick={() => onRespondTrade(tr.id, 'reject')}
                          className="touch-manipulation px-3 py-1.5 rounded-md bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 text-xs font-semibold flex items-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" /> Reject
                        </button>
                        <button
                          onClick={() => startCounter(tr)}
                          className="touch-manipulation px-3 py-1.5 rounded-md bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-400 text-xs font-semibold flex items-center gap-1"
                        >
                          <RefreshCw className="w-3.5 h-3.5" /> Counter
                        </button>
                      </>
                    )}
                    {isProposerOwner && (
                      <button
                        onClick={() => onRespondTrade(tr.id, 'cancel')}
                        className="touch-manipulation px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-400 hover:text-white"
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
