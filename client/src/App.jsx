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

  const enterRoom = (code) => {
    const clean = code.toUpperCase();
    window.history.pushState({}, '', `/?room=${clean}`);
    setCurrentRoom(clean);
  };

  const leaveToHome = () => {
    window.history.pushState({}, '', '/');
    setCurrentRoom(null);
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-[#060B16] text-slate-900 dark:text-slate-100 arena-backdrop transition-colors">
      <Navbar onHome={currentRoom ? leaveToHome : null} roomCode={currentRoom} />
      <main>
        {currentRoom ? (
          <RoomPage roomCode={currentRoom} onLeaveRoom={leaveToHome} />
        ) : (
          <HomePage onEnterRoom={enterRoom} />
        )}
      </main>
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
