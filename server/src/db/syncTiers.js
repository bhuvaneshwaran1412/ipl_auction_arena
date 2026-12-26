import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { withTransaction } from './pool.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CSV_PATH = path.resolve(__dirname, '../../data/ipl_tiers.csv');
const SEED_PATH = path.resolve(__dirname, '../../data/players.seed.json');

function normalizeName(name = '') {
  return String(name).toLowerCase().trim().replace(/\s+/g, ' ');
}

export async function analyzeTierCsvMatch(client) {
  const raw = await fs.readFile(CSV_PATH, 'utf-8');
  const lines = raw.trim().split(/\r?\n/).slice(1).filter(Boolean);

  const csvMap = new Map();
  const csvDuplicates = [];
  for (const line of lines) {
    const parts = line.split(',');
    const rawName = parts[0] || '';
    const tier = (parts[1] || '').trim();
    const score = Number((parts[2] || '').trim());
    const key = normalizeName(rawName);
    if (!key) continue;
    if (csvMap.has(key)) csvDuplicates.push(rawName.trim());
    csvMap.set(key, { rawName: rawName.trim(), tier, score });
  }

  const dbRes = await client.query('SELECT id, name, tier, score, is_overseas, nationality, country_code FROM players');
  const dbDuplicates = [];
  const dbSeen = new Set();
  const unmatchedCsvKeys = new Set(csvMap.keys());
  const unmatchedDb = [];
  const updates = [];

  for (const row of dbRes.rows) {
    const key = normalizeName(row.name);
    if (dbSeen.has(key)) dbDuplicates.push(row.name);
    dbSeen.add(key);

    const match = csvMap.get(key);
    if (!match) {
      unmatchedDb.push(row.name);
    } else {
      unmatchedCsvKeys.delete(key);
      if (row.tier !== match.tier || Number(row.score) !== match.score) {
        updates.push({ id: row.id, name: row.name, tier: match.tier, score: match.score });
      }
    }
  }

  const unmatchedCsv = [...unmatchedCsvKeys].map((k) => csvMap.get(k).rawName);
  return {
    totalDbPlayers: dbRes.rows.length,
    totalCsvRows: lines.length,
    matchedCount: dbRes.rows.length - unmatchedDb.length,
    csvDuplicates,
    dbDuplicates,
    unmatchedCsv,
    unmatchedDb,
    updates
  };
}

/**
 * Updates tier/score from ipl_tiers.csv onto existing players rows ONLY
 * (never inserts/deletes players) and ensures Rashid Khan is marked Overseas (Afghanistan).
 */
export async function syncPlayerTiersAndRashid() {
  return withTransaction(async (client) => {
    const report = await analyzeTierCsvMatch(client);

    if (report.updates.length > 0) {
      const ids = report.updates.map((u) => u.id);
      const tiers = report.updates.map((u) => u.tier);
      const scores = report.updates.map((u) => u.score);
      await client.query(
        `UPDATE players AS p
         SET tier = v.tier, score = v.score
         FROM (
           SELECT UNNEST($1::int[]) AS id, UNNEST($2::text[]) AS tier, UNNEST($3::int[]) AS score
         ) AS v
         WHERE p.id = v.id`,
        [ids, tiers, scores]
      );
    }

    await client.query(
      `UPDATE players
       SET nationality = 'Afghanistan', country_code = 'AF', is_overseas = TRUE
       WHERE LOWER(REGEXP_REPLACE(TRIM(name), '\\s+', ' ', 'g')) = 'rashid khan'
         AND (is_overseas IS DISTINCT FROM TRUE OR nationality IS DISTINCT FROM 'Afghanistan')`
    );

    // Ensure existing rooms retain their pre-update set/order snapshot before players catalog updates
    await client.query(
      `UPDATE room_players rp
       SET set_name = p.set_name,
           set_order = p.set_order,
           player_order = p.player_order,
           is_accelerated = p.is_accelerated
       FROM players p
       WHERE rp.player_id = p.id
         AND rp.set_name IS NULL`
    );

    // Sync set order, set metadata, and unambiguous stats_id values from players.seed.json onto existing DB players
    const seedRaw = await fs.readFile(SEED_PATH, 'utf-8');
    const seedData = JSON.parse(seedRaw);
    const seedNames = [];
    const seedSets = [];
    const seedSetOrders = [];
    const seedPlayerOrders = [];
    const seedAccelerated = [];
    const seedStatsIds = [];
    for (let sIdx = 0; sIdx < (seedData.sets || []).length; sIdx++) {
      const setObj = seedData.sets[sIdx];
      const sOrder = setObj.order ?? sIdx + 1;
      const isAccel = Boolean(setObj.isAccelerated);
      for (let pIdx = 0; pIdx < (setObj.players || []).length; pIdx++) {
        const p = setObj.players[pIdx];
        seedNames.push(normalizeName(p.name));
        seedSets.push(setObj.name);
        seedSetOrders.push(sOrder);
        seedPlayerOrders.push(p.order ?? pIdx + 1);
        seedAccelerated.push(isAccel);
        seedStatsIds.push(p.statsId || null);
      }
    }
    if (seedNames.length > 0) {
      await client.query(
        `UPDATE players AS p
         SET set_name = v.set_name,
             set_order = v.set_order,
             player_order = v.player_order,
             is_accelerated = v.is_accelerated,
             stats_id = v.stats_id
         FROM (
           SELECT UNNEST($1::text[]) AS norm_name,
                  UNNEST($2::text[]) AS set_name,
                  UNNEST($3::int[]) AS set_order,
                  UNNEST($4::int[]) AS player_order,
                  UNNEST($5::boolean[]) AS is_accelerated,
                  UNNEST($6::text[]) AS stats_id
         ) AS v
         WHERE LOWER(REGEXP_REPLACE(TRIM(p.name), '\\s+', ' ', 'g')) = v.norm_name
           AND (
             p.set_name IS DISTINCT FROM v.set_name OR
             p.set_order IS DISTINCT FROM v.set_order OR
             p.player_order IS DISTINCT FROM v.player_order OR
             p.is_accelerated IS DISTINCT FROM v.is_accelerated OR
             p.stats_id IS DISTINCT FROM v.stats_id
           )`,
        [seedNames, seedSets, seedSetOrders, seedPlayerOrders, seedAccelerated, seedStatsIds]
      );
    }

    return report;
  });
}

if (process.argv[1] && process.argv[1].endsWith('syncTiers.js')) {
  syncPlayerTiersAndRashid()
    .then((report) => {
      console.log('Tier sync report:', JSON.stringify({ ...report, updatesApplied: report.updates.length }, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      console.error('Tier sync error:', err);
      process.exit(1);
    });
}
