import { Moon, Sun, Volume2, VolumeX, ArrowLeft } from 'lucide-react';
import { useTheme } from '../context/ThemeContext.jsx';
import { useSound } from '../context/SoundContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import BrandMark from './BrandMark.jsx';

export default function Navbar({ onHome, backTitle = 'Back to Home', roomCode }) {
  const { theme, toggleTheme } = useTheme();
  const { soundEnabled, toggleSound } = useSound();
  const { connected, username } = useSocket();

  return (
    <header className="sticky top-0 z-40 h-11 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-sm">
      <div className="max-w-6xl mx-auto px-3 sm:px-5 h-full flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {onHome && (
            <button
              onClick={onHome}
              className="touch-manipulation inline-flex items-center gap-1 p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card)] transition"
              title={backTitle}
            >
              <ArrowLeft className="w-4 h-4" />
              {backTitle === 'Back to Auction' && (
                <span className="text-[11px] font-semibold text-[var(--accent-tab)]">Auction</span>
              )}
            </button>
          )}
          <div className="flex items-center gap-1.5 min-w-0">
            <BrandMark className="w-5 h-5 shrink-0" />
            <span className="font-display font-bold text-base tracking-tight text-[var(--text-main)] truncate">
              IPL <span className="text-[var(--accent-primary)]">Arena</span>
            </span>
            {roomCode && (
              <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[var(--accent-tab)]/15 border border-[var(--accent-tab)]/35 text-[var(--accent-tab)] shrink-0">
                {roomCode}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {username && (
            <span className="hidden sm:inline-flex items-center text-xs font-medium text-[var(--text-muted)] px-2">
              {username}
            </span>
          )}

          <div
            className="inline-flex items-center gap-1.5 text-[11px] font-medium px-1.5 py-1 text-[var(--text-muted)]"
            title={connected ? 'Server connected' : 'Reconnecting...'}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                connected ? 'bg-[var(--accent-tab)]' : 'bg-[var(--accent-primary)] animate-pulse'
              }`}
            />
            <span className="hidden md:inline">{connected ? 'Online' : 'Offline'}</span>
          </div>

          <button
            onClick={toggleSound}
            className="touch-manipulation p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card)] transition"
            title={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-[var(--accent-tab)]" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            onClick={toggleTheme}
            className="touch-manipulation p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card)] transition"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-[var(--accent-price)]" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
