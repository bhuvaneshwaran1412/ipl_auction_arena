import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { runMigrations } from '../src/db/migrate.js';
import { pool, query } from '../src/db/pool.js';
import { computeRoomAwards } from '../src/engine/awards.js';
import { roomManager } from '../src/engine/roomManager.js';

before(async () => {
  await runMigrations();
});

after(async () => {
  await pool.end();
});

test('Phase 8: computeRoomAwards handles all 5 awards, ties, and missing data skipping cleanly', () => {
  const awards = computeRoomAwards({
    sales: [
      { player_id: 1, name: 'BargainStar', tier: 'Elite', score: 10, sold_price: 200, buyer_team_code: 'CSK' }, // 10 / 2 = 5.0 pts/Cr
      { player_id: 2, name: 'TieBargain', tier: 'Elite', score: 10, sold_price: 200, buyer_team_code: 'MI' },   // tied 5.0 pts/Cr
      { player_id: 3, name: 'OverpaidElite', tier: 'Elite', score: 8, sold_price: 2000, buyer_team_code: 'RCB' }, // Elite avg = (200+200+2000)/3 = 800, diff = +1200L
      { player_id: 4, name: 'LowTierSolo', tier: 'Filler', score: 2, sold_price: 100, buyer_team_code: 'SRH' }   // score < 6 excluded from bargain, 1 sale excluded from overpay
    ],
    bids: [
      { player_id: 3, team_code: 'RCB', amount: 1800, player_name: 'OverpaidElite' },
      { player_id: 3, team_code: 'CSK', amount: 1900, player_name: 'OverpaidElite' },
      { player_id: 3, team_code: 'RCB', amount: 2000, player_name: 'OverpaidElite' }
    ],
    teamsAtEnd: [
      { team_code: 'CSK', owner_session_id: 's1', squadCount: 18, remaining_purse: 4000 },
      { team_code: 'MI', owner_session_id: 's2', squadCount: 17, remaining_purse: 9000 }, // below minSquad 18
      { team_code: 'RCB', owner_session_id: 's3', squadCount: 18, remaining_purse: 4000 } // tied Purse Saver
    ],
    minSquad: 18
  });

  const byId = Object.fromEntries(awards.map((a) => [a.id, a]));
  assert.equal(byId.best_bargain.winners.length, 2);
  assert.deepEqual(byId.best_bargain.winners.map((w) => w.teamCode).sort(), ['CSK', 'MI']);
  assert.equal(byId.biggest_overpay.winners[0].teamCode, 'RCB');
  assert.equal(byId.purse_saver.winners.length, 2);
  assert.equal(byId.most_stubborn_bidder.winners[0].teamCode, 'RCB');
  assert.equal(byId.most_stubborn_bidder.winners[0].metric, '2 bids');
  assert.equal(byId.bidding_war.winners[0].playerName, 'OverpaidElite');
  assert.match(byId.bidding_war.winners[0].metric, /3 total bids/);

  // Empty data -> skips all 5 awards cleanly
  assert.deepEqual(computeRoomAwards({ sales: [], bids: [], teamsAtEnd: [], minSquad: 18 }), []);
});

test('Phase 8: Post-auction trades do not alter original auction buyer awards and host presentation persists', async () => {
  const s1 = `p8-a-${Date.now()}`;
  const s2 = `p8-b-${Date.now()}`;
  const created = await roomManager.createRoom({ type: 'private', sessionId: s1, username: 'HostP8' });
  const code = created.room.code;
  const roomId = created.room.id;

  try {
    await roomManager.joinRoom({ roomCode: code, sessionId: s2, username: 'OwnerP8' });
    await roomManager.selectTeam({ roomCode: code, sessionId: s1, teamCode: 'CSK' });
    await roomManager.selectTeam({ roomCode: code, sessionId: s2, teamCode: 'MI' });

    await query(
      `UPDATE rooms SET status = 'live', settings = '{"bidTimerSec":10,"minSquad":0,"maxSquad":25,"lateJoin":true}'::jsonb WHERE id = $1`,
      [roomId]
    );

    const pRes = await query("SELECT id, base_price FROM players WHERE score >= 6 ORDER BY id ASC LIMIT 2");
    const [p1, p2] = pRes.rows;

    // CSK wins p1 at auction
    await query("UPDATE room_players SET status = 'active' WHERE room_id = $1 AND player_id = $2", [roomId, p1.id]);
    await query(
      `UPDATE rooms SET current_player_id = $1, current_bid = 0, highest_bidder_team_code = NULL WHERE id = $2`,
      [p1.id, roomId]
    );
    await roomManager.placeBid({ roomCode: code, sessionId: s1, bidAmount: p1.base_price });
    await roomManager.resolveCurrentPlayer(code);
    roomManager.clearAllTimers(code);

    // MI wins p2 at auction
    await query("UPDATE room_players SET status = 'active' WHERE room_id = $1 AND player_id = $2", [roomId, p2.id]);
    await query(
      `UPDATE rooms SET current_player_id = $1, current_bid = 0, highest_bidder_team_code = NULL WHERE id = $2`,
      [p2.id, roomId]
    );
    await roomManager.placeBid({ roomCode: code, sessionId: s2, bidAmount: p2.base_price });
    await roomManager.resolveCurrentPlayer(code);
    roomManager.clearAllTimers(code);

    // Trade p1 -> MI and p2 -> CSK BEFORE End Auction (or after!)
    await roomManager.proposeTrade({
      roomCode: code,
      sessionId: s1,
      targetTeam: 'MI',
      offerPlayerIds: [p1.id],
      requestPlayerIds: [p2.id]
    });
    const pend = await query("SELECT id FROM trades WHERE room_id = $1 AND status = 'pending'", [roomId]);
    await roomManager.respondTrade({ roomCode: code, sessionId: s2, tradeId: pend.rows[0].id, action: 'accept' });

    await roomManager.endAuction({ roomCode: code, sessionId: s1 });
    let st = await roomManager.getRoomState(code);
    const bargain = st.room.awards_data.find((a) => a.id === 'best_bargain');
    assert.ok(bargain);
    // Original auction buyer of p1 was CSK, NOT post-trade owner MI!
    assert.equal(bargain.winners.some((w) => w.teamCode === 'CSK'), true);

    // Host opens and advances awards synced across refreshes
    await roomManager.controlAwards({ roomCode: code, sessionId: s1, action: 'open' });
    await roomManager.controlAwards({ roomCode: code, sessionId: s1, action: 'next' });
    st = await roomManager.getRoomState(code);
    assert.equal(st.room.awards_state.open, true);
    assert.equal(st.room.awards_state.step, 1);
    assert.equal(st.room.awards_state.shownOnce, true);
  } finally {
    await roomManager.deleteRoom(code);
  }
});
