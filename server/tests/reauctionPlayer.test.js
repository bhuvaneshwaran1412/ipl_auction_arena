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

test('Only main host can re-auction a spammed sold player (refunds purse, clears spam bids, queues as next player); co-host and regular owner cannot', async () => {
  const hostSession = `reauc-host-${Date.now()}`;
  const coHostSession = `reauc-co-${Date.now()}`;
  const normalSession = `reauc-own-${Date.now()}`;

  const created = await roomManager.createRoom({ type: 'private', sessionId: hostSession, username: 'MainHost' });
  const code = created.room.code;
  const roomId = created.room.id;

  try {
    await roomManager.joinRoom({ roomCode: code, sessionId: coHostSession, username: 'CoHost' });
    await roomManager.joinRoom({ roomCode: code, sessionId: normalSession, username: 'NormalUser' });

    await roomManager.selectTeam({ roomCode: code, sessionId: hostSession, teamCode: 'CSK' });
    await roomManager.selectTeam({ roomCode: code, sessionId: coHostSession, teamCode: 'MI' });
    await roomManager.selectTeam({ roomCode: code, sessionId: normalSession, teamCode: 'RCB' });
    await roomManager.appointCoHost({ roomCode: code, sessionId: hostSession, targetSessionId: coHostSession });

    await roomManager.startAuction({ roomCode: code, sessionId: hostSession });

    // First player comes up; RCB spams bid to 25 Cr (2500L) and wins
    let st = await roomManager.getRoomState(code);
    const spammedPlayer = st.currentPlayer;
    await roomManager.placeBid({ roomCode: code, sessionId: normalSession, bidAmount: 2500 });
    await roomManager.resolveCurrentPlayer(code);
    roomManager.clearAllTimers(code);

    // Advance to 2nd player in set
    await roomManager.withRoomLock(code, () => roomManager._advanceToNextPlayer(code));
    roomManager.clearAllTimers(code);
    st = await roomManager.getRoomState(code);
    const secondPlayer = st.currentPlayer;
    assert.notEqual(secondPlayer.player_id, spammedPlayer.player_id);

    // Check RCB purse decreased by 2500L
    let rcb = st.teams.find((t) => t.team_code === 'RCB');
    assert.equal(rcb.remaining_purse, 9500);
    assert.equal(rcb.squadCount, 1);

    // Regular owner cannot re-auction
    await assert.rejects(
      () => roomManager.reauctionPlayer({ roomCode: code, sessionId: normalSession, playerId: spammedPlayer.player_id }),
      /Only the main host/i
    );

    // Co-host CANNOT re-auction (undo-sale is host only)
    await assert.rejects(
      () => roomManager.reauctionPlayer({ roomCode: code, sessionId: coHostSession, playerId: spammedPlayer.player_id }),
      /Only the main host/i
    );

    // Main Host CAN re-auction spammedPlayer
    await roomManager.reauctionPlayer({ roomCode: code, sessionId: hostSession, playerId: spammedPlayer.player_id });

    // RCB purse fully refunded, squad cleared, old spam bids removed
    st = await roomManager.getRoomState(code);
    rcb = st.teams.find((t) => t.team_code === 'RCB');
    assert.equal(rcb.remaining_purse, 12000);
    assert.equal(rcb.spent_purse, 0);
    assert.equal(rcb.squadCount, 0);

    const oldBids = await query('SELECT id FROM bids WHERE room_id = $1 AND player_id = $2', [roomId, spammedPlayer.player_id]);
    assert.equal(oldBids.rows.length, 0);

    // Resolve current secondPlayer -> spammedPlayer MUST appear as the VERY NEXT player on the block!
    await roomManager.resolveCurrentPlayer(code);
    roomManager.clearAllTimers(code);
    await roomManager.withRoomLock(code, () => roomManager._advanceToNextPlayer(code));
    roomManager.clearAllTimers(code);

    st = await roomManager.getRoomState(code);
    assert.equal(st.currentPlayer.player_id, spammedPlayer.player_id);
  } finally {
    await roomManager.deleteRoom(code);
  }
});
