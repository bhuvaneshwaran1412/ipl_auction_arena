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

test('Phase 5: Private watchlist is persisted per team owner, hidden from other teams, and blocked for spectators', async () => {
  const s1 = `p5-a-${Date.now()}`;
  const s2 = `p5-b-${Date.now()}`;
  const sSpec = `p5-s-${Date.now()}`;

  const created = await roomManager.createRoom({ type: 'private', sessionId: s1, username: 'Owner1' });
  const code = created.room.code;

  try {
    await roomManager.joinRoom({ roomCode: code, sessionId: s2, username: 'Owner2' });
    await roomManager.joinRoom({ roomCode: code, sessionId: sSpec, username: 'Spec' });

    await roomManager.selectTeam({ roomCode: code, sessionId: s1, teamCode: 'CSK' });
    await roomManager.selectTeam({ roomCode: code, sessionId: s2, teamCode: 'MI' });

    const pId = created.roomPlayers[0].player_id;
    const pId2 = created.roomPlayers[1].player_id;

    // Spectator blocked from toggling watchlist & receives empty list
    await assert.rejects(
      () => roomManager.toggleWatchlist({ roomCode: code, sessionId: sSpec, playerId: pId }),
      /Only team owners/i
    );
    assert.deepEqual(await roomManager.getWatchlist({ roomCode: code, sessionId: sSpec }), []);

    // Owner 1 shortlists two players; Owner 2 cannot see them and has independent shortlist
    const wl1 = await roomManager.toggleWatchlist({ roomCode: code, sessionId: s1, playerId: pId });
    assert.deepEqual(wl1, [pId]);
    await roomManager.toggleWatchlist({ roomCode: code, sessionId: s1, playerId: pId2 });

    assert.deepEqual(await roomManager.getWatchlist({ roomCode: code, sessionId: s2 }), []);

    // Reconnect/refresh with same sessionId still restores CSK's watchlist
    await roomManager.joinRoom({ roomCode: code, sessionId: s1, username: 'Owner1' });
    const restored = await roomManager.getWatchlist({ roomCode: code, sessionId: s1 });
    assert.deepEqual(restored, [pId, pId2]);

    // Toggling again removes it
    const afterRemove = await roomManager.toggleWatchlist({ roomCode: code, sessionId: s1, playerId: pId });
    assert.deepEqual(afterRemove, [pId2]);
  } finally {
    await roomManager.deleteRoom(code);
  }
});
