import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { runMigrations } from '../src/db/migrate.js';
import { pool, query } from '../src/db/pool.js';
import { roomManager } from '../src/engine/roomManager.js';

before(async () => {
  await runMigrations();
});

after(async () => {
  await pool.end();
});

test('Idle waiting rooms (>20 min) are auto-deleted while active waiting rooms and live rooms are preserved', async () => {
  const sPub = `idle-pub-${Date.now()}`;
  const sPriv = `idle-priv-${Date.now()}`;
  const sFresh = `idle-fresh-${Date.now()}`;
  const sLive = `idle-live-${Date.now()}`;

  const rPub = await roomManager.createRoom({ type: 'public', sessionId: sPub, username: 'PubHost' });
  const rPriv = await roomManager.createRoom({ type: 'private', sessionId: sPriv, username: 'PrivHost' });
  const rFresh = await roomManager.createRoom({ type: 'public', sessionId: sFresh, username: 'FreshHost' });
  const rLive = await roomManager.createRoom({ type: 'private', sessionId: sLive, username: 'LiveHost' });

  try {
    // Start rLive so it is no longer unstarted
    await roomManager.selectTeam({ roomCode: rLive.room.code, sessionId: sLive, teamCode: 'CSK' });
    await roomManager.startAuction({ roomCode: rLive.room.code, sessionId: sLive });

    // Backdate last_activity_at beyond 20 min on idle waiting rooms AND rLive
    await query(
      "UPDATE rooms SET last_activity_at = NOW() - INTERVAL '25 minutes' WHERE code = ANY($1::text[])",
      [[rPub.room.code, rPriv.room.code, rLive.room.code]]
    );

    // Touch fresh waiting room so it remains active
    await roomManager.touchWaitingRoom(rFresh.room.code, rFresh.room.id);

    await roomManager.sweepIdleWaitingRooms();

    assert.equal(await roomManager.getRoomByCode(rPub.room.code), null);
    assert.equal(await roomManager.getRoomByCode(rPriv.room.code), null);
    assert.notEqual(await roomManager.getRoomByCode(rFresh.room.code), null);
    assert.notEqual(await roomManager.getRoomByCode(rLive.room.code), null);
  } finally {
    await roomManager.deleteRoom(rPub.room.code);
    await roomManager.deleteRoom(rPriv.room.code);
    await roomManager.deleteRoom(rFresh.room.code);
    await roomManager.deleteRoom(rLive.room.code);
  }
});
