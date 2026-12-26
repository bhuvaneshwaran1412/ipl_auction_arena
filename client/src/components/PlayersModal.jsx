import { useMemo, useState } from 'react';
import { X, Clock, CheckCircle2, XCircle, Search, Star, Volume2, VolumeX, RotateCcw } from 'lucide-react';
import { formatLakhs } from '../utils/formatters.js';
import { TEAM_MAP } from '../constants/teams.js';

const ROLE_COLORS = {
  Batter: 'bg-sky-500/15 text-sky-400',
  'Fast Bowler': 'bg-rose-500/15 text-rose-400',
  Spinner: 'bg-rose-500/15 text-rose-400',
  Bowler: 'bg-rose-500/15 text-rose-400',
  'All-Rounder': 'bg-emerald-500/15 text-emerald-400',
  'Wicket-Keeper': 'bg-cyan-500/15 text-cyan-400'
};

const ROLE_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'Batter', label: 'Batter' },
  { id: 'Bowler', label: 'Bowler' },
  { id: 'All-Rounder', label: 'All-Rounder' },
  { id: 'Wicket-Keeper', label: 'WK' }
];

export default function PlayersModal({
  roomPlayers = [],
  currentSet,
  currentPlayerId = null,
  isSpectator = false,
  isHostOrCoHost = false,
  canReauction = false,
  watchlistIds = [],
  onToggleWatchlist,
  onReauctionPlayer,
  chimeEnabled = true,
  onToggleChime,
  onClose
}) {
  const [tab, setTab] = useState('upcoming');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  const upcomingList = roomPlayers.filter(
    (p) => p.status === 'upcoming' && p.player_id !== currentPlayerId
  );
  const soldList = roomPlayers.filter((p) => p.status === 'sold');
  const unsoldList = roomPlayers.filter((p) => p.status === 'unsold');
  const watchlistSet = useMemo(() => new Set(watchlistIds), [watchlistIds]);
  const watchlistPlayers = roomPlayers.filter((p) => watchlistSet.has(p.player_id));

  const baseList =
    tab === 'upcoming'
      ? upcomingList
      : tab === 'sold'
      ? soldList
      : tab === 'unsold'
      ? unsoldList
      : watchlistPlayers;

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return baseList.filter((p) => {
      if (q && !p.name.toLowerCase().includes(q) && !p.set_name.toLowerCase().includes(q)) {
        return false;
      }
      if (roleFilter === 'Bowler') {
        return p.role === 'Fast Bowler' || p.role === 'Spinner' || p.role === 'Bowler';
      }
      if (roleFilter !== 'all') {
        return p.role === roleFilter;
      }
      return true;
    });
  }, [baseList, search, roleFilter]);

  const grouped = [];
  const bySet = new Map();
  for (const p of filteredList) {
    if (!bySet.has(p.set_name)) {
      const arr = [];
      bySet.set(p.set_name, arr);
      grouped.push({ setName: p.set_name, isAccelerated: p.is_accelerated, players: arr });
    }
    bySet.get(p.set_name).push(p);
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-3xl h-[85dvh] sm:h-[82vh] sm:rounded-xl rounded-t-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] shadow-2xl flex flex-col overflow-hidden">
        <div className="px-4 pt-3 pb-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080F1D] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <button
              onClick={() => setTab('upcoming')}
              className={`touch-manipulation px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 shrink-0 transition ${
                tab === 'upcoming'
                  ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              Upcoming
              <span className="px-1.5 py-0.5 rounded bg-cyan-400 text-slate-950 font-mono text-[10px] font-bold">
                {upcomingList.length}
              </span>
            </button>

            <button
              onClick={() => setTab('sold')}
              className={`touch-manipulation px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 shrink-0 transition ${
                tab === 'sold'
                  ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              Sold
              <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-[10px]">
                {soldList.length}
              </span>
            </button>

            <button
              onClick={() => setTab('unsold')}
              className={`touch-manipulation px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 shrink-0 transition ${
                tab === 'unsold'
                  ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <XCircle className="w-3.5 h-3.5 text-rose-400" />
              Unsold
              <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-[10px]">
                {unsoldList.length}
              </span>
            </button>

            {!isSpectator && (
              <button
                onClick={() => setTab('watchlist')}
                className={`touch-manipulation px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 shrink-0 transition ${
                  tab === 'watchlist'
                    ? 'bg-amber-500/20 text-amber-300 font-semibold border border-amber-400/40'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${tab === 'watchlist' ? 'fill-amber-400 text-amber-400' : 'text-amber-400'}`} />
                Watchlist
                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[10px]">
                  {watchlistPlayers.length}
                </span>
              </button>
            )}
          </div>

          <button
            onClick={onClose}
            className="touch-manipulation p-1.5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 hover:text-white shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800/80 flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search player or set (e.g. Virat, M1)..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700/80 bg-slate-50 dark:bg-[#060B16] pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="flex items-center gap-1 overflow-x-auto">
            {ROLE_FILTERS.map((rf) => (
              <button
                key={rf.id}
                onClick={() => setRoleFilter(rf.id)}
                className={`touch-manipulation px-2.5 py-1 rounded-md text-[11px] font-medium shrink-0 transition ${
                  roleFilter === rf.id
                    ? 'bg-cyan-400 text-slate-950 font-semibold'
                    : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {rf.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {tab === 'watchlist' && !isSpectator && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <div className="text-amber-200">
                <strong className="font-semibold">Private Watchlist</strong> · Only visible to you. Alerts fire once when bidding opens on a shortlisted player.
              </div>
              {onToggleChime && (
                <button
                  type="button"
                  onClick={onToggleChime}
                  className="touch-manipulation px-2.5 py-1 rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-300 text-[11px] font-medium flex items-center gap-1 shrink-0"
                  title={chimeEnabled ? 'Mute watchlist chime' : 'Enable watchlist chime'}
                >
                  {chimeEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  {chimeEnabled ? 'Chime On' : 'Chime Muted'}
                </button>
              )}
            </div>
          )}

          {grouped.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              No matching players found.
            </div>
          ) : (
            grouped.map((g) => (
              <div key={g.setName} className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 font-display font-bold text-xs">
                      {g.setName} {g.isAccelerated ? '· Accelerated' : ''}
                    </span>
                    {g.setName === currentSet && (
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">Live</span>
                    )}
                  </div>
                  <span className="text-xs font-mono text-slate-500">{g.players.length} players</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {g.players.map((p) => {
                    const roleCls = ROLE_COLORS[p.role] || 'bg-slate-500/15 text-slate-400';
                    const team = p.team_code ? TEAM_MAP[p.team_code] : null;
                    return (
                      <div
                        key={p.player_id}
                        className="rounded-lg border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#080F1D] px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-sm text-slate-900 dark:text-white truncate">
                            {p.name}
                          </div>
                          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${roleCls}`}>
                              {p.role}
                            </span>
                            {p.is_overseas && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300">
                                OS
                              </span>
                            )}
                            {team && (
                              <span
                                className="text-[10px] font-semibold px-1.5 py-0.5 rounded"
                                style={{ backgroundColor: team.color, color: team.textColor }}
                              >
                                {team.city}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right">
                            <div className="font-display font-bold text-sm tabular-nums text-emerald-400">
                              {p.status === 'sold' ? formatLakhs(p.sold_price) : formatLakhs(p.base_price)}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {p.player_id === currentPlayerId
                                ? 'Live Now'
                                : p.status === 'sold'
                                ? 'Sold'
                                : p.status === 'unsold'
                                ? 'Unsold'
                                : 'Upcoming'}
                            </div>
                          </div>
                          {!isSpectator && onToggleWatchlist && (
                            <button
                              type="button"
                              onClick={() => onToggleWatchlist(p.player_id)}
                              className="touch-manipulation p-1.5 rounded-md hover:bg-slate-800/50 transition"
                              title={watchlistSet.has(p.player_id) ? 'Remove from watchlist' : 'Add to watchlist'}
                            >
                              <Star
                                className={`w-4 h-4 ${
                                  watchlistSet.has(p.player_id)
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-slate-500 hover:text-amber-300'
                                }`}
                              />
                            </button>
                          )}
                          {isHostOrCoHost &&
                            canReauction &&
                            onReauctionPlayer &&
                            (p.status === 'sold' || p.status === 'unsold') &&
                            p.player_id !== currentPlayerId && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (confirm(`Send ${p.name} back to auction as the next player?`)) {
                                    onReauctionPlayer(p.player_id);
                                  }
                                }}
                                className="touch-manipulation px-2 py-1 rounded-md border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 text-[10px] font-semibold inline-flex items-center gap-1 transition"
                                title="Re-auction this player as next player in set"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Re-Auction
                              </button>
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
