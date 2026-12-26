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

test('Pressing hike enforces a 3-second general cooldown across all teams while normal bids stay allowed', async () => {
  const hostSession = `hike-host-${Date.now()}`;
  const otherSession = `hike-other-${Date.now()}`;

  const emitted = [];
  const prevIo = roomManager.io;
  roomManager.setIO({
    to: () => ({
      emit: (event, payload) => emitted.push({ event, payload })
    })
  });

  const created = await roomManager.createRoom({ type: 'private', sessionId: hostSession, username: 'HostA' });
  const code = created.room.code;
  const roomId = created.room.id;

  try {
    await roomManager.joinRoom({ roomCode: code, sessionId: otherSession, username: 'PlayerB' });
    await roomManager.selectTeam({ roomCode: code, sessionId: hostSession, teamCode: 'CSK' });
    await roomManager.selectTeam({ roomCode: code, sessionId: otherSession, teamCode: 'MI' });
    await roomManager.startAuction({ roomCode: code, sessionId: hostSession });

    let st = await roomManager.getRoomState(code);
    const cp = st.currentPlayer;
    assert.ok(cp, 'Active player expected');

    // Team CSK clicks +1 Cr hike (base_price + 100)
    const firstHikeAmount = cp.base_price + 100;
    await roomManager.placeBid({ roomCode: code, sessionId: hostSession, bidAmount: firstHikeAmount });

    const hikeEmit = [...emitted].reverse().find((e) => e.event === 'auction:bid');
    assert.equal(hikeEmit.payload.isHike, true);
    assert.ok(hikeEmit.payload.hikeCooldownEndsAt, 'hikeCooldownEndsAt should be set');
    assert.ok(hikeEmit.payload.hikeCooldownMs > 0, 'hikeCooldownMs should be > 0');

    st = await roomManager.getRoomState(code);
    assert.ok(st.room.hikeCooldownEndsAt, 'getRoomState exposes hikeCooldownEndsAt');
    assert.ok(st.room.hikeCooldownMs > 0, 'getRoomState exposes hikeCooldownMs');

    // Another team (MI) tries to hike within 3 seconds -> MUST be blocked by general cooldown
    await assert.rejects(
      () => roomManager.placeBid({ roomCode: code, sessionId: otherSession, bidAmount: firstHikeAmount + 50 }),
      /Hike cooldown active for all teams/i
    );

    // Another team (MI) places a normal standard-increment bid during cooldown -> MUST succeed
    const normalNextBid = st.room.nextBidAmount;
    await roomManager.placeBid({ roomCode: code, sessionId: otherSession, bidAmount: normalNextBid });
    const normalEmit = [...emitted].reverse().find((e) => e.event === 'auction:bid');
    assert.equal(normalEmit.payload.isHike, false);
    assert.equal(normalEmit.payload.hikeCooldownEndsAt, hikeEmit.payload.hikeCooldownEndsAt);

    // Team CSK still cannot hike while the original 3s cooldown has not elapsed
    await assert.rejects(
      () => roomManager.placeBid({ roomCode: code, sessionId: hostSession, bidAmount: normalNextBid + 100 }),
      /Hike cooldown active for all teams/i
    );

    // Wait just past 3 seconds -> hike is allowed again for all teams
    await new Promise((r) => setTimeout(r, 3100));
    await roomManager.placeBid({ roomCode: code, sessionId: hostSession, bidAmount: normalNextBid + 100 });
    st = await roomManager.getRoomState(code);
    assert.equal(st.room.current_bid, normalNextBid + 100);
    assert.equal(st.room.highest_bidder_team_code, 'CSK');
  } finally {
    roomManager.clearAllTimers(code);
    roomManager.hikeCooldownUntil.delete(code);
    roomManager.setIO(prevIo);
    await query('DELETE FROM rooms WHERE id = $1', [roomId]).catch(() => {});
  }
});
