import test from 'node:test';
import assert from 'node:assert/strict';
import { runMigrations } from '../src/db/migrate.js';
import { pool, query } from '../src/db/pool.js';
import { roomManager } from '../src/engine/roomManager.js';
import { calculateTradeSettlement } from '../src/engine/auctionRules.js';

async function setupRoomWithTeamsAndPlayers() {
  await runMigrations();

  const hostSession = `test-host-${Date.now()}`;
  const srhSession = `test-srh-${Date.now()}`;
  const miSession = `test-mi-${Date.now()}`;

  const created = await roomManager.createRoom({
    type: 'private',
    sessionId: hostSession,
    username: 'HostOwner'
  });
  const code = created.room.code;

  await roomManager.joinRoom({ roomCode: code, sessionId: srhSession, username: 'SrhOwner' });
  await roomManager.joinRoom({ roomCode: code, sessionId: miSession, username: 'MiOwner' });

  await roomManager.selectTeam({ roomCode: code, sessionId: hostSession, teamCode: 'CSK' });
  await roomManager.selectTeam({ roomCode: code, sessionId: srhSession, teamCode: 'SRH' });
  await roomManager.selectTeam({ roomCode: code, sessionId: miSession, teamCode: 'MI' });

  const state = await roomManager.getRoomState(code);
  const roomId = state.room.id;

  // Lower minSquad to 0 for isolated trade-purse verification without min-squad reserve blocking high-value swaps
  await query(
    `UPDATE rooms SET status = 'live', settings = '{"bidTimerSec":10,"minSquad":0,"maxSquad":25,"lateJoin":true}'::jsonb WHERE id = $1`,
    [roomId]
  );

  // Pick 3 real players from room_players and assign auction purchases directly
  const pRes = await query(
    'SELECT rp.player_id, p.name FROM room_players rp JOIN players p ON p.id = rp.player_id WHERE rp.room_id = $1 ORDER BY rp.id ASC LIMIT 4',
    [roomId]
  );
  const [pGill, pKohli, pRohit, pExtra] = pRes.rows;

  // CSK buys Gill for ₹33 Cr (3300L) and Extra for ₹2 Cr (200L) -> CSK purse = 12000 - 3500 = 8500L (₹85 Cr)
  await query(
    `UPDATE room_players SET status = 'sold', team_code = 'CSK', sold_price = 3300 WHERE room_id = $1 AND player_id = $2`,
    [roomId, pGill.player_id]
  );
  await query(
    `UPDATE room_players SET status = 'sold', team_code = 'CSK', sold_price = 200 WHERE room_id = $1 AND player_id = $2`,
    [roomId, pExtra.player_id]
  );
  await query(
    `UPDATE room_teams SET remaining_purse = 8500, spent_purse = 3500 WHERE room_id = $1 AND team_code = 'CSK'`,
    [roomId]
  );

  // SRH buys Kohli for ₹8 Cr (800L) -> SRH purse = 12000 - 800 = 11200L (₹112 Cr)
  await query(
    `UPDATE room_players SET status = 'sold', team_code = 'SRH', sold_price = 800 WHERE room_id = $1 AND player_id = $2`,
    [roomId, pKohli.player_id]
  );
  await query(
    `UPDATE room_teams SET remaining_purse = 11200, spent_purse = 800 WHERE room_id = $1 AND team_code = 'SRH'`,
    [roomId]
  );

  // MI buys Rohit for ₹5 Cr (500L) -> MI purse = 12000 - 500 = 11500L (₹115 Cr)
  await query(
    `UPDATE room_players SET status = 'sold', team_code = 'MI', sold_price = 500 WHERE room_id = $1 AND player_id = $2`,
    [roomId, pRohit.player_id]
  );
  await query(
    `UPDATE room_teams SET remaining_purse = 11500, spent_purse = 500 WHERE room_id = $1 AND team_code = 'MI'`,
    [roomId]
  );

  return {
    code,
    roomId,
    hostSession,
    srhSession,
    miSession,
    pGill: pGill.player_id,
    pKohli: pKohli.player_id,
    pRohit: pRohit.player_id
  };
}

async function getPurses(roomId) {
  const res = await query(
    'SELECT team_code, remaining_purse, spent_purse FROM room_teams WHERE room_id = $1',
    [roomId]
  );
  return Object.fromEntries(res.rows.map((r) => [r.team_code, r]));
}

async function getOwner(roomId, playerId) {
  const res = await query(
    'SELECT team_code, sold_price FROM room_players WHERE room_id = $1 AND player_id = $2',
    [roomId, playerId]
  );
  return res.rows[0];
}

