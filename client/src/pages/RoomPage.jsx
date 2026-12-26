import { useEffect, useRef, useState } from 'react';
import {
  Copy, Check, Settings, Play, Pause, Square, Gavel,
  Users, ArrowLeftRight, MessageSquare, ShieldAlert, XCircle, Layers, Share2, RotateCcw, ArrowLeft, X, Star, Trophy, Eye, MoreVertical, Award
} from 'lucide-react';
import { useSocket } from '../context/SocketContext.jsx';
import { useSound } from '../context/SoundContext.jsx';
import { soundFX, unlockAudio } from '../utils/sound.js';
import { formatLakhs, getBidIncrement } from '../utils/formatters.js';
import { TEAM_MAP } from '../constants/teams.js';
import PlayerCard, { BidDock } from '../components/PlayerCard.jsx';
import SquadView from '../components/SquadView.jsx';
import TradeBoard from '../components/TradeBoard.jsx';
import ChatFeed from '../components/ChatFeed.jsx';
import ParticipantsPanel from '../components/ParticipantsPanel.jsx';
import RoomSettingsModal from '../components/RoomSettingsModal.jsx';
import ResultsView from '../components/ResultsView.jsx';
import PlayersModal from '../components/PlayersModal.jsx';
import PurseOverviewModal from '../components/PurseOverviewModal.jsx';
import AwardsModal from '../components/AwardsModal.jsx';
import LeaderboardPanel from '../components/LeaderboardPanel.jsx';

