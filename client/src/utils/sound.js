let audioCtx = null;

function getCtx() {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function unlockAudio() {
  getCtx();
}

function playTone(freq, duration, type = 'sine', gainVal = 0.12, delay = 0) {
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
  gain.gain.setValueAtTime(gainVal, ctx.currentTime + delay);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + delay);
  osc.stop(ctx.currentTime + delay + duration);
}

export const soundFX = {
  tick() {
    playTone(880, 0.06, 'sine', 0.06);
  },
  bid() {
    playTone(587.33, 0.09, 'triangle', 0.12);
    playTone(880, 0.12, 'triangle', 0.12, 0.06);
  },
  sold() {
    playTone(523.25, 0.12, 'triangle', 0.14, 0);
    playTone(659.25, 0.12, 'triangle', 0.14, 0.1);
    playTone(783.99, 0.25, 'triangle', 0.16, 0.2);
  },
  unsold() {
    playTone(300, 0.15, 'sawtooth', 0.08, 0);
    playTone(220, 0.25, 'sawtooth', 0.08, 0.12);
  },
  start() {
    playTone(440, 0.1, 'sine', 0.12, 0);
    playTone(554.37, 0.1, 'sine', 0.12, 0.1);
    playTone(659.25, 0.2, 'sine', 0.14, 0.2);
  },
  end() {
    playTone(659.25, 0.14, 'sine', 0.12, 0);
    playTone(523.25, 0.25, 'sine', 0.12, 0.14);
  },
  watchlistChime() {
    // Soft <1s three-note chime for shortlisted player alerts
    playTone(659.25, 0.16, 'sine', 0.1, 0);
    playTone(830.61, 0.16, 'sine', 0.1, 0.12);
    playTone(987.77, 0.3, 'sine', 0.11, 0.24);
  }
};
