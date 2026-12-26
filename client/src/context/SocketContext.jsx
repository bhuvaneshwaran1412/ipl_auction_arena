import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';

const SocketContext = createContext();

function getOrCreateSessionId() {
  let id = localStorage.getItem('ipl_session_id');
  if (!id) {
    id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem('ipl_session_id', id);
  }
  return id;
}

function readCookie(name) {
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : '';
}

function writeCookie(name, value, maxAgeSec = 31536000) {
  try {
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeSec}; SameSite=Lax`;
  } catch {
    // ignore cookie errors in restricted contexts
  }
}

function getOrCreateDeviceId() {
  let id = localStorage.getItem('ipl_device_id') || readCookie('ipl_device_id');
  if (!id) {
    id = crypto.randomUUID ? crypto.randomUUID() : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
  localStorage.setItem('ipl_device_id', id);
  writeCookie('ipl_device_id', id, 31536000);
  return id;
}

function getKickedRoomsSet() {
  const list = [];
  try {
    const ls = JSON.parse(localStorage.getItem('ipl_kicked_rooms') || '[]');
    if (Array.isArray(ls)) list.push(...ls);
  } catch {}
  try {
    const ck = JSON.parse(readCookie('ipl_kicked_rooms') || '[]');
    if (Array.isArray(ck)) list.push(...ck);
  } catch {}
  return new Set(list.map((c) => String(c).toUpperCase()));
}

export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const SOCKET_URL = (import.meta.env.VITE_SOCKET_URL || '/').replace(/\/+$/, '') || '/';

export function SocketProvider({ children }) {
  const sessionId = useMemo(() => getOrCreateSessionId(), []);
  const deviceId = useMemo(() => getOrCreateDeviceId(), []);
  const [username, setUsernameState] = useState(() => localStorage.getItem('ipl_username') || '');
  const [activeRoomCode, setActiveRoomCodeState] = useState(() => localStorage.getItem('ipl_active_room') || '');
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [serverWaking, setServerWaking] = useState(false);

  useEffect(() => {
    let active = true;
    const slowTimer = setTimeout(() => {
      if (active) setServerWaking(true);
    }, 1500);

    fetch(`${API_URL}/api/health`)
      .then((r) => {
        if (active && r.ok) {
          clearTimeout(slowTimer);
          setServerWaking(false);
        }
      })
      .catch(() => {
        // Keep waking indicator until socket connects
      });

    return () => {
      active = false;
      clearTimeout(slowTimer);
    };
  }, []);

  const setUsername = (name) => {
    setUsernameState(name);
    localStorage.setItem('ipl_username', name);
  };

  const setActiveRoomCode = (code) => {
    const clean = (code || '').toUpperCase();
    setActiveRoomCodeState(clean);
    if (clean) localStorage.setItem('ipl_active_room', clean);
    else localStorage.removeItem('ipl_active_room');
  };

  const isKickedFromRoom = (code) => {
    if (!code) return false;
    return getKickedRoomsSet().has(code.toUpperCase());
  };

  const markKickedFromRoom = (code) => {
    if (!code) return;
    const set = getKickedRoomsSet();
    set.add(code.toUpperCase());
    const serialized = JSON.stringify([...set].slice(-50));
    try {
      localStorage.setItem('ipl_kicked_rooms', serialized);
    } catch {}
    writeCookie('ipl_kicked_rooms', serialized, 86400 * 7);
  };

  useEffect(() => {
    const s = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000
    });

    s.on('connect', () => {
      setConnected(true);
      setServerWaking(false);
    });
    s.on('disconnect', () => setConnected(false));

    setSocket(s);
    return () => s.disconnect();
  }, []);

  const emitAsync = (event, payload = {}) => {
    return new Promise((resolve, reject) => {
      if (!socket) return reject(new Error('Not connected to server.'));
      socket.emit(event, payload, (res) => {
        if (res?.ok) resolve(res.data);
        else reject(new Error(res?.error || 'Request failed.'));
      });
    });
  };

  return (
    <SocketContext.Provider
      value={{
        socket,
        connected,
        serverWaking,
        sessionId,
        deviceId,
        username,
        setUsername,
        activeRoomCode,
        setActiveRoomCode,
        isKickedFromRoom,
        markKickedFromRoom,
        emitAsync
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
