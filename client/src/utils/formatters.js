export function formatLakhs(lakhs) {
  if (lakhs === null || lakhs === undefined) return '₹0';
  const num = Number(lakhs);
  if (num >= 100) {
    const cr = num / 100;
    return `₹${Number.isInteger(cr) ? cr : cr.toFixed(2).replace(/\.?0+$/, '')} Cr`;
  }
  return `₹${num} L`;
}

export function getBidIncrement(basePriceLakhs) {
  if (basePriceLakhs >= 200) return 25;
  if (basePriceLakhs >= 100) return 15;
  return 10;
}

const FLAG_MAP = {
  IN: '🇮🇳',
  AU: '🇦🇺',
  'GB-ENG': '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  ZA: '🇿🇦',
  NZ: '🇳🇿',
  WI: '🏝️',
  AF: '🇦🇫',
  LK: '🇱🇰',
  BD: '🇧🇩',
  ZW: '🇿🇼',
  IE: '🇮🇪',
  SG: '🇸🇬',
  NA: '🇳🇦',
  NP: '🇳🇵',
  US: '🇺🇸',
  'GB-SCT': '🏴󠁧󠁢󠁳󠁣󠁴󠁿',
  NL: '🇳🇱'
};

export function getCountryFlag(countryCode, nationality) {
  if (countryCode && FLAG_MAP[countryCode]) return FLAG_MAP[countryCode];
  if (nationality?.toLowerCase() === 'india') return '🇮🇳';
  return '🏏';
}
