import { useMemo, useState } from 'react';
import { X, Clock, CheckCircle2, XCircle, Search, Star, Volume2, VolumeX, RotateCcw } from 'lucide-react';
import { formatLakhs } from '../utils/formatters.js';
import { TEAM_MAP } from '../constants/teams.js';

const ROLE_COLORS = {
  Batter: 'bg-[var(--accent-tab)]/20 text-[var(--accent-tab)]',
  'Fast Bowler': 'bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]',
  Spinner: 'bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]',
  Bowler: 'bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]',
  'All-Rounder': 'bg-[var(--accent-tab)]/20 text-[var(--accent-tab)]',
  'Wicket-Keeper': 'bg-[var(--accent-price)]/20 text-[var(--accent-price)]'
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
  isHost = false,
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
  const soldList = useMemo(
    () =>
      roomPlayers
        .filter((p) => p.status === 'sold')
        .sort((a, b) => Number(b.sold_price || 0) - Number(a.sold_price || 0) || a.name.localeCompare(b.name)),
    [roomPlayers]
  );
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
  if (tab !== 'sold') {
    for (const p of filteredList) {
      if (!bySet.has(p.set_name)) {
        const arr = [];
        bySet.set(p.set_name, arr);
        grouped.push({ setName: p.set_name, isAccelerated: p.is_accelerated, players: arr });
      }
      bySet.get(p.set_name).push(p);
    }
  }

  const renderPlayerRow = (p) => {
    const roleCls = ROLE_COLORS[p.role] || 'bg-[var(--bg-surface)] text-[var(--text-muted)]';
    const team = p.team_code ? TEAM_MAP[p.team_code] : null;
    return (
      <div
        key={p.player_id}
        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 flex items-center justify-between gap-2"
      >
        <div className="min-w-0">
          <div className="font-medium text-sm text-[var(--text-main)] truncate">{p.name}</div>
          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${roleCls}`}>{p.role}</span>
            <span className="text-[10px] font-mono text-[var(--text-muted)]">{p.set_name}</span>
            {p.is_overseas && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--bg-card)] text-[var(--text-muted)] border border-[var(--border-subtle)]">
                OS
              </span>
            )}
            {team && (
              <span
                className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                style={{ backgroundColor: team.color, color: team.textColor }}
              >
                {team.city}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="text-right">
            <div className="font-price font-bold text-sm tabular-nums text-[var(--accent-price)]">
              {p.status === 'sold' ? formatLakhs(p.sold_price) : formatLakhs(p.base_price)}
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">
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
              className="touch-manipulation p-1.5 rounded-md hover:bg-[var(--bg-card)] transition"
              title={watchlistSet.has(p.player_id) ? 'Remove from watchlist' : 'Add to watchlist'}
            >
              <Star
                className={`w-4 h-4 ${
                  watchlistSet.has(p.player_id)
                    ? 'fill-[var(--accent-price)] text-[var(--accent-price)]'
                    : 'text-[var(--text-muted)]'
                }`}
              />
            </button>
          )}
          {isHost &&
            canReauction &&
            onReauctionPlayer &&
            (p.status === 'sold' || p.status === 'unsold') &&
            p.player_id !== currentPlayerId && (
              <button
                type="button"
                onClick={() => {
                  if (confirm(`Undo sale / send ${p.name} back to auction as the next player?`)) {
                    onReauctionPlayer(p.player_id);
                  }
                }}
                className="touch-manipulation px-2 py-1 rounded-md border border-[var(--accent-tab)]/50 bg-[var(--accent-tab)]/15 hover:bg-[var(--accent-tab)]/25 text-[var(--text-main)] text-[10px] font-semibold inline-flex items-center gap-1 transition"
                title="Undo sale and re-auction next (Host only)"
              >
                <RotateCcw className="w-3 h-3 text-[var(--accent-tab)]" />
                Undo Sale
              </button>
            )}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-3xl h-[85dvh] sm:h-[82vh] sm:rounded-xl rounded-t-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl flex flex-col overflow-hidden">
        <div className="px-3.5 pt-3 pb-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto">
            <button
              onClick={() => setTab('upcoming')}
              className={`touch-manipulation px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 shrink-0 transition ${
                tab === 'upcoming'
                  ? 'bg-[var(--accent-tab)] text-white font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              Upcoming
              <span className="px-1.5 py-0.5 rounded bg-[var(--bg-card)] text-[var(--text-main)] font-mono text-[10px] font-bold">
                {upcomingList.length}
              </span>
            </button>

            <button
              onClick={() => setTab('sold')}
              className={`touch-manipulation px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 shrink-0 transition ${
                tab === 'sold'
                  ? 'bg-[var(--accent-tab)] text-white font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Sold
              <span className="px-1.5 py-0.5 rounded bg-[var(--bg-card)] text-[var(--text-main)] font-mono text-[10px]">
                {soldList.length}
              </span>
            </button>

            <button
              onClick={() => setTab('unsold')}
              className={`touch-manipulation px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 shrink-0 transition ${
                tab === 'unsold'
                  ? 'bg-[var(--accent-tab)] text-white font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              <XCircle className="w-3.5 h-3.5" />
              Unsold
              <span className="px-1.5 py-0.5 rounded bg-[var(--bg-card)] text-[var(--text-main)] font-mono text-[10px]">
                {unsoldList.length}
              </span>
            </button>

            {!isSpectator && (
              <button
                onClick={() => setTab('watchlist')}
                className={`touch-manipulation px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 shrink-0 transition ${
                  tab === 'watchlist'
                    ? 'bg-[var(--accent-primary)] text-black font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                <Star className="w-3.5 h-3.5" />
                Watchlist
                <span className="px-1.5 py-0.5 rounded bg-black/15 font-mono text-[10px]">
                  {watchlistPlayers.length}
                </span>
              </button>
            )}
          </div>

          <button
            onClick={onClose}
            className="touch-manipulation p-1.5 rounded-md hover:bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-main)] shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search player or set (e.g. Virat, M1)..."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-8 pr-3 py-1.5 text-xs text-[var(--text-main)] placeholder:text-[var(--text-muted)]/70 focus:outline-none focus:border-[var(--accent-tab)]"
            />
          </div>

          <div className="flex items-center gap-1 overflow-x-auto">
            {ROLE_FILTERS.map((rf) => (
              <button
                key={rf.id}
                onClick={() => setRoleFilter(rf.id)}
                className={`touch-manipulation px-2.5 py-1 rounded-md text-[11px] font-medium shrink-0 transition ${
                  roleFilter === rf.id
                    ? 'bg-[var(--accent-primary)] text-black font-semibold'
                    : 'bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {rf.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          {tab === 'watchlist' && !isSpectator && (
            <div className="rounded-lg border border-[var(--accent-price)]/40 bg-[var(--accent-price)]/10 px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <div className="text-[var(--text-main)]">
                <strong className="font-semibold">Private Watchlist</strong> · Only visible to you. Alerts fire once when bidding opens on a shortlisted player.
              </div>
              {onToggleChime && (
                <button
                  type="button"
                  onClick={onToggleChime}
                  className="touch-manipulation px-2.5 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-price)] text-[11px] font-medium flex items-center gap-1 shrink-0"
                  title={chimeEnabled ? 'Mute watchlist chime' : 'Enable watchlist chime'}
                >
                  {chimeEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  {chimeEnabled ? 'Chime On' : 'Chime Muted'}
                </button>
              )}
            </div>
          )}

          {filteredList.length === 0 ? (
            <div className="py-12 text-center text-xs text-[var(--text-muted)]">No matching players found.</div>
          ) : tab === 'sold' ? (
            <div className="space-y-2">
              <div className="text-[11px] text-[var(--text-muted)] font-medium">
                Sorted by highest price first ({filteredList.length} sold)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {filteredList.map(renderPlayerRow)}
              </div>
            </div>
          ) : (
            grouped.map((g) => (
              <div key={g.setName} className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded bg-[var(--accent-tab)]/20 text-[var(--accent-tab)] font-display font-bold text-xs">
                      {g.setName} {g.isAccelerated ? '· Accelerated' : ''}
                    </span>
                    {g.setName === currentSet && (
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-price)]">
                        Live
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-mono text-[var(--text-muted)]">{g.players.length} players</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {g.players.map(renderPlayerRow)}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