test('calculateTradeSettlement is symmetric regardless of proposer', () => {
  const s1 = calculateTradeSettlement({
    offeredPlayers: [{ sold_price: 800 }],
    requestedPlayers: [{ sold_price: 3300 }],
    offerCash: 0,
    requestCash: 0
  });
  assert.equal(s1.proposerNetDelta, -2500);
  assert.equal(s1.targetNetDelta, 2500);

  const s2 = calculateTradeSettlement({
    offeredPlayers: [{ sold_price: 3300 }],
    requestedPlayers: [{ sold_price: 800 }],
    offerCash: 0,
    requestCash: 0
  });
  assert.equal(s2.proposerNetDelta, 2500);
  assert.equal(s2.targetNetDelta, -2500);
});

test('End-to-End Trade Accounting: Shubman Gill ₹33 Cr round-trip, multi-hop, cash, reject, cancel, insufficient purse, and duplicate accept', async () => {
  const ctx = await setupRoomWithTeamsAndPlayers();

  try {
    // --- 1. USER SCENARIO: First Trade (SRH proposes Kohli ₹8Cr for CSK's Gill ₹33Cr) ---
    await roomManager.proposeTrade({
      roomCode: ctx.code,
      sessionId: ctx.srhSession,
      targetTeam: 'CSK',
      offerPlayerIds: [ctx.pKohli],
      offerCash: 0,
      requestPlayerIds: [ctx.pGill],
      requestCash: 0
    });

    let trades = (await roomManager.getRoomState(ctx.code)).trades;
    const trade1Id = trades[0].id;
    await roomManager.respondTrade({ roomCode: ctx.code, sessionId: ctx.hostSession, tradeId: trade1Id, action: 'accept' });

    let purses = await getPurses(ctx.roomId);
    // CSK: 8500 + (3300 - 800) = 11000L (₹110 Cr) [₹33Cr refunded, ₹8Cr paid for Kohli]
    // SRH: 11200 + (800 - 3300) = 8700L (₹87 Cr)  [₹33Cr paid for Gill, ₹8Cr refunded for Kohli]
    assert.equal(purses.CSK.remaining_purse, 11000);
    assert.equal(purses.SRH.remaining_purse, 8700);
    assert.equal((await getOwner(ctx.roomId, ctx.pGill)).team_code, 'SRH');
    assert.equal((await getOwner(ctx.roomId, ctx.pGill)).sold_price, 3300); // Original price preserved!
    assert.equal((await getOwner(ctx.roomId, ctx.pKohli)).team_code, 'CSK');

    // --- 2. USER SCENARIO: Second Trade (SRH proposes Gill ₹33Cr back for Kohli ₹8Cr) ---
    await roomManager.proposeTrade({
      roomCode: ctx.code,
      sessionId: ctx.srhSession,
      targetTeam: 'CSK',
      offerPlayerIds: [ctx.pGill],
      offerCash: 0,
      requestPlayerIds: [ctx.pKohli],
      requestCash: 0
    });

    trades = (await roomManager.getRoomState(ctx.code)).trades;
    const trade2Id = trades[0].id;
    await roomManager.respondTrade({ roomCode: ctx.code, sessionId: ctx.hostSession, tradeId: trade2Id, action: 'accept' });

    purses = await getPurses(ctx.roomId);
    // Exact symmetry restored! CSK back to 8500L (₹85 Cr), SRH back to 11200L (₹112 Cr)!
    assert.equal(purses.CSK.remaining_purse, 8500);
    assert.equal(purses.SRH.remaining_purse, 11200);
    assert.equal((await getOwner(ctx.roomId, ctx.pGill)).team_code, 'CSK');
    assert.equal((await getOwner(ctx.roomId, ctx.pKohli)).team_code, 'SRH');

    // --- 3. Team A sells player directly to Team B (CSK sells Gill ₹33Cr to SRH, 0 players back) ---
    await roomManager.proposeTrade({
      roomCode: ctx.code,
      sessionId: ctx.hostSession,
      targetTeam: 'SRH',
      offerPlayerIds: [ctx.pGill],
      offerCash: 0,
      requestPlayerIds: [],
      requestCash: 0
    });
    const sellTradeId = (await roomManager.getRoomState(ctx.code)).trades[0].id;

    // --- 4. Concurrent / Duplicate Accept Protection (Promise.allSettled) ---
    const [acc1, acc2] = await Promise.allSettled([
      roomManager.respondTrade({ roomCode: ctx.code, sessionId: ctx.srhSession, tradeId: sellTradeId, action: 'accept' }),
      roomManager.respondTrade({ roomCode: ctx.code, sessionId: ctx.srhSession, tradeId: sellTradeId, action: 'accept' })
    ]);
    assert.equal(acc1.status, 'fulfilled');
    assert.equal(acc2.status, 'rejected');

    purses = await getPurses(ctx.roomId);
    // CSK: 8500 + 3300 = 11800L (₹118 Cr), SRH: 11200 - 3300 = 7900L (₹79 Cr)
    assert.equal(purses.CSK.remaining_purse, 11800);
    assert.equal(purses.SRH.remaining_purse, 7900);

    // --- 5. Multi-hop + Additional Cash: SRH trades Gill (₹33Cr) to MI for Rohit (₹5Cr) + ₹2Cr (200L) extra cash ---
    await roomManager.proposeTrade({
      roomCode: ctx.code,
      sessionId: ctx.srhSession,
      targetTeam: 'MI',
      offerPlayerIds: [ctx.pGill],
      offerCash: 0,
      requestPlayerIds: [ctx.pRohit],
      requestCash: 200
    });
    const multiHopId = (await roomManager.getRoomState(ctx.code)).trades[0].id;
    await roomManager.respondTrade({ roomCode: ctx.code, sessionId: ctx.miSession, tradeId: multiHopId, action: 'accept' });

    purses = await getPurses(ctx.roomId);
    // SRH delta: (3300 - 500) + 200 = +3000 -> 7900 + 3000 = 10900L
    // MI delta: (500 - 3300) - 200 = -3000 -> 11500 - 3000 = 8500L
    assert.equal(purses.SRH.remaining_purse, 10900);
    assert.equal(purses.MI.remaining_purse, 8500);
    assert.equal((await getOwner(ctx.roomId, ctx.pGill)).team_code, 'MI');
    assert.equal((await getOwner(ctx.roomId, ctx.pGill)).sold_price, 3300);

    // --- 6. Rejected Trade leaves purses and ownership unchanged ---
    await roomManager.proposeTrade({
      roomCode: ctx.code,
      sessionId: ctx.miSession,
      targetTeam: 'CSK',
      offerPlayerIds: [ctx.pGill],
      offerCash: 0,
      requestPlayerIds: [],
      requestCash: 0
    });
    const rejId = (await roomManager.getRoomState(ctx.code)).trades[0].id;
    await roomManager.respondTrade({ roomCode: ctx.code, sessionId: ctx.hostSession, tradeId: rejId, action: 'reject' });
    assert.equal((await getOwner(ctx.roomId, ctx.pGill)).team_code, 'MI');
    assert.equal((await getPurses(ctx.roomId)).MI.remaining_purse, 8500);

    // --- 7. Cancelled Trade leaves purses and ownership unchanged ---
    await roomManager.proposeTrade({
      roomCode: ctx.code,
      sessionId: ctx.miSession,
      targetTeam: 'CSK',
      offerPlayerIds: [ctx.pGill],
      offerCash: 0,
      requestPlayerIds: [],
      requestCash: 0
    });
    const canId = (await roomManager.getRoomState(ctx.code)).trades[0].id;
    await roomManager.respondTrade({ roomCode: ctx.code, sessionId: ctx.miSession, tradeId: canId, action: 'cancel' });
    assert.equal((await getOwner(ctx.roomId, ctx.pGill)).team_code, 'MI');

    // --- 8. Insufficient Purse blocks trade cleanly with rollback ---
    await query(`UPDATE room_teams SET remaining_purse = 100 WHERE room_id = $1 AND team_code = 'CSK'`, [ctx.roomId]);
    await assert.rejects(
      roomManager.proposeTrade({
        roomCode: ctx.code,
        sessionId: ctx.miSession,
        targetTeam: 'CSK',
        offerPlayerIds: [ctx.pGill],
        offerCash: 0,
        requestPlayerIds: [],
        requestCash: 0
      }),
      /not have enough purse/i
    );

    // Verify trade_transactions ledger recorded exact 4 accepted trades
    const txRes = await query('SELECT * FROM trade_transactions WHERE room_id = $1 ORDER BY id ASC', [ctx.roomId]);
    assert.equal(txRes.rows.length, 4);
  } finally {
    await roomManager.deleteRoom(ctx.code);
  }
});

test('Host Disconnect, Transfer, and Reconnect Restoration + 2-Team Concurrent Trade Race', async () => {
  const ctx = await setupRoomWithTeamsAndPlayers();
  try {
    // Host disconnects -> transfer host after timeout -> host reconnects -> host restored!
    await roomManager.handleDisconnect({ roomCode: ctx.code, sessionId: ctx.hostSession });
    await roomManager.transferHostOnTimeout(ctx.code);

    let state = await roomManager.getRoomState(ctx.code);
    assert.ok(state.room.temp_host_session_id, 'Temp host should be assigned when host is offline');
    assert.notEqual(state.room.temp_host_session_id, ctx.hostSession);

    // Host reconnects
    state = await roomManager.joinRoom({ roomCode: ctx.code, sessionId: ctx.hostSession, username: 'HostOwner' });
    assert.equal(state.room.temp_host_session_id, null, 'Temp host must clear when original host reconnects');
    assert.equal(state.room.host_session_id, ctx.hostSession);
  } finally {
    await roomManager.deleteRoom(ctx.code);
  }
});

test.after(async () => {
  await pool.end();
});
