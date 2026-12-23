export const TEAMS = [
  { code: 'CSK', city: 'Chennai', color: '#FACC15', textColor: '#111827', ring: 'ring-yellow-400' },
  { code: 'MI', city: 'Mumbai', color: '#2563EB', textColor: '#FFFFFF', ring: 'ring-blue-500' },
  { code: 'RCB', city: 'Bengaluru', color: '#DC2626', textColor: '#FFFFFF', ring: 'ring-red-500' },
  { code: 'KKR', city: 'Kolkata', color: '#7C3AED', textColor: '#FFFFFF', ring: 'ring-violet-500' },
  { code: 'SRH', city: 'Hyderabad', color: '#F97316', textColor: '#FFFFFF', ring: 'ring-orange-500' },
  { code: 'RR', city: 'Rajasthan', color: '#EC4899', textColor: '#FFFFFF', ring: 'ring-pink-500' },
  { code: 'DC', city: 'Delhi', color: '#0284C7', textColor: '#FFFFFF', ring: 'ring-sky-500' },
  { code: 'PBKS', city: 'Punjab', color: '#E11D48', textColor: '#FFFFFF', ring: 'ring-rose-500' },
  { code: 'GT', city: 'Gujarat', color: '#1E3A8A', textColor: '#FFFFFF', ring: 'ring-blue-800' },
  { code: 'LSG', city: 'Lucknow', color: '#0D9488', textColor: '#FFFFFF', ring: 'ring-teal-500' }
];

export const TEAM_MAP = Object.fromEntries(TEAMS.map((t) => [t.code, t]));
