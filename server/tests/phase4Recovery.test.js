import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { runMigrations } from '../src/db/migrate.js';
import { pool, query } from '../src/db/pool.js';
import { roomManager } from '../src/engine/roomManager.js';

before(async () => {
  await runMigrations();
});

after(async () => {
  for (const code of [
    ...roomManager.auctionTimers.keys(),
    ...roomManager.countdownTimers.keys(),
    ...roomManager.cleanupTimers.keys(),
    ...roomManager.hostTransferTimers.keys()
  ]) {
    roomManager.clearAllTimers(code);
  }
  await pool.end();
});

test('Phase 4: Recovery restores exact paused/live timer, prevents duplicate sales, and safely pauses corrupt state', async () => {
  const s1 = `p4-a-${Date.now()}`;
  const s2 = `p4-b-${Date.now()}`;
  const created = await roomManager.createRoom({ type: 'private', sessionId: s1, username: 'HostP4' });
  const code = created.room.code;
  const roomId = created.room.id;

  try {
    await roomManager.joinRoom({ roomCode: code, sessionId: s2, username: 'BidP4' });
    await roomManager.selectTeam({ roomCode: code, sessionId: s1, teamCode: 'CSK' });
    await roomManager.selectTeam({ roomCode: code, sessionId: s2, teamCode: 'MI' });
    await roomManager.startAuction({ roomCode: code, sessionId: s1 });

    // Place a bid and pause with ~7s left
    let st = await roomManager.getRoomState(code);
    const activePlayer = st.currentPlayer;
    await roomManager.placeBid({ roomCode: code, sessionId: s2, bidAmount: activePlayer.base_price });
    await roomManager.pauseAuction({ roomCode: code, sessionId: s1 });

    // Wipe in-memory timers/maps to simulate full server restart
    roomManager.clearAllTimers(code);
    roomManager.pausedRemainingMs.clear();

    await roomManager.recoverActiveTimers();
    st = await roomManager.getRoomState(code);
    assert.equal(st.room.status, 'paused');
    assert.ok(st.room.pausedRemainingMs >= 1000);
    assert.equal(st.room.current_player_id, activePlayer.player_id);
    assert.equal(st.room.highest_bidder_team_code, 'MI');
    assert.equal(st.room.current_bid, activePlayer.base_price);
    assert.ok(st.chatMessages.some((m) => m.is_system && m.message.includes('restored automatically')));

    // Resume and verify resolving twice never deducts purse twice
    await roomManager.resumeAuction({ roomCode: code, sessionId: s1 });
    await Promise.all([
      roomManager.resolveCurrentPlayer(code),
      roomManager.resolveCurrentPlayer(code)
    ]);
    roomManager.clearAllTimers(code);

    const miRes = await query("SELECT remaining_purse, spent_purse FROM room_teams WHERE room_id = $1 AND team_code = 'MI'", [roomId]);
    assert.equal(miRes.rows[0].spent_purse, activePlayer.base_price);
    assert.equal(miRes.rows[0].remaining_purse, 12000 - activePlayer.base_price);

    // Corrupt state check: simulate active player already marked sold -> recoverActiveTimers must safety pause!
    await query(
      `UPDATE rooms SET status = 'live', current_player_id = $1, current_bid = 200, highest_bidder_team_code = 'CSK' WHERE id = $2`,
      [activePlayer.player_id, roomId]
    );
    await roomManager.recoverActiveTimers();
    st = await roomManager.getRoomState(code);
    assert.equal(st.room.status, 'paused');
    assert.ok(st.chatMessages.some((m) => m.is_system && m.message.includes('Recovery safety pause')));
  } finally {
    await roomManager.deleteRoom(code);
  }
});
