import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Send, Smile, Eye, EyeOff } from 'lucide-react';
import { TEAM_MAP } from '../constants/teams.js';

const REACTION_EMOJIS = ['🔥', '👏', '😂', '😱', '💸', '❤️'];

function renderChatRow(m) {
  if (m.is_system) {
    const lower = m.message.toLowerCase();
    const isSold = lower.includes('bought');
    const isUnsold = lower.includes('unsold');
    const isStart = lower.includes('started');
    return (
      <div
        key={m.id}
        className={`flex items-start gap-1.5 text-xs leading-snug py-0.5 ${
          isSold
            ? 'text-[var(--accent-price)] font-medium'
            : isUnsold
            ? 'text-[var(--text-muted)] opacity-75'
            : isStart
            ? 'text-[var(--accent-tab)] font-semibold'
            : 'text-[var(--text-muted)]'
        }`}
      >
        <span className="shrink-0 mt-0.5">
          {isSold ? '✓' : isUnsold ? '✕' : isStart ? '▸' : '•'}
        </span>
        <span className="min-w-0 break-words">{m.message}</span>
      </div>
    );
  }
  const team = m.team_code ? TEAM_MAP[m.team_code] : null;
  return (
    <div key={m.id} className="flex items-start gap-1.5 text-xs leading-snug py-0.5">
      {team && (
        <span
          className="text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 mt-0.5 leading-none"
          style={{ backgroundColor: team.color, color: team.textColor }}
        >
          {team.city}
        </span>
      )}
      <div className="min-w-0">
        <span className="font-semibold text-[var(--text-main)] mr-1.5">{m.sender_name}:</span>
        <span className="text-[var(--text-muted)] break-words">{m.message}</span>
      </div>
    </div>
  );
}

export default function ChatFeed({
  messages = [],
  onSend,
  compact = false,
  reactions = [],
  reactionsMuted = false,
  onToggleReactionsMute,
  onSendReaction
}) {
  const [text, setText] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const listRef = useRef(null);

  // In compact mobile mode, show only the latest N messages that fit with zero scrolling or clipping
  const candidateMessages = messages.slice(-30);
  const [fitCount, setFitCount] = useState(candidateMessages.length);
  const [containerHeight, setContainerHeight] = useState(0);

  useEffect(() => {
    if (!compact) return;
    setFitCount(candidateMessages.length);
  }, [compact, candidateMessages.length, containerHeight]);

  useEffect(() => {
    if (!compact || !listRef.current) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerHeight(Math.round(entry.contentRect.height));
      }
    });
    ro.observe(listRef.current);
    return () => ro.disconnect();
  }, [compact]);

  useLayoutEffect(() => {
    if (!compact || !listRef.current) return;
    const el = listRef.current;
    if (el.scrollHeight > el.clientHeight + 1 && fitCount > 1) {
      setFitCount((c) => Math.max(1, c - 1));
    }
  }, [compact, fitCount, candidateMessages]);

  const displayedMessages = compact
    ? candidateMessages.slice(-fitCount)
    : messages.slice(-50);

  useEffect(() => {
    if (!compact && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [compact, displayedMessages.length]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(text.trim());
    setText('');
  };

  return (
    <div
      className={`relative flex flex-col ${
        compact
          ? 'flex-1 h-full min-h-0 overflow-hidden bg-[var(--bg-app)]'
          : 'h-full min-h-[300px] max-h-[500px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]'
      }`}
    >
      {/* Floating live emojis rising smoothly without blocking input */}
      {!reactionsMuted && reactions.length > 0 && (
        <div
          className="pointer-events-none absolute right-3 bottom-12 w-20 h-44 overflow-hidden z-20"
          aria-hidden="true"
        >
          {reactions.map((r) => (
            <span
              key={r.id}
              style={{ '--drift': `${r.drift || 0}px` }}
              className="pointer-events-none absolute bottom-0 right-1 text-2xl select-none animate-emoji-float"
            >
              {r.emoji}
            </span>
          ))}
        </div>
      )}

      <div
        ref={listRef}
        className={`flex-1 min-h-0 px-3 py-1.5 flex flex-col ${
          compact ? 'justify-end overflow-hidden' : 'overflow-y-auto'
        } space-y-1`}
      >
        {displayedMessages.length === 0 ? (
          <div className="py-4 text-center text-xs text-[var(--text-muted)]">No messages yet.</div>
        ) : (
          displayedMessages.map(renderChatRow)
        )}
      </div>

      {/* Bottom Input Bar — eye & emoji buttons sit neatly inline so they never cover messages */}
      <form
        onSubmit={handleSubmit}
        className="relative px-2 py-1.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center gap-1.5 shrink-0"
      >
        {onSendReaction && pickerOpen && (
          <div className="absolute right-2 bottom-full mb-1.5 z-30 flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1 shadow-xl">
            {REACTION_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  onSendReaction(emoji);
                  setPickerOpen(false);
                }}
                className="touch-manipulation w-7 h-7 rounded-full hover:bg-[var(--bg-surface)] active:scale-90 flex items-center justify-center text-base transition-transform"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Message room..."
          maxLength={400}
          className="flex-1 min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs sm:text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)]/70 focus:outline-none focus:border-[var(--accent-tab)]"
        />

        {onToggleReactionsMute && (
          <button
            type="button"
            onClick={onToggleReactionsMute}
            className="touch-manipulation p-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-main)] flex items-center justify-center shrink-0"
            title={reactionsMuted ? 'Show live reactions' : 'Mute live reactions'}
            aria-label={reactionsMuted ? 'Show live reactions' : 'Mute live reactions'}
          >
            {reactionsMuted ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
        )}

        {onSendReaction && (
          <button
            type="button"
            onClick={() => setPickerOpen((v) => !v)}
            className={`touch-manipulation p-1.5 rounded-lg border flex items-center justify-center shrink-0 transition ${
              pickerOpen
                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-black'
                : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--accent-price)] hover:border-[var(--accent-tab)]'
            }`}
            title="Emoji reactions"
            aria-label="Emoji reactions"
          >
            <Smile className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="submit"
          className="touch-manipulation px-2.5 py-1.5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-black font-semibold transition flex items-center justify-center shrink-0"
          title="Send"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
