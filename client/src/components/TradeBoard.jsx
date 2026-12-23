import { useState } from 'react';
import { ArrowLeftRight, Check, X, RefreshCw } from 'lucide-react';
import { TEAM_MAP } from '../constants/teams.js';
import { formatLakhs } from '../utils/formatters.js';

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

  const playerMap = Object.fromEntries(roomPlayers.map((p) => [p.player_id, p]));
  const availableForTrade = roomPlayers.filter((p) => p.status === 'sold' && p.available_for_trade);

  const toggleId = (list, setList, id) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const handlePropose = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await onProposeTrade({
        targetTeam,
        offerPlayerIds,
        offerCash: Number(offerCash || 0),
        requestPlayerIds,
        requestCash: Number(requestCash || 0),
        parentTradeId: counteringTradeId
      });
      setOfferPlayerIds([]);
      setRequestPlayerIds([]);
      setOfferCash(0);
      setRequestCash(0);
      setTargetTeam('');
      setCounteringTradeId(null);
      setIsFormOpen(false);
    } catch (err) {
      setError(err.message);
    }
  };

  const startCounter = (trade) => {
    setCounteringTradeId(trade.id);
    setTargetTeam(trade.proposer_team);
    setOfferPlayerIds(trade.request_player_ids || []);
    setRequestPlayerIds(trade.offer_player_ids || []);
    setOfferCash(trade.request_cash || 0);
    setRequestCash(trade.offer_cash || 0);
    setIsFormOpen(true);
  };

  return (
    <div className="space-y-3.5">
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
                  <span className="text-slate-500">{p.role}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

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
                onClick={() => {
                  setIsFormOpen(false);
                  setCounteringTradeId(null);
                  setTargetTeam('');
                }}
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
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080F1D] p-3 space-y-2">
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      You Send ({myTeam.city})
                    </div>
                    <div className="max-h-36 overflow-y-auto space-y-1">
                      {myTeam.squad.map((p) => (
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
                      ))}
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500">Add Cash (Lakhs, 100 = ₹1 Cr)</label>
                      <input
                        type="number"
                        min={0}
                        step={5}
                        value={offerCash}
                        onChange={(e) => setOfferCash(e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1526] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080F1D] p-3 space-y-2">
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      You Receive ({selectedTarget.city})
                    </div>
                    <div className="max-h-36 overflow-y-auto space-y-1">
                      {selectedTarget.squad.map((p) => (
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
                      ))}
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500">Request Cash (Lakhs)</label>
                      <input
                        type="number"
                        min={0}
                        step={5}
                        value={requestCash}
                        onChange={(e) => setRequestCash(e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1526] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={!targetTeam}
                className="touch-manipulation w-full sm:w-auto px-5 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 text-slate-950 font-semibold text-xs transition"
              >
                Send Trade Offer
              </button>
            </form>
          )}
        </div>
      )}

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
                    <span className="text-slate-500">{pTeam?.city} sends: </span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {(tr.offer_player_ids || []).map((id) => playerMap[id]?.name || `#${id}`).join(', ')}
                      {tr.offer_cash > 0 && ` + ${formatLakhs(tr.offer_cash)}`}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">{tTeam?.city} sends: </span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {(tr.request_player_ids || []).map((id) => playerMap[id]?.name || `#${id}`).join(', ')}
                      {tr.request_cash > 0 && ` + ${formatLakhs(tr.request_cash)}`}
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
