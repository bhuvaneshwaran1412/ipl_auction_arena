import { useEffect, useRef, useState } from 'react';
import { Send, Smile, Eye, EyeOff } from 'lucide-react';
import { TEAM_MAP } from '../constants/teams.js';

const REACTION_EMOJIS = ['🔥', '👏', '😂', '😱', '💸', '❤️'];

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

  // Keep only the latest 50 messages so mobile feed never bloats or lags
  const visibleMessages = messages.slice(-50);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [visibleMessages.length]);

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
          ? 'h-full min-h-0 max-h-[38dvh]'
          : 'h-full min-h-[300px] max-h-[500px] rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1526]'
      }`}
    >
      {/* Floating live emojis rising from the bottom-right circle */}
      {!reactionsMuted && reactions.length > 0 && (
        <div
          className="pointer-events-none absolute right-5 bottom-14 w-24 h-52 overflow-visible z-20"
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
        className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-1.5 text-xs sm:text-sm"
      >
        {visibleMessages.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500">No messages yet.</div>
        ) : (
          visibleMessages.map((m) => {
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
                      ? 'text-emerald-400 font-medium'
                      : isUnsold
                      ? 'text-slate-500'
                      : isStart
                      ? 'text-cyan-400 font-medium'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <span className="shrink-0 mt-0.5">
                    {isSold ? '✓' : isUnsold ? '✕' : isStart ? '▸' : '•'}
                  </span>
                  <span>{m.message}</span>
                </div>
              );
            }
            const team = m.team_code ? TEAM_MAP[m.team_code] : null;
            return (
              <div key={m.id} className="flex items-start gap-2 leading-snug py-0.5">
                {team && (
                  <span
                    className="text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 mt-0.5"
                    style={{ backgroundColor: team.color, color: team.textColor }}
                  >
                    {team.city}
                  </span>
                )}
                <div className="min-w-0">
                  <span className="font-semibold text-slate-900 dark:text-slate-100 mr-1.5">{m.sender_name}:</span>
                  <span className="text-slate-600 dark:text-slate-300 break-words">{m.message}</span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Round Reaction Trigger & Mute Toggle above chat input (never overlaps BidDock) */}
      {onSendReaction && (
        <div className="absolute right-2.5 bottom-12 z-20 flex flex-col items-end gap-1.5">
          {pickerOpen && (
            <div className="flex items-center gap-1 rounded-full border border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-[#0D1526]/95 px-2 py-1 shadow-lg backdrop-blur-sm">
              {REACTION_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onSendReaction(emoji)}
                  className="touch-manipulation w-7 h-7 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-90 flex items-center justify-center text-base transition-transform"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center gap-1">
            {onToggleReactionsMute && (
              <button
                type="button"
                onClick={onToggleReactionsMute}
                className="touch-manipulation w-7 h-7 rounded-full border border-slate-300 dark:border-slate-700 bg-white/90 dark:bg-[#080F1D]/90 text-slate-400 hover:text-white flex items-center justify-center shadow-sm"
                title={reactionsMuted ? 'Show live reactions' : 'Mute live reactions'}
              >
                {reactionsMuted ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => setPickerOpen((v) => !v)}
              className={`touch-manipulation w-9 h-9 rounded-full border shadow-md flex items-center justify-center transition ${
                pickerOpen
                  ? 'border-cyan-400 bg-cyan-400 text-slate-950'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131E36] text-amber-400 hover:border-cyan-400'
              }`}
              title="Emoji reactions"
              aria-label="Emoji reactions"
            >
              <Smile className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="px-2.5 py-2 border-t border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#080F1D] flex gap-2 shrink-0 rounded-b-xl"
      >
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Message room..."
          maxLength={400}
          className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700/80 bg-white dark:bg-[#0D1526] px-3 py-1.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
        />
        <button
          type="submit"
          className="touch-manipulation px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold transition flex items-center justify-center"
          title="Send"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
