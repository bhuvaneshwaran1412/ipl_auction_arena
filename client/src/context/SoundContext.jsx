import { createContext, useContext, useState } from 'react';
import { soundFX } from '../utils/sound.js';

const SoundContext = createContext();

export function SoundProvider({ children }) {
  // Sounds OFF by default as required
  const [soundEnabled, setSoundEnabled] = useState(() => {
    return localStorage.getItem('ipl_sound') === 'true';
  });

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      localStorage.setItem('ipl_sound', String(next));
      return next;
    });
  };

  const play = (name) => {
    if (soundEnabled && soundFX[name]) {
      soundFX[name]();
    }
  };

  return (
    <SoundContext.Provider value={{ soundEnabled, toggleSound, play }}>
      {children}
    </SoundContext.Provider>
  );
}

export function useSound() {
  return useContext(SoundContext);
}
