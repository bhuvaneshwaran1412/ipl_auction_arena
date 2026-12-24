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

test('Phase 2: Multiple rooms get shuffled set orders, preserved across refresh/pause/resume, with intra-set player order intact', async () => {
  const s1 = `p2-a-${Date.now()}`;
  const s2 = `p2-b-${Date.now()}`;
  const s3 = `p2-c-${Date.now()}`;

  const r1 = await roomManager.createRoom({ type: 'private', sessionId: s1, username: 'U1' });
  const r2 = await roomManager.createRoom({ type: 'private', sessionId: s2, username: 'U2' });
  const r3 = await roomManager.createRoom({ type: 'private', sessionId: s3, username: 'U3' });

  try {
    const order1 = r1.sets.map((s) => s.name);
    const order2 = r2.sets.map((s) => s.name);
    const order3 = r3.sets.map((s) => s.name);

    assert.equal(order1.length, 31);
    assert.equal(order2.length, 31);
    // Virtually impossible for 3 independent 25! shuffles to all match identically
    const allIdentical =
      JSON.stringify(order1) === JSON.stringify(order2) &&
      JSON.stringify(order2) === JSON.stringify(order3);
    assert.equal(allIdentical, false);

    // Normal sets all precede accelerated sets
    const firstAccelIdx = r1.sets.findIndex((s) => s.isAccelerated);
    assert.ok(firstAccelIdx > 0);
    assert.ok(r1.sets.slice(0, firstAccelIdx).every((s) => !s.isAccelerated));
    assert.ok(r1.sets.slice(firstAccelIdx).every((s) => s.isAccelerated));

    // Player order within each set stays ascending
    const playersBySet = new Map();
    for (const p of r1.roomPlayers) {
      if (!playersBySet.has(p.set_name)) playersBySet.set(p.set_name, []);
      playersBySet.get(p.set_name).push(p.player_order);
    }
    for (const [, orders] of playersBySet) {
      const sorted = [...orders].sort((a, b) => a - b);
      assert.deepEqual(orders, sorted);
    }

    // Reconnect / refresh preserves exact order
    const reRead = await roomManager.getRoomState(r1.room.code);
    assert.deepEqual(reRead.sets.map((s) => s.name), order1);

    // Start, pause, resume preserves exact order and follows first set
    await roomManager.selectTeam({ roomCode: r1.room.code, sessionId: s1, teamCode: 'CSK' });
    await roomManager.startAuction({ roomCode: r1.room.code, sessionId: s1 });
    let live = await roomManager.getRoomState(r1.room.code);
    assert.equal(live.room.current_set, order1[0]);
    await roomManager.pauseAuction({ roomCode: r1.room.code, sessionId: s1 });
    await roomManager.resumeAuction({ roomCode: r1.room.code, sessionId: s1 });
    live = await roomManager.getRoomState(r1.room.code);
    assert.deepEqual(live.sets.map((s) => s.name), order1);
    assert.equal(live.room.current_set, order1[0]);
  } finally {
    await roomManager.deleteRoom(r1.room.code);
    await roomManager.deleteRoom(r2.room.code);
    await roomManager.deleteRoom(r3.room.code);
  }
});
