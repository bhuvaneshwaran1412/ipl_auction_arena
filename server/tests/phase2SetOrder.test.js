import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { runMigrations } from '../src/db/migrate.js';
import { pool } from '../src/db/pool.js';
import { roomManager } from '../src/engine/roomManager.js';

before(async () => {
  await runMigrations();
});

after(async () => {
  await pool.end();
});

test('Phase 2: Multiple rooms keep original set order (M1..FA6) while randomizing players inside each set, preserved across refresh/pause/resume', async () => {
  const s1 = `p2-a-${Date.now()}`;
  const s2 = `p2-b-${Date.now()}`;
  const s3 = `p2-c-${Date.now()}`;

  const r1 = await roomManager.createRoom({ type: 'private', sessionId: s1, username: 'U1' });
  const r2 = await roomManager.createRoom({ type: 'private', sessionId: s2, username: 'U2' });
  const r3 = await roomManager.createRoom({ type: 'private', sessionId: s3, username: 'U3' });

  try {
    const sets1 = r1.sets.map((s) => s.name);
    const sets2 = r2.sets.map((s) => s.name);
    // Original set order preserved strictly across all rooms (starts at M1, M2, BA1...)
    assert.equal(sets1.length, 31);
    assert.deepEqual(sets1, sets2);
    assert.equal(sets1[0], 'M1');
    assert.equal(sets1[1], 'M2');

    // Every player stays in their original set, and player order inside sets is shuffled across rooms
    const m1Names1 = r1.roomPlayers.filter((p) => p.set_name === 'M1').map((p) => p.name);
    const m1Names2 = r2.roomPlayers.filter((p) => p.set_name === 'M1').map((p) => p.name);
    const m1Names3 = r3.roomPlayers.filter((p) => p.set_name === 'M1').map((p) => p.name);
    assert.equal(m1Names1.length, 10);
    assert.deepEqual([...m1Names1].sort(), [...m1Names2].sort());

    const allM1Identical =
      JSON.stringify(m1Names1) === JSON.stringify(m1Names2) &&
      JSON.stringify(m1Names2) === JSON.stringify(m1Names3);
    assert.equal(allM1Identical, false);

    // Refresh / reconnect preserves exact player order
    const reRead = await roomManager.getRoomState(r1.room.code);
    assert.deepEqual(
      reRead.roomPlayers.filter((p) => p.set_name === 'M1').map((p) => p.name),
      m1Names1
    );

    // Start, pause, resume starts at M1[0] and keeps exact intra-set shuffled player order
    await roomManager.selectTeam({ roomCode: r1.room.code, sessionId: s1, teamCode: 'CSK' });
    await roomManager.startAuction({ roomCode: r1.room.code, sessionId: s1 });
    let live = await roomManager.getRoomState(r1.room.code);
    assert.equal(live.room.current_set, 'M1');
    assert.equal(live.currentPlayer.name, m1Names1[0]);

    await roomManager.pauseAuction({ roomCode: r1.room.code, sessionId: s1 });
    await roomManager.resumeAuction({ roomCode: r1.room.code, sessionId: s1 });
    live = await roomManager.getRoomState(r1.room.code);
    assert.equal(live.currentPlayer.name, m1Names1[0]);
  } finally {
    await roomManager.deleteRoom(r1.room.code);
    await roomManager.deleteRoom(r2.room.code);
    await roomManager.deleteRoom(r3.room.code);
  }
});
