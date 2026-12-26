export const TEAMS = [
  { code: 'CSK', city: 'Chennai', color: '#FACC15', textColor: '#111827', bgLight: '#FEF9C3', accent: '#EAB308' },
  { code: 'MI', city: 'Mumbai', color: '#2563EB', textColor: '#FFFFFF', bgLight: '#DBEAFE', accent: '#1D4ED8' },
  { code: 'RCB', city: 'Bengaluru', color: '#DC2626', textColor: '#FFFFFF', bgLight: '#FEE2E2', accent: '#B91C1C' },
  { code: 'KKR', city: 'Kolkata', color: '#7C3AED', textColor: '#FFFFFF', bgLight: '#EDE9FE', accent: '#6D28D9' },
  { code: 'SRH', city: 'Hyderabad', color: '#F97316', textColor: '#FFFFFF', bgLight: '#FFEDD5', accent: '#EA580C' },
  { code: 'RR', city: 'Rajasthan', color: '#EC4899', textColor: '#FFFFFF', bgLight: '#FCE7F3', accent: '#DB2777' },
  { code: 'DC', city: 'Delhi', color: '#0284C7', textColor: '#FFFFFF', bgLight: '#E0F2FE', accent: '#0369A1' },
  { code: 'PBKS', city: 'Punjab', color: '#E11D48', textColor: '#FFFFFF', bgLight: '#FFE4E6', accent: '#BE123C' },
  { code: 'GT', city: 'Gujarat', color: '#1E3A8A', textColor: '#FFFFFF', bgLight: '#DBEAFE', accent: '#172554' },
  { code: 'LSG', city: 'Lucknow', color: '#0D9488', textColor: '#FFFFFF', bgLight: '#CCFBF1', accent: '#0F766E' }
];

export const TEAM_MAP = Object.fromEntries(TEAMS.map((t) => [t.code, t]));

export const AUCTION_CONSTANTS = {
  STARTING_PURSE_LAKHS: 12000, // ₹120 Crore
  MAX_OVERSEAS: 8,
  MIN_BASE_PRICE_LAKHS: 30,    // ₹30 Lakh
  DEFAULT_MIN_SQUAD: 18,
  DEFAULT_MAX_SQUAD: 25,
  DEFAULT_BID_TIMER_SEC: 10,
  ACCELERATED_BID_TIMER_SEC: 3,
  HIKE_COOLDOWN_MS: 3000,
  AUTO_START_COUNTDOWN_SEC: 10,
  HOST_TRANSFER_GRACE_MS: 60 * 1000,
  IDLE_WAITING_ROOM_MS: 20 * 60 * 1000, // Delete public/private rooms idle without starting for 20 min
  EMPTY_ROOM_CLEANUP_MS: 10 * 60 * 1000, // 10 min grace so phone calls / tab switches never kill rooms
  RESULTS_RETENTION_MS: 10 * 60 * 1000,
  MIN_TEAMS_TO_START: 1,
  MAX_TEAMS: 10
};
