import { useEffect, useState } from 'react';
import { Globe, Lock, Users, Eye, Play, RefreshCw, ArrowRight } from 'lucide-react';
import { API_URL, useSocket } from '../context/SocketContext.jsx';
import { TEAMS } from '../constants/teams.js';

export default function HomePage({ onEnterRoom }) {
  const { sessionId, deviceId, username, setUsername, activeRoomCode, setActiveRoomCode, serverWaking, connected } = useSocket();
  const [nameInput, setNameInput] = useState(username || '');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [publicRooms, setPublicRooms] = useState({ waiting: [], playing: [] });
  const [browserTab, setBrowserTab] = useState('all');
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [activeRoomExists, setActiveRoomExists] = useState(false);
  const [totalVisitors, setTotalVisitors] = useState(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!deviceId) return;
    fetch(`${API_URL}/api/visitors/ping`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId })
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.totalVisitors === 'number') {
          setTotalVisitors(data.totalVisitors);
        }
      })
      .catch(() => {});
  }, [deviceId, connected]);

  const fetchPublicRooms = async () => {
    setLoadingRooms(true);
    try {
      const res = await fetch(`${API_URL}/api/rooms/public`);
      if (res.ok) {
        const data = await res.json();
        setPublicRooms(data);
      }
    } catch {
      // ignore transient blip
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    fetchPublicRooms();
    const interval = setInterval(fetchPublicRooms, 10000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!activeRoomCode) {
      setActiveRoomExists(false);
      return;
    }
    fetch(`${API_URL}/api/rooms/${activeRoomCode}`)
      .then((r) => {
        if (r.ok) {
          setActiveRoomExists(true);
        } else if (r.status === 404) {
          setActiveRoomExists(false);
          setActiveRoomCode('');
        }
      })
      .catch(() => {
        // Do not wipe activeRoomCode on transient cold-start network errors
      });
  }, [activeRoomCode, connected]);

  const ensureUsername = () => {
    const clean = nameInput.trim();
    if (!clean) {
      setError('Enter a username first.');
      return null;
    }
    setUsername(clean);
    return clean;
  };

  const handleCreateRoom = async (type) => {
    setError('');
    const name = ensureUsername();
    if (!name) return;
    setCreating(true);
    try {
      const res = await fetch(`${API_URL}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, sessionId, username: name })
      });
      const text = await res.text();
      const data = text ? JSON.parse(text) : {};
      if (!res.ok) throw new Error(data.error || 'Server is starting up. Please try again in a moment.');
      onEnterRoom(data.code);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleJoinCode = async (e) => {
    e.preventDefault();
    setError('');
    const name = ensureUsername();
    if (!name) return;
    const code = roomCodeInput.trim().toUpperCase();
    if (!code) {
      setError('Enter a room code.');
      return;
    }
    try {
      const res = await fetch(`${API_URL}/api/rooms/${code}`);
      if (!res.ok) throw new Error('Room not found or has expired.');
      onEnterRoom(code);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRejoinActive = () => {
    setError('');
    const name = nameInput.trim() || username;
    if (!name) {
      setError('Enter a username first.');
      return;
    }
    if (name !== username) setUsername(name);
    onEnterRoom(activeRoomCode);
  };

  const handleJoinPublic = (code) => {
    setError('');
    const name = ensureUsername();
    if (!name) return;
    onEnterRoom(code);
  };

  const allRooms = [
    ...publicRooms.waiting.map((r) => ({ ...r, category: 'waiting' })),
    ...publicRooms.playing.map((r) => ({ ...r, category: 'playing' }))
  ];
  const displayedRooms =
    browserTab === 'waiting'
      ? allRooms.filter((r) => r.category === 'waiting')
      : browserTab === 'playing'
      ? allRooms.filter((r) => r.category === 'playing')
      : allRooms;

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-5 py-5 sm:py-8 space-y-6 animate-enter">
      {serverWaking && !connected && (
        <div className="rounded-xl border border-[var(--accent-tab)]/40 bg-[var(--accent-tab)]/10 px-4 py-2.5 flex items-center gap-2.5 text-xs text-[var(--text-main)]">
          <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0 text-[var(--accent-tab)]" />
          <span>Waking up auction server... On free hosting, the first connection can take 30–50 seconds.</span>
        </div>
      )}

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
        <div className="order-1 lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--accent-tab)]">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-tab)]" />
              Real-time 10-Team Cricket Auction
            </div>
            {totalVisitors !== null && (
              <div className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                <Users className="w-3 h-3 text-[var(--accent-tab)]" />
                <span>Visitors</span>
                <strong className="font-price text-[var(--accent-price)] tabular-nums">
                  {totalVisitors.toLocaleString('en-IN')}
                </strong>
              </div>
            )}
          </div>

          <h1 className="font-display font-bold text-3xl sm:text-5xl tracking-tight text-[var(--text-main)] leading-[1.05]">
            Outbid rivals. Build your{' '}
            <span className="text-[var(--accent-primary)]">IPL squad</span> live.
          </h1>

          <p className="text-sm sm:text-base text-[var(--text-muted)] max-w-lg leading-relaxed">
            No signup required. Claim a franchise with a fixed ₹120 Cr purse, bid across 31 sets in real time, and negotiate player trades.
          </p>
        </div>

        <div className="order-2 lg:col-span-5 lg:row-span-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4 shadow-sm">
          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
              Display Name
            </label>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Enter your name"
              maxLength={24}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)]/70 focus:outline-none focus:border-[var(--accent-tab)] transition"
            />
          </div>

          {error && (
            <div className="px-3 py-2 rounded-lg bg-[var(--accent-primary)]/15 border border-[var(--accent-primary)]/40 text-[var(--accent-primary)] text-xs font-medium">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => handleCreateRoom('public')}
              disabled={creating}
              className="touch-manipulation rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 text-black px-3.5 py-2.5 text-left transition flex items-center gap-2.5"
            >
              <Globe className="w-4 h-4 shrink-0" />
              <div>
                <div className="font-display font-bold text-sm leading-tight">Public Room</div>
                <div className="text-[11px] opacity-80">Open lobby</div>
              </div>
            </button>

            <button
              onClick={() => handleCreateRoom('private')}
              disabled={creating}
              className="touch-manipulation rounded-lg border border-[var(--border-subtle)] hover:border-[var(--accent-tab)] bg-[var(--bg-surface)] disabled:opacity-50 text-[var(--text-main)] px-3.5 py-2.5 text-left transition flex items-center gap-2.5"
            >
              <Lock className="w-4 h-4 text-[var(--accent-tab)] shrink-0" />
              <div>
                <div className="font-display font-bold text-sm leading-tight">Private Room</div>
                <div className="text-[11px] text-[var(--text-muted)]">Invite only</div>
              </div>
            </button>
          </div>

          <form onSubmit={handleJoinCode} className="pt-3 border-t border-[var(--border-subtle)] flex gap-2">
            <input
              type="text"
              value={roomCodeInput}
              onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
              placeholder="Enter room code"
              maxLength={8}
              className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm font-mono uppercase tracking-wider text-[var(--text-main)] placeholder:normal-case placeholder:tracking-normal placeholder:text-[var(--text-muted)]/70 focus:outline-none focus:border-[var(--accent-tab)]"
            />
            <button
              type="submit"
              className="touch-manipulation px-4 py-2 rounded-lg bg-[var(--accent-tab)] hover:opacity-90 text-white text-xs font-semibold transition"
            >
              Join
            </button>
          </form>
        </div>

        <div className="order-3 lg:col-span-7 flex flex-wrap items-center gap-1.5">
          {TEAMS.map((t) => (
            <span
              key={t.code}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-main)]"
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: t.color }} />
              {t.city}
            </span>
          ))}
        </div>
      </section>

      {activeRoomExists && activeRoomCode && (
        <div className="rounded-xl border border-[var(--accent-tab)]/40 bg-[var(--accent-tab)]/15 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-[var(--accent-tab)] animate-pulse" />
            <span className="text-sm font-medium text-[var(--text-main)]">
              Your room <span className="font-mono font-bold text-[var(--accent-price)]">{activeRoomCode}</span> is still active
            </span>
          </div>
          <button
            onClick={handleRejoinActive}
            className="touch-manipulation px-3.5 py-1.5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-black font-semibold text-xs flex items-center gap-1.5 transition"
          >
            Rejoin <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-2">
          <div className="flex items-center gap-5">
            <h2 className="font-display font-bold text-base sm:text-lg text-[var(--text-main)]">
              Public Rooms
            </h2>
            <div className="flex items-center gap-4 text-xs font-medium">
              {[
                { id: 'all', label: `All (${allRooms.length})` },
                { id: 'waiting', label: `Waiting (${publicRooms.waiting.length})` },
                { id: 'playing', label: `Playing (${publicRooms.playing.length})` }
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setBrowserTab(t.id)}
                  className={`touch-manipulation pb-2 -mb-2.5 border-b-2 transition ${
                    browserTab === t.id
                      ? 'border-[var(--accent-tab)] text-[var(--text-main)] font-semibold'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={fetchPublicRooms}
            className="touch-manipulation p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-main)] transition"
            title="Refresh rooms"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingRooms ? 'animate-spin text-[var(--accent-tab)]' : ''}`} />
          </button>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] divide-y divide-[var(--border-subtle)] overflow-hidden">
          {displayedRooms.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--text-muted)]">
              No public rooms active right now. Create one above to get started.
            </div>
          ) : (
            displayedRooms.map((r) => {
              const occupiedSet = new Set(r.occupied_team_codes || []);
              const availableTeams = Math.max(0, 10 - (r.occupied_teams || 0));
              const isWaiting = r.category === 'waiting';

              return (
                <div
                  key={r.code}
                  className="px-4 py-3 hover:bg-[var(--bg-card-elevated)]/60 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-mono font-semibold text-sm text-[var(--text-main)]">
                        #{r.code}
                      </span>
                      <span
                        className={`text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                          isWaiting
                            ? 'bg-[var(--accent-tab)]/20 text-[var(--accent-tab)]'
                            : 'bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]'
                        }`}
                      >
                        {r.status}
                      </span>
                      <span className="text-xs text-[var(--text-muted)] flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" /> {r.occupied_teams}/10 teams ({availableTeams} open)
                      </span>
                      <span className="text-xs text-[var(--text-muted)] flex items-center gap-1">
                        <Eye className="w-3.5 h-3.5" /> {r.spectator_count ?? 0} watching
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      {TEAMS.map((team) => {
                        const taken = occupiedSet.has(team.code);
                        return (
                          <span
                            key={team.code}
                            title={`${team.city}: ${taken ? 'Occupied' : 'Available'}`}
                            className={`h-1.5 w-4 rounded-full ${taken ? '' : 'bg-[var(--bg-surface)]'}`}
                            style={taken ? { backgroundColor: team.color } : undefined}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <button
                    onClick={() => handleJoinPublic(r.code)}
                    className={`touch-manipulation px-3.5 py-1.5 rounded-lg text-xs font-semibold transition shrink-0 flex items-center justify-center gap-1.5 ${
                      isWaiting
                        ? 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-black'
                        : 'border border-[var(--border-subtle)] hover:border-[var(--accent-tab)] text-[var(--text-main)]'
                    }`}
                  >
                    {isWaiting ? <Play className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    {isWaiting ? 'Join Room' : 'Watch / Join'}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
