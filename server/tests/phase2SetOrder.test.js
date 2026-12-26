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

test('Phase 2: Sets & Upcoming list stay in original order (hiding who comes next) while live auction pulls hidden shuffled players inside each set', async () => {
  const s1 = `p2-a-${Date.now()}`;
  const s2 = `p2-b-${Date.now()}`;
  const s3 = `p2-c-${Date.now()}`;

  const r1 = await roomManager.createRoom({ type: 'private', sessionId: s1, username: 'U1' });
  const r2 = await roomManager.createRoom({ type: 'private', sessionId: s2, username: 'U2' });
  const r3 = await roomManager.createRoom({ type: 'private', sessionId: s3, username: 'U3' });

  try {
    const sets1 = r1.sets.map((s) => s.name);
    const sets2 = r2.sets.map((s) => s.name);
    assert.equal(sets1.length, 37);
    assert.deepEqual(sets1, sets2);
    assert.equal(sets1[0], 'M1');
    assert.equal(sets1[1], 'M2');
    assert.equal(sets1[sets1.length - 1], 'XUSP1');

    // Verify new set placement applies cleanly (e.g. Devon Conway -> XBA1)
    const devon = r1.roomPlayers.find((p) => p.name === 'Devon Conway');
    assert.equal(devon.set_name, 'XBA1');
    assert.equal(devon.is_accelerated, true);

    // Existing room snapshot preservation: altering r3's snapshotted room_players order keeps r3 independent of new order
    await query(
      "UPDATE room_players SET set_name = 'LEGACY1', set_order = 1, player_order = 1 WHERE room_id = $1 AND player_id = $2",
      [r3.room.id, devon.player_id]
    );
    const r3State = await roomManager.getRoomState(r3.room.code);
    assert.equal(r3State.roomPlayers.find((p) => p.player_id === devon.player_id).set_name, 'LEGACY1');

    // Public roomPlayers list (shown in Sets/Upcoming modal) MUST keep original player_order and NOT expose auction_order
    const visibleM1_r1 = r1.roomPlayers.filter((p) => p.set_name === 'M1');
    const visibleM1_r2 = r2.roomPlayers.filter((p) => p.set_name === 'M1');
    assert.equal(visibleM1_r1[0].auction_order, undefined);
    assert.deepEqual(
      visibleM1_r1.map((p) => p.player_order),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    );
    assert.deepEqual(
      visibleM1_r1.map((p) => p.name),
      visibleM1_r2.map((p) => p.name)
    );

    // Hidden DB auction_order inside M1 IS shuffled across rooms
    const [o1Res, o2Res, o3Res] = await Promise.all([
      query("SELECT p.name FROM room_players rp JOIN players p ON p.id=rp.player_id WHERE rp.room_id=$1 AND p.set_name='M1' ORDER BY rp.auction_order ASC", [r1.room.id]),
      query("SELECT p.name FROM room_players rp JOIN players p ON p.id=rp.player_id WHERE rp.room_id=$1 AND p.set_name='M1' ORDER BY rp.auction_order ASC", [r2.room.id]),
      query("SELECT p.name FROM room_players rp JOIN players p ON p.id=rp.player_id WHERE rp.room_id=$1 AND p.set_name='M1' ORDER BY rp.auction_order ASC", [r3.room.id])
    ]);
    const hidden1 = o1Res.rows.map((x) => x.name);
    const hidden2 = o2Res.rows.map((x) => x.name);
    const hidden3 = o3Res.rows.map((x) => x.name);
    assert.equal(
      JSON.stringify(hidden1) === JSON.stringify(hidden2) && JSON.stringify(hidden2) === JSON.stringify(hidden3),
      false
    );

    // Start, pause, resume auctions the hidden shuffled first player (not leaking via list), and preserves order
    await roomManager.selectTeam({ roomCode: r1.room.code, sessionId: s1, teamCode: 'CSK' });
    await roomManager.startAuction({ roomCode: r1.room.code, sessionId: s1 });
    let live = await roomManager.getRoomState(r1.room.code);
    assert.equal(live.room.current_set, 'M1');
    assert.equal(live.currentPlayer.name, hidden1[0]);

    await roomManager.pauseAuction({ roomCode: r1.room.code, sessionId: s1 });
    await roomManager.resumeAuction({ roomCode: r1.room.code, sessionId: s1 });
    live = await roomManager.getRoomState(r1.room.code);
    assert.equal(live.currentPlayer.name, hidden1[0]);
  } finally {
    await roomManager.deleteRoom(r1.room.code);
    await roomManager.deleteRoom(r2.room.code);
    await roomManager.deleteRoom(r3.room.code);
  }
});
