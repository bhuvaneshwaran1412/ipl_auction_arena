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
    <header className="sticky top-0 z-40 h-12 border-b border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#060B16]/95 backdrop-blur-sm">
      <div className="max-w-6xl mx-auto px-3 sm:px-5 h-full flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {onHome && (
            <button
              onClick={onHome}
              className="touch-manipulation inline-flex items-center gap-1 p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 transition"
              title={backTitle}
            >
              <ArrowLeft className="w-4 h-4" />
              {backTitle === 'Back to Auction' && (
                <span className="text-[11px] font-semibold text-cyan-400">Auction</span>
              )}
            </button>
          )}
          <div className="flex items-center gap-2 min-w-0">
            <BrandMark className="w-6 h-6 shrink-0" />
            <span className="font-display font-bold text-sm sm:text-base tracking-tight text-slate-900 dark:text-white truncate">
              IPL Auction <span className="text-cyan-400">Arena</span>
            </span>
            {roomCode && (
              <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 shrink-0">
                {roomCode}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {username && (
            <span className="hidden sm:inline-flex items-center text-xs font-medium text-slate-600 dark:text-slate-300 px-2">
              {username}
            </span>
          )}

          <div
            className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-1 text-slate-500 dark:text-slate-400"
            title={connected ? 'Server connected' : 'Reconnecting...'}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                connected ? 'bg-emerald-400' : 'bg-rose-500 animate-pulse'
              }`}
            />
            <span className="hidden md:inline">{connected ? 'Online' : 'Offline'}</span>
          </div>

          <button
            onClick={toggleSound}
            className="touch-manipulation p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 transition"
            title={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-cyan-400" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            onClick={toggleTheme}
            className="touch-manipulation p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 transition"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-cyan-300" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