export default function RoomPage({ roomCode, onLeaveRoom, onRegisterBack }) {
  const {
    socket,
    connected,
    sessionId,
    deviceId,
    username,
    setUsername,
    setActiveRoomCode,
    isKickedFromRoom,
    markKickedFromRoom,
    emitAsync
  } = useSocket();
  const { play } = useSound();

  const [state, setState] = useState(null);
  const [nameDraft, setNameDraft] = useState(username || '');
  const [needsName, setNeedsName] = useState(!username);
  const [activeTab, setActiveTab] = useState('auction'); // auction | squads | trades | sets | chat | participants
  const [mobileSubTab, setMobileSubTab] = useState('chat'); // chat | squads | trades | participants
  const [resultsTab, setResultsTab] = useState('results'); // 'results' | 'trades' | 'squads' | 'chat'
  const [showSettings, setShowSettings] = useState(false);
  const [showPlayersModal, setShowPlayersModal] = useState(false);
  const [showPurseModal, setShowPurseModal] = useState(false);
  const [showClaimTeam, setShowClaimTeam] = useState(false);
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 1024 : false));
  const [vpHeight, setVpHeight] = useState(() =>
    typeof window !== 'undefined' ? (window.visualViewport?.height || window.innerHeight) : null
  );
  const [vpOffsetTop, setVpOffsetTop] = useState(() =>
    typeof window !== 'undefined' ? (window.visualViewport?.offsetTop || 0) : 0
  );
  const [chatInputFocused, setChatInputFocused] = useState(false);
  const menuRef = useRef(null);
  const [recentBids, setRecentBids] = useState([]);
  const [copied, setCopied] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [serverClockOffsetMs, setServerClockOffsetMs] = useState(0);
  const serverClockOffsetRef = useRef(0);
  const [saleOutcome, setSaleOutcome] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const saleTimerRef = useRef(null);
  const seenSaleKeysRef = useRef(new Set());
  const [watchlistIds, setWatchlistIds] = useState([]);
  const [watchlistBanner, setWatchlistBanner] = useState(null);
  const [watchlistGlow, setWatchlistGlow] = useState(false);
  const [chimeEnabled, setChimeEnabled] = useState(() => localStorage.getItem('ipl_watchlist_chime') !== 'false');
  const [reactions, setReactions] = useState([]);
  const [reactionsMuted, setReactionsMuted] = useState(() => localStorage.getItem('ipl_reactions_muted') === 'true');
  const [localAwardsStep, setLocalAwardsStep] = useState(null);
  const lastTickRef = useRef(-1);

  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    const updateViewport = () => {
      setIsMobile(window.innerWidth < 1024);
      setVpHeight(window.visualViewport?.height || window.innerHeight);
      setVpOffsetTop(window.visualViewport?.offsetTop || 0);
    };
    updateViewport();
    window.addEventListener('resize', updateViewport);
    window.visualViewport?.addEventListener('resize', updateViewport);
    window.visualViewport?.addEventListener('scroll', updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.visualViewport?.removeEventListener('resize', updateViewport);
      window.visualViewport?.removeEventListener('scroll', updateViewport);
    };
  }, []);

  useEffect(() => {
    if (!showHeaderMenu) return;
    const onDocClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setShowHeaderMenu(false);
      }
    };
    document.addEventListener('pointerdown', onDocClick);
    return () => document.removeEventListener('pointerdown', onDocClick);
  }, [showHeaderMenu]);

  useEffect(() => {
    if (isKickedFromRoom(roomCode)) {
      setActiveRoomCode('');
      setErrorMsg('You were kicked from this room and cannot rejoin from this browser or device.');
      return;
    }
    if (!socket || !connected || needsName || !username) return;
    setActiveRoomCode(roomCode);

    const joinNow = () => {
      if (isKickedFromRoom(roomCode)) return;
      emitAsync('room:join', { roomCode, sessionId, deviceId, username })
        .then((initialState) => {
          if (initialState) setState(initialState);
        })
        .catch((err) => {
          if (String(err.message || '').toLowerCase().includes('kicked')) {
            markKickedFromRoom(roomCode);
            setActiveRoomCode('');
          }
          setErrorMsg(err.message);
        });
    };

    joinNow();

    // Recover immediately when phone user returns from a call, WhatsApp, or another browser tab
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        if (!socket.connected) {
          socket.connect();
        } else {
          joinNow();
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    // Do NOT emit room:leave on effect cleanup / React StrictMode remounts;
    // real disconnects are handled cleanly on socket disconnect & explicit Back-to-Home.
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [socket, connected, roomCode, sessionId, username, needsName]);

  useEffect(() => {
    if (!socket) return;

    const onState = (newState) => {
      if (newState?.room?.serverNow) {
        const offset = Number(newState.room.serverNow) - Date.now();
        serverClockOffsetRef.current = offset;
        setServerClockOffsetMs(offset);
      }
      if (newState?.room?.current_player_id) {
        if (saleTimerRef.current) clearTimeout(saleTimerRef.current);
        setSaleOutcome(null);
      }
      setState((prev) => {
        if (prev?.room?.current_player_id !== newState?.room?.current_player_id) {
          setRecentBids([]);
        }
        return newState;
      });
    };
    const onChat = (msg) => {
      setState((prev) => (prev ? { ...prev, chatMessages: [...prev.chatMessages, msg] } : prev));
    };
    const onBid = ({ teamCode, amount, phaseEndsAt, serverNow, nextBidAmount, hikeCooldownEndsAt, hikeCooldownMs }) => {
      if (serverNow) {
        const offset = Number(serverNow) - Date.now();
        serverClockOffsetRef.current = offset;
        setServerClockOffsetMs(offset);
      }
      play('bid');
      if (navigator.vibrate) navigator.vibrate(15);
      setRecentBids((prev) => [...prev.slice(-2), { teamCode, amount }]);
      if (phaseEndsAt) {
        setState((prev) =>
          prev
            ? {
                ...prev,
                room: {
                  ...prev.room,
                  current_bid: amount,
                  highest_bidder_team_code: teamCode,
                  phase_ends_at: phaseEndsAt,
                  nextBidAmount: nextBidAmount ?? prev.room.nextBidAmount,
                  hikeCooldownEndsAt: hikeCooldownEndsAt !== undefined ? hikeCooldownEndsAt : prev.room.hikeCooldownEndsAt,
                  hikeCooldownMs: hikeCooldownMs !== undefined ? hikeCooldownMs : prev.room.hikeCooldownMs
                }
              }
            : prev
        );
      }
    };
    const onSold = ({ player, teamCode, price, nextPlayerPreview }) => {
      const key = `sold:${player?.id}:${teamCode}:${price}`;
      if (seenSaleKeysRef.current.has(key)) return;
      seenSaleKeysRef.current.add(key);

      if (nextPlayerPreview?.image_url) {
        const img = new Image();
        img.src = nextPlayerPreview.image_url;
      }

      play('sold');
      if (navigator.vibrate) navigator.vibrate([25, 40, 25]);
      setRecentBids([]);
      setSaleOutcome({ type: 'sold', player, teamCode, price });
      if (saleTimerRef.current) clearTimeout(saleTimerRef.current);
      saleTimerRef.current = setTimeout(() => setSaleOutcome(null), 2100);
    };
    const onUnsold = ({ player, nextPlayerPreview }) => {
      const key = `unsold:${player?.id}:${Date.now().toString().slice(0, -3)}`;
      if (seenSaleKeysRef.current.has(key)) return;
      seenSaleKeysRef.current.add(key);

      if (nextPlayerPreview?.image_url) {
        const img = new Image();
        img.src = nextPlayerPreview.image_url;
      }

      play('unsold');
      setRecentBids([]);
      setSaleOutcome({ type: 'unsold', player });
      if (saleTimerRef.current) clearTimeout(saleTimerRef.current);
      saleTimerRef.current = setTimeout(() => setSaleOutcome(null), 2100);
    };
    const onStarted = () => play('start');
    const onEnded = () => play('end');
    const onBidRestarted = () => {
      setRecentBids([]);
      setState((prev) =>
        prev
          ? {
              ...prev,
              room: {
                ...prev.room,
                hikeCooldownEndsAt: null,
                hikeCooldownMs: 0
              }
            }
          : prev
      );
    };
    const onKicked = ({ sessionId: kickedId, deviceId: kickedDevId }) => {
      if (kickedId === sessionId || (kickedDevId && kickedDevId === deviceId)) {
        markKickedFromRoom(roomCode);
        setActiveRoomCode('');
        alert('You have been kicked from the room by the host and cannot rejoin from this browser/device.');
        onLeaveRoom();
      }
    };
    const onDeleted = ({ message }) => {
      setActiveRoomCode('');
      alert(message || 'Room has been closed.');
      onLeaveRoom();
    };
    const onReaction = (item) => {
      if (!item?.id) return;
      setReactions((prev) => [...prev.slice(-29), item]);
      setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== item.id));
      }, 2050);
    };

    socket.on('room:state', onState);
    socket.on('chat:message', onChat);
    socket.on('auction:bid', onBid);
    socket.on('player:sold', onSold);
    socket.on('player:unsold', onUnsold);
    socket.on('auction:started', onStarted);
    socket.on('auction:ended', onEnded);
    socket.on('auction:bidRestarted', onBidRestarted);
    socket.on('participant:kicked', onKicked);
    socket.on('room:deleted', onDeleted);
    socket.on('reaction:burst', onReaction);

    return () => {
      socket.off('room:state', onState);
      socket.off('chat:message', onChat);
      socket.off('auction:bid', onBid);
      socket.off('player:sold', onSold);
      socket.off('player:unsold', onUnsold);
      socket.off('auction:started', onStarted);
      socket.off('auction:ended', onEnded);
      socket.off('auction:bidRestarted', onBidRestarted);
      socket.off('participant:kicked', onKicked);
      socket.off('room:deleted', onDeleted);
      socket.off('reaction:burst', onReaction);
    };
  }, [socket, sessionId, play]);

  useEffect(() => {
    const endsAt = state?.room?.phase_ends_at;
    if (!endsAt) {
      setSecondsLeft(0);
      lastTickRef.current = -1;
      return;
    }

    const update = () => {
      const correctedNow = Date.now() + serverClockOffsetRef.current;
      const diff = Math.max(0, Math.ceil((new Date(endsAt).getTime() - correctedNow) / 1000));
      setSecondsLeft(diff);
      if (diff > 0 && diff <= 3 && diff !== lastTickRef.current && state?.room?.status === 'live') {
        lastTickRef.current = diff;
        play('tick');
      }
    };

    update();
    const id = setInterval(update, 80);
    return () => clearInterval(id);
  }, [state?.room?.phase_ends_at, state?.room?.status, play]);

  const currentTeamCodeForWl = state?.participants?.find((p) => p.session_id === sessionId)?.team_code || null;

  useEffect(() => {
    if (!socket || !connected || !state?.room?.code || !currentTeamCodeForWl) {
      setWatchlistIds([]);
      return;
    }
    emitAsync('watchlist:get')
      .then((res) => {
        if (Array.isArray(res?.playerIds)) setWatchlistIds(res.playerIds);
      })
      .catch(() => {});
  }, [socket, connected, state?.room?.code, currentTeamCodeForWl]);

  useEffect(() => {
    const cp = state?.currentPlayer;
    const rm = state?.room;
    if (!cp || !rm || rm.status !== 'live' || !currentTeamCodeForWl || saleOutcome) {
      setWatchlistBanner(null);
      setWatchlistGlow(false);
      return;
    }
    if (!watchlistIds.includes(cp.player_id)) {
      setWatchlistGlow(false);
      setWatchlistBanner(null);
      return;
    }

    const storageKey = `ipl_wl_alerted_${roomCode}`;
    const roundKey = `${rm.auction_phase}:${cp.player_id}`;
    let seen = [];
    try {
      seen = JSON.parse(localStorage.getItem(storageKey) || '[]');
    } catch {
      seen = [];
    }
    if (seen.includes(roundKey)) return;

    seen.push(roundKey);
    try {
      localStorage.setItem(storageKey, JSON.stringify(seen.slice(-400)));
    } catch {
      // ignore storage quota errors
    }

    setWatchlistBanner({
      name: cp.name,
      basePrice: cp.base_price,
      key: roundKey
    });
    setWatchlistGlow(true);
    if (chimeEnabled) soundFX.watchlistChime();
    if (navigator.vibrate) navigator.vibrate([35, 30, 55]);

    const t = setTimeout(() => {
      setWatchlistBanner((prev) => (prev?.key === roundKey ? null : prev));
    }, 3000);
    return () => clearTimeout(t);
  }, [state?.currentPlayer?.player_id, state?.room?.status, state?.room?.auction_phase, currentTeamCodeForWl, watchlistIds, roomCode, chimeEnabled, saleOutcome]);

  useEffect(() => {
    if (!onRegisterBack) return;
    const status = state?.room?.status;
    const inResultsSubTab = status === 'results' && resultsTab !== 'results';
    const inLiveSubTab =
      (status === 'live' || status === 'paused') &&
      (activeTab !== 'auction' || mobileSubTab !== 'chat');
    const inLobbySubTab =
      (status === 'waiting' || status === 'countdown') && activeTab !== 'auction';

    if (showClaimTeam || showPlayersModal || showPurseModal || inResultsSubTab || inLiveSubTab || inLobbySubTab) {
      onRegisterBack({
        label: 'Back to Auction',
        fn: () => {
          setShowClaimTeam(false);
          setShowPlayersModal(false);
          setShowPurseModal(false);
          setActiveTab('auction');
          setMobileSubTab('chat');
          setResultsTab('results');
        }
      });
    } else {
      onRegisterBack({
        label: 'Back to Home',
        fn: () => {
          socket?.emit('room:leave');
          onLeaveRoom();
        }
      });
    }
    return () => onRegisterBack(null);
  }, [
    onRegisterBack,
    onLeaveRoom,
    state?.room?.status,
    showClaimTeam,
    showPlayersModal,
    showPurseModal,
    activeTab,
    mobileSubTab,
    resultsTab
  ]);

  const inviteUrl = `${window.location.origin}/?room=${roomCode}`;

  const copyInvite = () => {
    navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const shareInvite = async () => {
    const shareText = `Join my IPL Auction Arena room #${roomCode}: ${inviteUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `IPL Auction Arena #${roomCode}`, text: shareText, url: inviteUrl });
        return;
      } catch {
        // user cancelled native share, fallback below
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener,noreferrer');
  };

  const toggleReactionsMute = () => {
    setReactionsMuted((prev) => {
      const next = !prev;
      localStorage.setItem('ipl_reactions_muted', String(next));
      return next;
    });
  };

  const chatReactionProps = {
    reactions,
    reactionsMuted,
    onToggleReactionsMute: toggleReactionsMute,
    onSendReaction: (emoji) => handleAction('reaction:send', { emoji })
  };

  const handleAction = async (event, payload = {}) => {
    setErrorMsg('');
    try {
      await emitAsync(event, payload);
    } catch (err) {
      setErrorMsg(err.message);
      setTimeout(() => setErrorMsg(''), 4000);
    }
  };

  if (needsName) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!nameDraft.trim()) return;
            setUsername(nameDraft.trim());
            setNeedsName(false);
          }}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 space-y-4 shadow-xl"
        >
          <h2 className="font-display font-bold text-xl text-[var(--text-main)]">
            Join Room #{roomCode}
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Enter a display name to join this auction room.
          </p>
          <input
            type="text"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            placeholder="Your username"
            maxLength={24}
            required
            autoFocus
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--text-main)]"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-black font-semibold text-sm"
          >
            Enter Room
          </button>
        </form>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-3">
        {errorMsg ? (
          <div className="p-4 rounded-xl bg-[var(--accent-primary)]/15 border border-[var(--accent-primary)]/40 text-[var(--accent-primary)] text-sm">
            {errorMsg}
          </div>
        ) : (
          <p className="text-sm text-[var(--text-muted)] animate-pulse">Connecting to Room #{roomCode}...</p>
        )}
      </div>
    );
  }

  const { room, teams, participants, currentPlayer, sets, roomPlayers, trades, chatMessages } = state;
  const me = participants.find((p) => p.session_id === sessionId);
  const myTeamCode = me?.team_code || null;
  const myTeam = teams.find((t) => t.team_code === myTeamCode);
  const isSpectator = !myTeamCode;

  const isEffectiveHost = room.host_session_id === sessionId || room.temp_host_session_id === sessionId;
  const isHostOrCoHost = isEffectiveHost || room.co_host_session_id === sessionId;
  const occupiedCount = teams.filter((t) => t.owner_session_id).length;
  const playerParticipants = participants.filter((p) => Boolean(p.team_code));
  const spectatorParticipants = participants.filter((p) => !p.team_code);
  const onlinePlayerCount = playerParticipants.filter((p) => p.is_online).length;
  const onlineSpectatorCount = spectatorParticipants.filter((p) => p.is_online).length;
  const pendingTradesForMe = trades.filter((tr) => tr.status === 'pending' && tr.target_team === myTeamCode).length;

  if (room.status === 'results') {
    const awardsData = room.awards_data || [];
    const syncedAwardsOpen = Boolean(room.awards_state?.open);
    const awardsModalOpen = syncedAwardsOpen || localAwardsStep !== null;

    return (
      <>
        <div className="max-w-6xl mx-auto px-3 sm:px-5 py-4 space-y-4 animate-enter">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <span className="font-mono font-semibold text-xs text-[var(--accent-tab)]">#{room.code}</span>
            <span className="text-xs text-[var(--text-muted)]">Post-Auction Results & Trading</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {isEffectiveHost && (
              <button
                type="button"
                onClick={() => handleAction('awards:control', { action: 'open' })}
                className="touch-manipulation px-3 py-1.5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-black text-xs font-bold flex items-center gap-1.5 transition"
              >
                <Trophy className="w-3.5 h-3.5" />
                {room.awards_state?.shownOnce ? 'Replay Awards' : 'Show Awards'}
              </button>
            )}
            {[
              { id: 'results', label: 'Final Squads' },
              { id: 'leaderboard', label: 'Leaderboard', icon: Award },
              { id: 'awards', label: `Awards (${awardsData.length})` },
              { id: 'trades', label: 'Trades', badge: pendingTradesForMe },
              { id: 'squads', label: 'Squads' },
              { id: 'chat', label: 'Chat', mobileOnly: true }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setResultsTab(tab.id)}
                className={`${tab.mobileOnly ? 'lg:hidden' : ''} touch-manipulation px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition ${
                  resultsTab === tab.id
                    ? 'bg-[var(--accent-tab)] text-white'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {tab.id === 'awards' && <Trophy className="w-3.5 h-3.5 text-[var(--accent-price)]" />}
                {tab.id === 'leaderboard' && <Award className="w-3.5 h-3.5 text-[var(--accent-price)]" />}
                <span>{tab.label}</span>
                {tab.badge > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[var(--accent-primary)] text-black text-[10px] font-bold">
                    {tab.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {errorMsg && (
          <div className="p-2.5 rounded-lg bg-[var(--accent-primary)]/15 border border-[var(--accent-primary)]/40 text-[var(--accent-primary)] text-xs font-medium flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8">
            {resultsTab === 'results' && (
              <div className="space-y-3">
                {awardsData.length > 0 && (
                  <div className="rounded-xl border border-[var(--accent-price)]/40 bg-[var(--bg-card)] p-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-[var(--text-main)]">
                      <Trophy className="w-4 h-4 text-[var(--accent-price)] shrink-0" />
                      <span>
                        <strong>Auction Awards & Best XI Leaderboard Ready</strong> ({awardsData.length} awards)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setResultsTab('leaderboard')}
                        className="touch-manipulation px-3 py-1 rounded-md bg-[var(--accent-tab)] text-white text-xs font-bold transition"
                      >
                        Leaderboard
                      </button>
                      <button
                        type="button"
                        onClick={() => setResultsTab('awards')}
                        className="touch-manipulation px-3 py-1 rounded-md bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-black text-xs font-bold transition"
                      >
                        Awards
                      </button>
                    </div>
                  </div>
                )}
                <ResultsView teams={teams} cleanupAt={room.cleanup_at} />
              </div>
            )}
            {resultsTab === 'leaderboard' && (
              <LeaderboardPanel leaderboard={state.leaderboard} />
            )}
            {resultsTab === 'awards' && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
                  <div className="flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-[var(--accent-price)]" />
                    <h3 className="font-display font-bold text-base text-[var(--text-main)]">
                      Auction Awards
                    </h3>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {awardsData.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setLocalAwardsStep(0)}
                        className="touch-manipulation px-3 py-1.5 rounded-lg bg-[var(--accent-tab)] text-white text-xs font-bold transition"
                      >
                        Play Reveal
                      </button>
                    )}
                    {isEffectiveHost && awardsData.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleAction('awards:control', { action: 'open' })}
                        className="touch-manipulation px-3 py-1.5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-black text-xs font-bold transition"
                      >
                        Show Live to All
                      </button>
                    )}
                  </div>
                </div>
                {awardsData.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                    Not enough auction sales or bids were recorded in this room to generate awards.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {awardsData.map((aw) => (
                      <div key={aw.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-2">
                        <div>
                          <div className="font-display font-bold text-xs uppercase tracking-wider text-[var(--accent-price)]">
                            {aw.title}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">{aw.subtitle}</div>
                        </div>
                        <div className="space-y-1.5">
                          {aw.winners.map((w, idx) => (
                            <div key={`${aw.id}-${w.teamCode}-${idx}`} className="flex items-center justify-between gap-2 text-xs">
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
                )}
              </div>
            )}
            {resultsTab === 'trades' && (
              <TradeBoard
                teams={teams}
                trades={trades}
                roomPlayers={roomPlayers}
                settings={room.settings}
                myTeamCode={myTeamCode}
                isSpectator={isSpectator}
                onProposeTrade={(payload) => emitAsync('trade:propose', payload)}
                onRespondTrade={(tradeId, action) => handleAction('trade:respond', { tradeId, action })}
              />
            )}
            {resultsTab === 'squads' && (
              <SquadView
                teams={teams}
                myTeamCode={myTeamCode}
                trades={trades}
                settings={room.settings}
                isSpectator={isSpectator}
                onToggleTradeAvailability={(playerId) => handleAction('trade:toggleAvailability', { playerId })}
              />
            )}
            {resultsTab === 'chat' && (
              <ChatFeed
                messages={chatMessages}
                onSend={(message) => handleAction('chat:send', { message })}
                {...chatReactionProps}
              />
            )}
          </div>
          <div className="hidden lg:block lg:col-span-4 sticky top-16">
            <ChatFeed
              messages={chatMessages}
              onSend={(message) => handleAction('chat:send', { message })}
              {...chatReactionProps}
            />
          </div>
        </div>
      </div>

      {awardsModalOpen && (
        <AwardsModal
          awards={awardsData}
          step={syncedAwardsOpen ? (room.awards_state?.step ?? 0) : localAwardsStep}
          isEffectiveHost={isEffectiveHost}
          localMode={!syncedAwardsOpen}
          onNext={() => {
            if (syncedAwardsOpen && isEffectiveHost) {
              handleAction('awards:control', { action: 'next' });
            } else {
              setLocalAwardsStep((s) => Math.min(awardsData.length, (s ?? 0) + 1));
            }
          }}
          onClose={() => {
            if (syncedAwardsOpen && isEffectiveHost) {
              handleAction('awards:control', { action: 'close' });
            } else {
              setLocalAwardsStep(null);
            }
          }}
        />
      )}
    </>
    );
  }

  const isLiveOrPaused = room.status === 'live' || room.status === 'paused';
  const nextBid = room.nextBidAmount || 0;
  const increment = currentPlayer ? getBidIncrement(currentPlayer.base_price) : 0;
  const isHighestBidder = room.highest_bidder_team_code === myTeamCode;
  const isAccel = room.auction_phase !== 'normal' || currentPlayer?.is_accelerated;
  const totalDurationSec = isAccel ? 3 : (room.settings?.bidTimerSec ?? 10);

  const dockProps = {
    player: currentPlayer,
    currentBid: room.current_bid,
    highestBidderTeamCode: room.highest_bidder_team_code,
    isPaused: room.status === 'paused',
    auctionPhase: room.auction_phase,
    settings: room.settings,
    isSpectator,
    myTeam,
    nextBid,
    increment,
    isHighestBidder,
    canBid: room.status === 'live' && Boolean(currentPlayer),
    onBid: (bidAmount) => handleAction('auction:bid', { bidAmount: bidAmount ?? nextBid }),
    onOpenPlayersModal: () => setShowPlayersModal(true),
    onOpenPurseModal: () => setShowPurseModal(true),
    onOpenClaimTeam: () => setShowClaimTeam(true),
    onOpenSquads: () => {
      setActiveTab('squads');
      setMobileSubTab('squads');
    },
    lateJoinEnabled: room.settings?.lateJoin !== false,
    occupiedCount,
    hikeCooldownEndsAt: room.hikeCooldownEndsAt || null,
    hikeCooldownMs: room.hikeCooldownMs || 0
  };

  const isKeyboardOpen =
    isMobile &&
    (chatInputFocused ||
      (vpHeight !== null && typeof window !== 'undefined' && window.innerHeight - vpHeight > 140));
  const hideDockForChatKeyboard = isKeyboardOpen && mobileSubTab === 'chat' && activeTab === 'auction';

  return (
    <div
      style={
        isLiveOrPaused && isMobile && vpHeight
          ? isKeyboardOpen
            ? {
                top: `${Math.max(0, vpOffsetTop)}px`,
                height: `${Math.max(240, vpHeight)}px`,
                zIndex: 40
              }
            : { height: `${Math.max(320, vpHeight - 44)}px` }
          : undefined
      }
      className={`max-w-6xl mx-auto px-2.5 sm:px-5 animate-enter ${
        isLiveOrPaused
          ? 'fixed inset-x-0 top-11 z-20 lg:static lg:inset-auto flex flex-col pt-1.5 pb-0 lg:py-4 gap-1.5 lg:gap-3 bg-[var(--bg-app)] overflow-hidden lg:overflow-visible'
          : 'py-3 sm:py-4 space-y-3'
      }`}
    >
      {/* Slim Room Action Bar */}
      <div className="shrink-0 flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono font-semibold text-xs text-[var(--accent-tab)] shrink-0">
            #{room.code}
          </span>
          <span
            className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-muted)] shrink-0"
            title="Online team owners"
          >
            Online {onlinePlayerCount}/{occupiedCount}
          </span>
          {spectatorParticipants.length > 0 && (
            <span
              className="inline-flex items-center gap-0.5 text-[11px] font-mono text-[var(--text-muted)] shrink-0"
              title={`${onlineSpectatorCount} online spectator${onlineSpectatorCount === 1 ? '' : 's'}`}
            >
              <Eye className="w-3 h-3" />
              {onlineSpectatorCount}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isEffectiveHost && (room.status === 'waiting' || room.status === 'countdown') && (
            <button
              onClick={() => handleAction('auction:start')}
              disabled={occupiedCount < 1}
              className="touch-manipulation inline-flex items-center gap-1 text-xs font-bold px-3 py-1 rounded-md bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-40 text-black transition"
            >
              <Play className="w-3 h-3" /> Start ({occupiedCount}/10)
            </button>
          )}

          {isHostOrCoHost && room.status === 'live' && (
            <button
              onClick={() => handleAction('auction:pause')}
              className="touch-manipulation inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-md bg-[var(--accent-tab)] text-white hover:opacity-90 transition"
            >
              <Pause className="w-3 h-3" /> Pause
            </button>
          )}

          {isHostOrCoHost && room.status === 'paused' && (
            <button
              onClick={() => handleAction('auction:resume')}
              className="touch-manipulation inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-md bg-[var(--accent-primary)] text-black hover:bg-[var(--accent-primary-hover)] transition"
            >
              <Play className="w-3 h-3" /> Resume
            </button>
          )}

          {isEffectiveHost && isLiveOrPaused && currentPlayer && (
            <button
              onClick={() => handleAction('auction:restartBid')}
              className="touch-manipulation inline-flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-main)] hover:border-[var(--accent-tab)] transition"
              title="Restart bidding for current player from base price"
            >
              <RotateCcw className="w-3 h-3 text-[var(--accent-tab)]" />
              <span className="hidden sm:inline">Restart Bid</span>
            </button>
          )}

          {/* Unified Menu for Copy, Share, Settings, and End (with confirmation) */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setShowHeaderMenu((v) => !v)}
              className="touch-manipulation inline-flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-main)] hover:border-[var(--accent-tab)] transition"
              title="Room actions menu"
              aria-label="Room actions menu"
            >
              <MoreVertical className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Menu</span>
            </button>

            {showHeaderMenu && (
              <div className="absolute right-0 mt-1.5 w-44 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl p-1.5 space-y-1 z-50">
                <button
                  type="button"
                  onClick={() => {
                    copyInvite();
                    setShowHeaderMenu(false);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium text-[var(--text-main)] hover:bg-[var(--bg-surface)] flex items-center gap-2 transition"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[var(--accent-tab)]" /> : <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />}
                  <span>{copied ? 'Link Copied' : 'Copy Invite Link'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    shareInvite();
                    setShowHeaderMenu(false);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium text-[var(--text-main)] hover:bg-[var(--bg-surface)] flex items-center gap-2 transition"
                >
                  <Share2 className="w-3.5 h-3.5 text-[var(--accent-tab)]" />
                  <span>Share Room</span>
                </button>

                {isEffectiveHost && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowSettings(true);
                      setShowHeaderMenu(false);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium text-[var(--text-main)] hover:bg-[var(--bg-surface)] flex items-center gap-2 transition"
                  >
                    <Settings className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    <span>Room Settings</span>
                  </button>
                )}

                {isEffectiveHost && isLiveOrPaused && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowHeaderMenu(false);
                      if (confirm('End the auction and move to final results?')) {
                        handleAction('auction:end');
                      }
                    }}
                    className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-bold bg-[#EF4444] hover:opacity-90 text-black flex items-center gap-2 transition"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>End Auction</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="shrink-0 p-2 rounded-lg bg-[var(--accent-primary)]/15 border border-[var(--accent-primary)]/40 text-[var(--accent-primary)] text-xs font-medium flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {room.status === 'countdown' && (
        <div className="rounded-xl border border-[var(--accent-tab)]/40 bg-[var(--accent-tab)]/15 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-display font-bold text-base text-[var(--accent-tab)]">
              All 10 teams occupied — starting in {secondsLeft}s
            </div>
            <p className="text-xs text-[var(--text-muted)]">Get ready for the opening set.</p>
          </div>
          {isEffectiveHost && (
            <button
              onClick={() => handleAction('auction:cancelCountdown')}
              className="px-3 py-1.5 rounded-md bg-[var(--bg-card)] text-[var(--text-main)] border border-[var(--border-subtle)] text-xs font-semibold flex items-center gap-1.5"
            >
              <XCircle className="w-3.5 h-3.5" /> Cancel
            </button>
          )}
        </div>
      )}

      {/* Desktop Top Underline Tabs OR Compact 6-Tab Mobile Lobby Bar (fits cleanly on 360px) */}
      <div
        className={`${
          isLiveOrPaused
            ? 'hidden lg:flex lg:gap-5'
            : 'grid grid-cols-6 lg:flex lg:gap-5'
        } shrink-0 items-center border-b border-[var(--border-subtle)] text-[11px] sm:text-xs font-medium`}
      >
        {[
          { id: 'auction', label: isLiveOrPaused ? 'Live Auction' : 'Teams', icon: Gavel },
          { id: 'squads', label: 'Squads', icon: Users },
          { id: 'trades', label: `Trades${pendingTradesForMe ? ` (${pendingTradesForMe})` : ''}`, icon: ArrowLeftRight },
          { id: 'sets', label: 'Sets', icon: Layers },
          { id: 'chat', label: 'Chat', icon: MessageSquare, mobileOnly: true },
          { id: 'participants', label: `Users (${participants.length})`, shortLabel: 'Users', icon: Users }
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`${tab.mobileOnly ? 'lg:hidden' : ''} touch-manipulation py-2 lg:pb-2.5 border-b-2 flex flex-col lg:flex-row items-center justify-center gap-0.5 lg:gap-1.5 transition min-w-0 ${
                active
                  ? 'border-[var(--accent-tab)] text-[var(--text-main)] font-semibold'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate max-w-full lg:hidden">{tab.shortLabel || tab.label}</span>
              <span className="hidden lg:inline">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Content Workspace */}
      <div
        className={
          isLiveOrPaused
            ? 'flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-2 lg:gap-4 lg:items-start'
            : 'grid grid-cols-1 lg:grid-cols-12 gap-4 items-start'
        }
      >
        <div className={`lg:col-span-8 ${isLiveOrPaused ? 'flex-1 min-h-0 w-full flex flex-col gap-2 lg:block lg:space-y-3' : 'space-y-3'}`}>
          {activeTab === 'auction' && (
            <>
              {/* LOBBY TEAM SELECTION */}
              {(room.status === 'waiting' || room.status === 'countdown') && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white">
                        Choose your franchise ({occupiedCount}/10)
                      </h2>
                      <p className="text-xs text-slate-500">
                        Starting purse ₹120 Cr · Claim at least 1 team to start.
                      </p>
                    </div>
                    {myTeamCode && (
                      <button
                        onClick={() => handleAction('team:leave')}
                        className="text-xs font-medium px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Release {TEAM_MAP[myTeamCode]?.city}
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {teams.map((t) => {
                      const isMine = t.team_code === myTeamCode;
                      const isOccupied = Boolean(t.owner_session_id);
                      return (
                        <button
                          key={t.team_code}
                          onClick={() => !isOccupied && handleAction('team:select', { teamCode: t.team_code })}
                          disabled={isOccupied && !isMine}
                          className={`touch-manipulation p-3 rounded-xl border text-left transition flex flex-col justify-between min-h-[86px] ${
                            isMine
                              ? 'border-transparent ring-2 ring-[var(--accent-tab)] shadow-sm'
                              : isOccupied
                              ? 'opacity-55 border-[var(--border-subtle)] bg-[var(--bg-surface)] cursor-not-allowed'
                              : 'border-[var(--border-subtle)] hover:border-[var(--accent-tab)] bg-[var(--bg-card)]'
                          }`}
                          style={isMine ? { backgroundColor: t.color, color: t.textColor } : undefined}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: t.color }}
                            />
                            <span className="text-[10px] font-mono opacity-70">{t.team_code}</span>
                          </div>
                          <div>
                            <div className="font-display font-bold text-base leading-tight">{t.city}</div>
                            <div className="text-[11px] truncate opacity-80">
                              {isMine ? 'Your Team' : isOccupied ? t.ownerUsername : 'Available'}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* DESIGN A: LIVE / PAUSED AUCTION (Hero Stage + Flexible Middle + Sticky Bottom Thumb Dock) */}
              {isLiveOrPaused && (
                <>
                  {(!hideDockForChatKeyboard || (vpHeight && vpHeight >= 360)) && (
                  <div className="shrink-0 space-y-1.5">
                    {watchlistBanner && (
                      <button
                        type="button"
                        onClick={() => setWatchlistBanner(null)}
                        className="w-full rounded-lg border border-[var(--accent-price)]/70 bg-[var(--bg-card)] px-3 py-1.5 text-left flex items-center justify-between gap-2 text-xs text-[var(--text-main)] shadow-sm"
                      >
                        <span className="flex items-center gap-1.5 min-w-0 truncate">
                          <Star className="w-3.5 h-3.5 fill-[var(--accent-price)] text-[var(--accent-price)] shrink-0" />
                          <strong className="text-[var(--accent-price)] shrink-0">Watchlist up!</strong>
                          <span className="truncate font-semibold">{watchlistBanner.name}</span>
                          <span className="font-mono text-[var(--accent-price)] shrink-0">
                            · {formatLakhs(watchlistBanner.basePrice)}
                          </span>
                        </span>
                        <span className="text-[10px] text-[var(--text-muted)] shrink-0">Close</span>
                      </button>
                    )}

                    <PlayerCard
                      player={currentPlayer}
                      currentBid={room.current_bid}
                      highestBidderTeamCode={room.highest_bidder_team_code}
                      myTeamCode={myTeamCode}
                      saleOutcome={saleOutcome}
                      recentBids={recentBids}
                      phaseEndsAt={room.phase_ends_at}
                      serverClockOffsetMs={serverClockOffsetMs}
                      totalDurationSec={totalDurationSec}
                      secondsLeft={secondsLeft}
                      isPaused={room.status === 'paused'}
                      pausedRemainingMs={room.pausedRemainingMs}
                      isSpectator={isSpectator}
                      isWatchlisted={Boolean(currentPlayer && watchlistIds.includes(currentPlayer.player_id))}
                      watchlistGlow={watchlistGlow}
                      onToggleWatchlist={async (playerId) => {
                        try {
                          const res = await emitAsync('watchlist:toggle', { playerId });
                          if (Array.isArray(res?.playerIds)) setWatchlistIds(res.playerIds);
                        } catch (err) {
                          setErrorMsg(err.message);
                        }
                      }}
                    />

                    {/* Desktop BidDock right below Hero Stage */}
                    <div className="hidden lg:block rounded-xl border border-[var(--border-subtle)] overflow-hidden">
                      <BidDock {...dockProps} />
                    </div>
                  </div>
                  )}

                  {/* Mobile Middle Flexible Tabs & Stream (Zero Page/Chat Scroll, Flush Input + BidDock) */}
                  <div className="lg:hidden flex-1 min-h-0 flex flex-col">
                    <div className="shrink-0 grid grid-cols-4 border-b border-[var(--border-subtle)] text-xs font-medium">
                      {[
                        { id: 'chat', label: 'Chat', count: chatMessages.length },
                        { id: 'squads', label: 'Squads', count: myTeam?.squadCount ?? 0 },
                        { id: 'trades', label: 'Trades', count: pendingTradesForMe },
                        { id: 'participants', label: 'Users', count: participants.length }
                      ].map((tab) => {
                        const active = mobileSubTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            onClick={() => setMobileSubTab(tab.id)}
                            className={`touch-manipulation py-1.5 px-1 border-b-2 flex items-center justify-center gap-1 transition ${
                              active
                                ? 'border-[var(--accent-tab)] text-[var(--text-main)] font-semibold'
                                : 'border-transparent text-[var(--text-muted)]'
                            }`}
                          >
                            <span>{tab.label}</span>
                            {tab.count > 0 && (
                              <span className="px-1 rounded bg-[var(--bg-card)] font-mono text-[10px] text-[var(--text-main)]">
                                {tab.count}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
                      {mobileSubTab === 'chat' && (
                        <ChatFeed
                          compact
                          messages={chatMessages}
                          onSend={(message) => handleAction('chat:send', { message })}
                          onInputFocusChange={setChatInputFocused}
                          {...chatReactionProps}
                        />
                      )}
                      {mobileSubTab === 'squads' && (
                        <div className="flex-1 min-h-0 flex flex-col pt-1.5 pb-1">
                          <SquadView
                            boundedHeight
                            teams={teams}
                            myTeamCode={myTeamCode}
                            trades={trades}
                            settings={room.settings}
                            isSpectator={isSpectator}
                            isHost={isEffectiveHost}
                            canReauction={isLiveOrPaused}
                            onReauctionPlayer={(playerId) => handleAction('auction:reauctionPlayer', { playerId })}
                            onClaimTeam={(teamCode) => handleAction('team:select', { teamCode })}
                            onToggleTradeAvailability={(playerId) => handleAction('trade:toggleAvailability', { playerId })}
                          />
                        </div>
                      )}
                      {mobileSubTab === 'trades' && (
                        <div className="flex-1 overflow-y-auto py-2">
                          <TradeBoard
                            teams={teams}
                            trades={trades}
                            roomPlayers={roomPlayers}
                            settings={room.settings}
                            myTeamCode={myTeamCode}
                            isSpectator={isSpectator}
                            onProposeTrade={(payload) => emitAsync('trade:propose', payload)}
                            onRespondTrade={(tradeId, action) => handleAction('trade:respond', { tradeId, action })}
                          />
                        </div>
                      )}
                      {mobileSubTab === 'participants' && (
                        <div className="flex-1 overflow-y-auto py-2">
                          <ParticipantsPanel
                            participants={participants}
                            room={room}
                            mySessionId={sessionId}
                            isEffectiveHost={isEffectiveHost}
                            onAppointCoHost={(targetSessionId) => handleAction('host:cohost', { targetSessionId })}
                            onKick={(targetSessionId) => handleAction('host:kick', { targetSessionId })}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Mobile Flush Bid Dock — sits immediately below Chat/Tabs; hides temporarily while mobile keyboard is open on Chat */}
                  {!hideDockForChatKeyboard && (
                    <div className="lg:hidden shrink-0 -mx-2.5 sm:-mx-5 shadow-[0_-6px_18px_rgba(0,0,0,0.3)]">
                      <BidDock {...dockProps} />
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {activeTab === 'squads' && (
            <SquadView
              teams={teams}
              myTeamCode={myTeamCode}
              trades={trades}
              settings={room.settings}
              isSpectator={isSpectator}
              isHost={isEffectiveHost}
              canReauction={isLiveOrPaused}
              onReauctionPlayer={(playerId) => handleAction('auction:reauctionPlayer', { playerId })}
              onClaimTeam={(teamCode) => handleAction('team:select', { teamCode })}
              onToggleTradeAvailability={(playerId) => handleAction('trade:toggleAvailability', { playerId })}
            />
          )}

          {activeTab === 'trades' && (
            <TradeBoard
              teams={teams}
              trades={trades}
              roomPlayers={roomPlayers}
              settings={room.settings}
              myTeamCode={myTeamCode}
              isSpectator={isSpectator}
              onProposeTrade={(payload) => emitAsync('trade:propose', payload)}
              onRespondTrade={(tradeId, action) => handleAction('trade:respond', { tradeId, action })}
            />
          )}

          {activeTab === 'sets' && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-3">
                Auction Sets ({room.auction_phase.replace(/_/g, ' ')})
              </div>
              <div className="flex flex-wrap gap-2">
                {sets.map((s) => (
                  <span
                    key={s.name}
                    className={`text-xs px-2.5 py-1 rounded-md border ${
                      s.name === room.current_set
                        ? 'border-[var(--accent-tab)] bg-[var(--accent-tab)]/20 text-[var(--accent-tab)] font-semibold'
                        : s.upcoming === 0
                        ? 'border-[var(--border-subtle)] text-[var(--text-muted)] line-through opacity-50'
                        : 'border-[var(--border-subtle)] text-[var(--text-main)]'
                    }`}
                  >
                    {s.name} ({s.upcoming}/{s.total}) {s.isAccelerated ? '· Accel' : ''}
                  </span>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'chat' && (
            <ChatFeed
              messages={chatMessages}
              onSend={(message) => handleAction('chat:send', { message })}
              {...chatReactionProps}
            />
          )}

          {activeTab === 'participants' && (
            <ParticipantsPanel
              participants={participants}
              room={room}
              mySessionId={sessionId}
              isEffectiveHost={isEffectiveHost}
              onAppointCoHost={(targetSessionId) => handleAction('host:cohost', { targetSessionId })}
              onKick={(targetSessionId) => handleAction('host:kick', { targetSessionId })}
            />
          )}
        </div>

        {/* Desktop Sidebar: Room Chat */}
        <div className="hidden lg:block lg:col-span-4 sticky top-16">
          <ChatFeed
            messages={chatMessages}
            onSend={(message) => handleAction('chat:send', { message })}
            {...chatReactionProps}
          />
        </div>
      </div>

      {showSettings && (
        <RoomSettingsModal
          settings={room.settings}
          roomStatus={room.status}
          onSave={(newSettings) => emitAsync('host:settings', { settings: newSettings })}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showPlayersModal && (
        <PlayersModal
          roomPlayers={roomPlayers}
          currentSet={room.current_set}
          currentPlayerId={room.current_player_id}
          isSpectator={isSpectator}
          isHost={isEffectiveHost}
          canReauction={isLiveOrPaused}
          onReauctionPlayer={(playerId) => handleAction('auction:reauctionPlayer', { playerId })}
          watchlistIds={watchlistIds}
          chimeEnabled={chimeEnabled}
          onToggleChime={() => {
            setChimeEnabled((prev) => {
              const next = !prev;
              localStorage.setItem('ipl_watchlist_chime', String(next));
              return next;
            });
          }}
          onToggleWatchlist={async (playerId) => {
            try {
              const res = await emitAsync('watchlist:toggle', { playerId });
              if (Array.isArray(res?.playerIds)) setWatchlistIds(res.playerIds);
            } catch (err) {
              setErrorMsg(err.message);
            }
          }}
          onClose={() => setShowPlayersModal(false)}
        />
      )}

      {showPurseModal && (
        <PurseOverviewModal
          teams={teams}
          settings={room.settings}
          highestBidderTeamCode={room.highest_bidder_team_code}
          onClose={() => setShowPurseModal(false)}
        />
      )}

      {showClaimTeam && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowClaimTeam(false)}
                  className="touch-manipulation p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition"
                  title="Back to Auction"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div>
                  <h3 className="font-display font-bold text-base sm:text-lg text-[var(--text-main)] leading-tight">
                    Claim a Franchise ({occupiedCount}/10)
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Select any available team to inherit its purse & squad and start bidding.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowClaimTeam(false)}
                className="touch-manipulation p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)]"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {teams.map((t) => {
                const isMine = t.team_code === myTeamCode;
                const isOccupied = Boolean(t.owner_session_id);
                return (
                  <button
                    key={t.team_code}
                    type="button"
                    onClick={async () => {
                      if (isOccupied && !isMine) return;
                      try {
                        await emitAsync('team:select', { teamCode: t.team_code });
                        setShowClaimTeam(false);
                        setActiveTab('auction');
                        setMobileSubTab('chat');
                      } catch (err) {
                        setErrorMsg(err.message);
                      }
                    }}
                    disabled={isOccupied && !isMine}
                    className={`touch-manipulation p-3 rounded-xl border text-left transition flex flex-col justify-between min-h-[96px] ${
                      isMine
                        ? 'border-transparent ring-2 ring-[var(--accent-tab)] shadow-sm'
                        : isOccupied
                        ? 'opacity-55 border-[var(--border-subtle)] bg-[var(--bg-surface)] cursor-not-allowed'
                        : 'border-[var(--border-subtle)] hover:border-[var(--accent-tab)] bg-[var(--bg-surface)]'
                    }`}
                    style={isMine ? { backgroundColor: t.color, color: t.textColor } : undefined}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t.color }} />
                      <span className="text-[10px] font-mono opacity-70">{t.team_code}</span>
                    </div>
                    <div className="space-y-0.5">
                      <div className="font-display font-bold text-base leading-tight">{t.city}</div>
                      <div className="text-[11px] truncate opacity-85">
                        {isMine ? 'Your Team' : isOccupied ? t.ownerUsername : 'Available · Tap'}
                      </div>
                      <div className="text-[10px] font-mono text-[var(--accent-price)]">
                        {formatLakhs(t.remaining_purse)} · {t.squadCount}p
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
