import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool, withTransaction } from './pool.js';
import { runMigrations } from './migrate.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_PATH = path.resolve(__dirname, '../../data/players.seed.json');

const COUNTRY_CODE_MAP = {
  india: 'IN',
  australia: 'AU',
  england: 'GB-ENG',
  'south africa': 'ZA',
  'new zealand': 'NZ',
  'west indies': 'WI',
  afghanistan: 'AF',
  'sri lanka': 'LK',
  bangladesh: 'BD',
  zimbabwe: 'ZW',
  ireland: 'IE',
  singapore: 'SG',
  namibia: 'NA',
  nepal: 'NP',
  usa: 'US',
  'united states': 'US',
  scotland: 'GB-SCT',
  netherlands: 'NL'
};

function inferCountryCode(nationality = 'India') {
  const key = nationality.trim().toLowerCase();
  return COUNTRY_CODE_MAP[key] || 'INTL';
}

/**
 * Fetches permitted public/CC-licensed summary & image from Wikipedia REST API
 * when player metadata or photo is not explicitly supplied.
 */
async function enrichFromWikipedia(playerName) {
  try {
    const query = encodeURIComponent(`${playerName.replace(/\s+/g, '_')}`);
    const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${query}`, {
      headers: { 'User-Agent': 'IPLAuctionArena/1.0 (educational-project)' },
      signal: AbortSignal.timeout(4000)
    });
    if (!res.ok) return {};
    const data = await res.json();
    if (!data || data.type === 'disambiguation') return {};
    const desc = (data.description || '').toLowerCase();
    // Only accept if Wikipedia confirms they are a cricketer
    if (!desc.includes('cricket')) return {};

    let nationality;
    if (desc.includes('indian')) nationality = 'India';
    else if (desc.includes('australian')) nationality = 'Australia';
    else if (desc.includes('english')) nationality = 'England';
    else if (desc.includes('south african')) nationality = 'South Africa';
    else if (desc.includes('new zealand')) nationality = 'New Zealand';
    else if (desc.includes('west indian') || desc.includes('barbadian') || desc.includes('jamaican') || desc.includes('trinidadian')) nationality = 'West Indies';
    else if (desc.includes('afghan')) nationality = 'Afghanistan';
    else if (desc.includes('sri lankan')) nationality = 'Sri Lanka';
    else if (desc.includes('bangladeshi')) nationality = 'Bangladesh';
    else if (desc.includes('zimbabwean')) nationality = 'Zimbabwe';
    else if (desc.includes('irish')) nationality = 'Ireland';

    let role;
    if (desc.includes('wicket-keeper') || desc.includes('wicketkeeper')) role = 'Wicket-Keeper';
    else if (desc.includes('all-rounder') || desc.includes('allrounder')) role = 'All-Rounder';
    else if (desc.includes('bowler')) role = 'Bowler';
    else if (desc.includes('batsman') || desc.includes('batter')) role = 'Batter';

    return {
      nationality,
      role,
      imageUrl: data.thumbnail?.source || null
    };
  } catch {
    return {};
  }
}

export async function seedPlayers({ enrich = false } = {}) {
  const raw = await fs.readFile(SEED_PATH, 'utf-8');
  const seedData = JSON.parse(raw);

  if (!seedData || !Array.isArray(seedData.sets) || seedData.sets.length === 0) {
    console.log('players.seed.json has no sets yet. Skipping player seed.');
    return { inserted: 0 };
  }

  let total = 0;

  await withTransaction(async (client) => {
    for (let sIdx = 0; sIdx < seedData.sets.length; sIdx++) {
      const setObj = seedData.sets[sIdx];
      const setName = setObj.name;
      const setOrder = setObj.order ?? sIdx + 1;
      const isAccelerated = Boolean(setObj.isAccelerated);

      for (let pIdx = 0; pIdx < (setObj.players || []).length; pIdx++) {
        const p = setObj.players[pIdx];
        const playerOrder = p.order ?? pIdx + 1;
        const basePrice = Math.max(30, Number(p.basePrice));

        let enriched = {};
        if (enrich && (!p.imageUrl || !p.nationality || !p.role)) {
          enriched = await enrichFromWikipedia(p.name);
        }

        // Supplied data ALWAYS takes priority over auto-retrieved info
        const nationality = p.nationality || enriched.nationality || 'India';
        const countryCode = p.countryCode || inferCountryCode(nationality);
        const isOverseas = typeof p.isOverseas === 'boolean'
          ? p.isOverseas
          : nationality.trim().toLowerCase() !== 'india';
        const role = p.role || enriched.role || 'All-Rounder';
        const battingHand = p.battingHand || 'Right-Handed';
        const bowlingStyle = p.bowlingStyle || 'N/A';
        const imageUrl = p.imageUrl ?? enriched.imageUrl ?? null;
        const statsId = p.statsId || null;

        const existingRes = await client.query(
          `SELECT id FROM players
           WHERE LOWER(REGEXP_REPLACE(TRIM(name), '\\s+', ' ', 'g')) = LOWER(REGEXP_REPLACE(TRIM($1), '\\s+', ' ', 'g'))
           LIMIT 1`,
          [p.name]
        );

        if (existingRes.rows.length > 0) {
          await client.query(
            `UPDATE players SET
              set_name = $2,
              set_order = $3,
              player_order = $4,
              is_accelerated = $5,
              base_price = $6,
              nationality = $7,
              country_code = $8,
              is_overseas = $9,
              role = $10,
              batting_hand = $11,
              bowling_style = $12,
              image_url = COALESCE($13, image_url),
              stats_id = $14
             WHERE id = $1`,
            [
              existingRes.rows[0].id,
              setName, setOrder, playerOrder, isAccelerated,
              basePrice, nationality, countryCode, isOverseas,
              role, battingHand, bowlingStyle, imageUrl, statsId
            ]
          );
        } else {
          await client.query(
            `INSERT INTO players (
              name, set_name, set_order, player_order, is_accelerated,
              base_price, nationality, country_code, is_overseas,
              role, batting_hand, bowling_style, image_url, stats_id
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
            ON CONFLICT (name, set_name) DO UPDATE SET
              set_order = EXCLUDED.set_order,
              player_order = EXCLUDED.player_order,
              is_accelerated = EXCLUDED.is_accelerated,
              base_price = EXCLUDED.base_price,
              nationality = EXCLUDED.nationality,
              country_code = EXCLUDED.country_code,
              is_overseas = EXCLUDED.is_overseas,
              role = EXCLUDED.role,
              batting_hand = EXCLUDED.batting_hand,
              bowling_style = EXCLUDED.bowling_style,
              image_url = COALESCE(EXCLUDED.image_url, players.image_url),
              stats_id = EXCLUDED.stats_id`,
            [
              p.name, setName, setOrder, playerOrder, isAccelerated,
              basePrice, nationality, countryCode, isOverseas,
              role, battingHand, bowlingStyle, imageUrl, statsId
            ]
          );
        }
        total++;
      }
    }
  });

  console.log(`Seeded ${total} players across ${seedData.sets.length} sets.`);
  return { inserted: total };
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  const enrich = process.argv.includes('--enrich');
  runMigrations()
    .then(() => seedPlayers({ enrich }))
    .then(() => pool.end())
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
