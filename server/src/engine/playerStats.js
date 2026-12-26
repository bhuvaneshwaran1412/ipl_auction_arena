import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STATS_PATH = path.resolve(__dirname, '../../data/player-stats.json');

let statsMap = null;

function loadStatsMap() {
  if (statsMap) return statsMap;
  statsMap = new Map();
  try {
    const raw = fs.readFileSync(STATS_PATH, 'utf-8');
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      for (const entry of arr) {
        if (entry?.id) {
          statsMap.set(entry.id, {
            id: entry.id,
            m: Number(entry.m ?? 0),
            r: Number(entry.r ?? 0),
            sr: entry.sr !== null && entry.sr !== undefined ? Number(entry.sr) : null,
            w: Number(entry.w ?? 0),
            econ: entry.econ !== null && entry.econ !== undefined ? Number(entry.econ) : null
          });
        }
      }
    }
  } catch (err) {
    console.warn('Could not load player-stats.json:', err.message);
  }
  return statsMap;
}

export function getPlayerStatsById(statsId) {
  if (!statsId) return null;
  const map = loadStatsMap();
  return map.get(statsId) || null;
}
