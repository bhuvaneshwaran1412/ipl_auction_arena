import { useEffect, useState } from 'react';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { SoundProvider } from './context/SoundContext.jsx';
import { SocketProvider } from './context/SocketContext.jsx';
import Navbar from './components/Navbar.jsx';
import HomePage from './pages/HomePage.jsx';
import RoomPage from './pages/RoomPage.jsx';

function AppShell() {
  const [currentRoom, setCurrentRoom] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('room')?.toUpperCase() || null;
  });

  useEffect(() => {
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      setCurrentRoom(params.get('room')?.toUpperCase() || null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const [roomBack, setRoomBack] = useState(null);

  const enterRoom = (code) => {
    const clean = code.toUpperCase();
    window.history.pushState({}, '', `/?room=${clean}`);
    setCurrentRoom(clean);
  };

  const leaveToHome = () => {
    window.history.pushState({}, '', '/');
    setRoomBack(null);
    setCurrentRoom(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 dark:bg-[#060B16] text-slate-900 dark:text-slate-100 arena-backdrop transition-colors">
      <Navbar
        onHome={currentRoom ? (roomBack?.fn || leaveToHome) : null}
        backTitle={roomBack?.label || 'Back to Home'}
        roomCode={currentRoom}
      />
      <main className="flex-1">
        {currentRoom ? (
          <RoomPage roomCode={currentRoom} onLeaveRoom={leaveToHome} onRegisterBack={setRoomBack} />
        ) : (
          <HomePage onEnterRoom={enterRoom} />
        )}
      </main>
      <footer className="border-t border-slate-200 dark:border-slate-800/70 bg-white/70 dark:bg-[#060B16] py-3 px-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Made by <strong className="text-slate-800 dark:text-slate-200 font-semibold">Bhuvaneshwaran</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>Contact</span>
          <a
            href="mailto:bhuvaneshwaran141206@gmail.com"
            title="Email bhuvaneshwaran141206@gmail.com"
            aria-label="Email Bhuvaneshwaran via Gmail"
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] hover:border-cyan-400/60 text-slate-700 dark:text-slate-200 transition"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
              <path fill="#4285F4" d="M3 6.75V18a1.5 1.5 0 0 0 1.5 1.5H6v-8.25L3 9z" />
              <path fill="#34A853" d="M18 19.5h1.5A1.5 1.5 0 0 0 21 18V9l-3 2.25z" />
              <path fill="#FBBC05" d="M18 11.25V4.5l-6 4.5 6 2.25z" />
              <path fill="#EA4335" d="M6 11.25 12 15.75l6-4.5V4.5L12 9 6 4.5z" />
              <path fill="#C5221F" d="M3 6.75V9l3 2.25V4.5A1.5 1.5 0 0 0 3 6.75z" />
            </svg>
            <span className="font-mono text-[11px]">bhuvaneshwaran141206@gmail.com</span>
          </a>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <SoundProvider>
        <SocketProvider>
          <AppShell />
        </SocketProvider>
      </SoundProvider>
    </ThemeProvider>
  );
}
