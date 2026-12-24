import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { runMigrations } from '../src/db/migrate.js';
import { syncPlayerTiersAndRashid } from '../src/db/syncTiers.js';
import { pool, query } from '../src/db/pool.js';
import { roomManager } from '../src/engine/roomManager.js';

before(async () => {
  await runMigrations();
  await syncPlayerTiersAndRashid();
});

after(async () => {
  await pool.end();
});

test('Phase 3: Player tiers/scores filled without adding/removing players, Rashid Khan is overseas, and accepted bids are saved', async () => {
  const cntRes = await query('SELECT COUNT(*)::int AS cnt, COUNT(tier)::int AS with_tier, COUNT(score)::int AS with_score FROM players');
  assert.equal(cntRes.rows[0].cnt, 310);
  assert.equal(cntRes.rows[0].with_tier, 310);
  assert.equal(cntRes.rows[0].with_score, 310);

  const rashidRes = await query("SELECT * FROM players WHERE LOWER(TRIM(name)) = 'rashid khan'");
  assert.equal(rashidRes.rows.length, 1);
  const rashid = rashidRes.rows[0];
  assert.equal(rashid.tier, 'Elite');
  assert.equal(rashid.score, 10);
  assert.equal(rashid.is_overseas, true);
  assert.equal(rashid.nationality, 'Afghanistan');

  // Create room, check overseas limit blocks a 9th overseas bid on Rashid Khan, and verify accepted bids persist in bids table
  const s1 = `p3-a-${Date.now()}`;
  const s2 = `p3-b-${Date.now()}`;
  const created = await roomManager.createRoom({ type: 'private', sessionId: s1, username: 'O1' });
  const code = created.room.code;
  const roomId = created.room.id;

  try {
    await roomManager.joinRoom({ roomCode: code, sessionId: s2, username: 'O2' });
    await roomManager.selectTeam({ roomCode: code, sessionId: s1, teamCode: 'CSK' });
    await roomManager.selectTeam({ roomCode: code, sessionId: s2, teamCode: 'MI' });

    await query(
      `UPDATE rooms SET status = 'live', current_player_id = $1, current_bid = 0, highest_bidder_team_code = NULL,
       settings = '{"bidTimerSec":10,"minSquad":0,"maxSquad":25,"lateJoin":true}'::jsonb WHERE id = $2`,
      [rashid.id, roomId]
    );

    // Give CSK 8 overseas players already
    const osRes = await query('SELECT id FROM players WHERE is_overseas = TRUE AND id != $1 LIMIT 8', [rashid.id]);
    await query(
      `UPDATE room_players SET status = 'sold', team_code = 'CSK', sold_price = 50 WHERE room_id = $1 AND player_id = ANY($2::int[])`,
      [roomId, osRes.rows.map((r) => r.id)]
    );

    // CSK blocked from bidding on Rashid Khan (overseas limit)
    await assert.rejects(
      () => roomManager.placeBid({ roomCode: code, sessionId: s1, bidAmount: 200 }),
      /Overseas player limit/i
    );

    // MI bids 200L and 300L -> both persisted in bids table!
    await roomManager.placeBid({ roomCode: code, sessionId: s2, bidAmount: 200 });
    await query(`UPDATE rooms SET highest_bidder_team_code = NULL WHERE id = $1`, [roomId]);
    await roomManager.placeBid({ roomCode: code, sessionId: s2, bidAmount: 300 });

    const bidsRes = await query(
      'SELECT team_code, amount FROM bids WHERE room_id = $1 AND player_id = $2 ORDER BY id ASC',
      [roomId, rashid.id]
    );
    assert.deepEqual(bidsRes.rows, [
      { team_code: 'MI', amount: 200 },
      { team_code: 'MI', amount: 300 }
    ]);
  } finally {
    await roomManager.deleteRoom(code);
  }
});
