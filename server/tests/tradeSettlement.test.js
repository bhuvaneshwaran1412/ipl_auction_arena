import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { runMigrations } from '../src/db/migrate.js';
import { pool, query } from '../src/db/pool.js';
import { roomManager } from '../src/engine/roomManager.js';
import { calculateTradeSettlement, validateTrade } from '../src/engine/auctionRules.js';

before(async () => {
  await runMigrations();
});

after(async () => {
  await pool.end();
});

async function setupRoom() {

  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const cskSession = `test-csk-${suffix}`;
  const srhSession = `test-srh-${suffix}`;
  const miSession = `test-mi-${suffix}`;

  const created = await roomManager.createRoom({
    type: 'private',
    sessionId: cskSession,
    username: 'CskOwner'
  });
  const code = created.room.code;

  await roomManager.joinRoom({ roomCode: code, sessionId: srhSession, username: 'SrhOwner' });
  await roomManager.joinRoom({ roomCode: code, sessionId: miSession, username: 'MiOwner' });

  await roomManager.selectTeam({ roomCode: code, sessionId: cskSession, teamCode: 'CSK' });
  await roomManager.selectTeam({ roomCode: code, sessionId: srhSession, teamCode: 'SRH' });
  await roomManager.selectTeam({ roomCode: code, sessionId: miSession, teamCode: 'MI' });

  const state = await roomManager.getRoomState(code);
  const roomId = state.room.id;

  // Allow isolated trade scenarios without requiring 18 squad players first
  await query(
    `UPDATE rooms SET status = 'live', settings = '{"bidTimerSec":10,"minSquad":0,"maxSquad":25,"lateJoin":true}'::jsonb WHERE id = $1`,
    [roomId]
  );

  // Pull real domestic + overseas players from the room
  const domRes = await query(
    `SELECT rp.player_id, p.name, p.is_overseas
     FROM room_players rp JOIN players p ON p.id = rp.player_id
     WHERE rp.room_id = $1 AND p.is_overseas = FALSE
     ORDER BY rp.id ASC LIMIT 8`,
    [roomId]
  );
  const osRes = await query(
    `SELECT rp.player_id, p.name, p.is_overseas
     FROM room_players rp JOIN players p ON p.id = rp.player_id
     WHERE rp.room_id = $1 AND p.is_overseas = TRUE
     ORDER BY rp.id ASC LIMIT 10`,
    [roomId]
  );

  const [pGill, pKohli, pRohit, pA, pB, pC, pD, pSpare] = domRes.rows.map((r) => r.player_id);
  const osIds = osRes.rows.map((r) => r.player_id);

  // CSK buys Gill for ₹33 Cr (3300L), Spare for ₹2 Cr (200L) -> remaining = 8500L (₹85 Cr)
  await query(
    `UPDATE room_players SET status = 'sold', team_code = 'CSK', sold_price = 3300 WHERE room_id = $1 AND player_id = $2`,
    [roomId, pGill]
  );
  await query(
    `UPDATE room_players SET status = 'sold', team_code = 'CSK', sold_price = 200 WHERE room_id = $1 AND player_id = $2`,
    [roomId, pSpare]
  );
  await query(
    `UPDATE room_teams SET remaining_purse = 8500, spent_purse = 3500 WHERE room_id = $1 AND team_code = 'CSK'`,
    [roomId]
  );

  // SRH buys Kohli for ₹2.3 Cr (230L) -> remaining = 11770L (₹117.7 Cr)
  await query(
    `UPDATE room_players SET status = 'sold', team_code = 'SRH', sold_price = 230 WHERE room_id = $1 AND player_id = $2`,
    [roomId, pKohli]
  );
  await query(
    `UPDATE room_teams SET remaining_purse = 11770, spent_purse = 230 WHERE room_id = $1 AND team_code = 'SRH'`,
    [roomId]
  );

  // MI buys Rohit for ₹5 Cr (500L) -> remaining = 11500L (₹115 Cr)
  await query(
    `UPDATE room_players SET status = 'sold', team_code = 'MI', sold_price = 500 WHERE room_id = $1 AND player_id = $2`,
    [roomId, pRohit]
  );
  await query(
    `UPDATE room_teams SET remaining_purse = 11500, spent_purse = 500 WHERE room_id = $1 AND team_code = 'MI'`,
    [roomId]
  );

  return {
    code,
    roomId,
    cskSession,
    srhSession,
    miSession,
    pGill,
    pKohli,
    pRohit,
    pA,
    pB,
    pC,
    pD,
    pSpare,
    osIds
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

test('Scenario 1 & 6: Player-for-player swap keeps purses unchanged (0 diff) + reverse trade', async () => {
  const ctx = await setupRoom();
  try {
    // 1. Player for player: SRH proposes Kohli (230L) for Gill (3300L) with 0 cash; CSK accepts
    await roomManager.proposeTrade({
      roomCode: ctx.code,
      sessionId: ctx.srhSession,
      targetTeam: 'CSK',
      offerPlayerIds: [ctx.pKohli],
      offerCash: 0,
      requestPlayerIds: [ctx.pGill],
      requestCash: 0
    });
    let tradesRes = await query("SELECT id FROM trades WHERE room_id = $1 AND status = 'pending'", [ctx.roomId]);
    await roomManager.respondTrade({
      roomCode: ctx.code,
      sessionId: ctx.cskSession,
      tradeId: tradesRes.rows[0].id,
      action: 'accept'
    });

    // No money moves automatically on player-for-player swaps; bought prices stay attached to players
    let purses = await getPurses(ctx.roomId);
    assert.equal(purses.CSK.remaining_purse, 8500);
    assert.equal(purses.SRH.remaining_purse, 11770);
    assert.equal((await getOwner(ctx.roomId, ctx.pGill)).team_code, 'SRH');
    assert.equal((await getOwner(ctx.roomId, ctx.pGill)).sold_price, 3300);
    assert.equal((await getOwner(ctx.roomId, ctx.pKohli)).team_code, 'CSK');
    assert.equal((await getOwner(ctx.roomId, ctx.pKohli)).sold_price, 230);

    // 6. Reverse trade: SRH proposes Gill back for Kohli; CSK accepts
    await roomManager.proposeTrade({
      roomCode: ctx.code,
      sessionId: ctx.srhSession,
      targetTeam: 'CSK',
      offerPlayerIds: [ctx.pGill],
      offerCash: 0,
      requestPlayerIds: [ctx.pKohli],
      requestCash: 0
    });
    tradesRes = await query("SELECT id FROM trades WHERE room_id = $1 AND status = 'pending'", [ctx.roomId]);
    await roomManager.respondTrade({
      roomCode: ctx.code,
      sessionId: ctx.cskSession,
      tradeId: tradesRes.rows[0].id,
      action: 'accept'
    });

    purses = await getPurses(ctx.roomId);
    assert.equal(purses.CSK.remaining_purse, 8500);
    assert.equal(purses.SRH.remaining_purse, 11770);
    assert.equal((await getOwner(ctx.roomId, ctx.pGill)).team_code, 'CSK');
    assert.equal((await getOwner(ctx.roomId, ctx.pKohli)).team_code, 'SRH');
  } finally {
    await roomManager.deleteRoom(ctx.code);
  }
});

test('Scenario 2 & 3: Optional user cash moves cleanly in either direction, and All-Cash buyout strictly transfers bought price', async () => {
  const ctx = await setupRoom();
  try {
    // 2. Player + Cash for Player: CSK gives Gill + 200L cash for SRH's Kohli
    await roomManager.proposeTrade({
      roomCode: ctx.code,
      sessionId: ctx.cskSession,
      targetTeam: 'SRH',
      offerPlayerIds: [ctx.pGill],
      offerCash: 200,
      requestPlayerIds: [ctx.pKohli],
      requestCash: 0
    });
    let pending = await query("SELECT id FROM trades WHERE room_id = $1 AND status = 'pending'", [ctx.roomId]);
    await roomManager.respondTrade({
      roomCode: ctx.code,
      sessionId: ctx.srhSession,
      tradeId: pending.rows[0].id,
      action: 'accept'
    });

    // Only user cash moves: CSK 8500 - 200 = 8300; SRH 11770 + 200 = 11970
    let purses = await getPurses(ctx.roomId);
    assert.equal(purses.CSK.remaining_purse, 8300);
    assert.equal(purses.SRH.remaining_purse, 11970);

    // 3. Player for Player + Cash: SRH gives Gill back for CSK's Kohli + 500L cash
    await roomManager.proposeTrade({
      roomCode: ctx.code,
      sessionId: ctx.srhSession,
      targetTeam: 'CSK',
      offerPlayerIds: [ctx.pGill],
      offerCash: 0,
      requestPlayerIds: [ctx.pKohli],
      requestCash: 500
    });
    pending = await query("SELECT id FROM trades WHERE room_id = $1 AND status = 'pending'", [ctx.roomId]);
    await roomManager.respondTrade({
      roomCode: ctx.code,
      sessionId: ctx.cskSession,
      tradeId: pending.rows[0].id,
      action: 'accept'
    });

    // CSK: 8300 - 500 = 7800; SRH: 11970 + 500 = 12470
    purses = await getPurses(ctx.roomId);
    assert.equal(purses.CSK.remaining_purse, 7800);
    assert.equal(purses.SRH.remaining_purse, 12470);

    // All-Cash buyout: MI wants CSK's Gill (bought for 3300L) with 0 players offered
    await roomManager.proposeTrade({
      roomCode: ctx.code,
      sessionId: ctx.miSession,
      targetTeam: 'CSK',
      offerPlayerIds: [],
      offerCash: 0,
      requestPlayerIds: [ctx.pGill],
      requestCash: 0
    });
    pending = await query("SELECT id FROM trades WHERE room_id = $1 AND status = 'pending'", [ctx.roomId]);
    await roomManager.respondTrade({
      roomCode: ctx.code,
      sessionId: ctx.cskSession,
      tradeId: pending.rows[0].id,
      action: 'accept'
    });

    // Strictly bought price (3300L): MI pays 3300 (11500 -> 8200), CSK receives 3300 (7800 -> 11100)
    purses = await getPurses(ctx.roomId);
    assert.equal(purses.MI.remaining_purse, 8200);
    assert.equal(purses.CSK.remaining_purse, 11100);
    assert.equal((await getOwner(ctx.roomId, ctx.pGill)).team_code, 'MI');

    // Custom cash on 1-sided buyout is rejected
    await assert.rejects(
      () =>
        roomManager.proposeTrade({
          roomCode: ctx.code,
          sessionId: ctx.cskSession,
          targetTeam: 'MI',
          offerPlayerIds: [],
          offerCash: 100,
          requestPlayerIds: [ctx.pRohit],
          requestCash: 0
        }),
      /strictly use the traded player/i
    );
  } finally {
    await roomManager.deleteRoom(ctx.code);
  }
});

test('Scenario 4 & 5: Multiple players for multiple players (+ optional cash only)', async () => {
  const multiNoCash = calculateTradeSettlement({
    offeredPlayers: [{ sold_price: 2000 }, { sold_price: 1000 }],
    requestedPlayers: [{ sold_price: 1500 }, { sold_price: 500 }],
    offerCash: 0,
    requestCash: 0
  });
  assert.equal(multiNoCash.proposerNetDelta, 0);
  assert.equal(multiNoCash.targetNetDelta, 0);

  const multiWithCash = calculateTradeSettlement({
    offeredPlayers: [{ sold_price: 2000 }, { sold_price: 1000 }],
    requestedPlayers: [{ sold_price: 1500 }, { sold_price: 500 }],
    offerCash: 300,
    requestCash: 0
  });
  assert.equal(multiWithCash.proposerNetDelta, -300);
  assert.equal(multiWithCash.targetNetDelta, 300);

  // End-to-end DB execution of 2-for-2 + cash
  const ctx = await setupRoom();
  try {
    await query(
      `UPDATE room_players SET status = 'sold', team_code = 'CSK', sold_price = 1000 WHERE room_id = $1 AND player_id = ANY($2::int[])`,
      [ctx.roomId, [ctx.pA, ctx.pB]]
    );
    await query(
      `UPDATE room_players SET status = 'sold', team_code = 'SRH', sold_price = 750 WHERE room_id = $1 AND player_id = ANY($2::int[])`,
      [ctx.roomId, [ctx.pC, ctx.pD]]
    );
    await roomManager.proposeTrade({
      roomCode: ctx.code,
      sessionId: ctx.cskSession,
      targetTeam: 'SRH',
      offerPlayerIds: [ctx.pA, ctx.pB],
      offerCash: 300,
      requestPlayerIds: [ctx.pC, ctx.pD],
      requestCash: 0
    });
    const pending = await query("SELECT id FROM trades WHERE room_id = $1 AND status = 'pending'", [ctx.roomId]);
    await roomManager.respondTrade({
      roomCode: ctx.code,
      sessionId: ctx.srhSession,
      tradeId: pending.rows[0].id,
      action: 'accept'
    });
    // Only 300L cash moves: CSK 8500 - 300 = 8200, SRH 11770 + 300 = 12070
    const purses = await getPurses(ctx.roomId);
    assert.equal(purses.CSK.remaining_purse, 8200);
    assert.equal(purses.SRH.remaining_purse, 12070);
  } finally {
    await roomManager.deleteRoom(ctx.code);
  }
});

test('Scenario 7 & 8: 3+ hops across CSK -> SRH -> MI -> CSK preserve original player bought price & allow post-auction trading', async () => {
  const ctx = await setupRoom();
  try {
    // Hop 1 (during live): CSK gives Gill (3300) for SRH Kohli (230)
    await roomManager.proposeTrade({
      roomCode: ctx.code,
      sessionId: ctx.cskSession,
      targetTeam: 'SRH',
      offerPlayerIds: [ctx.pGill],
      requestPlayerIds: [ctx.pKohli]
    });
    let pending = await query("SELECT id FROM trades WHERE room_id = $1 AND status = 'pending'", [ctx.roomId]);
    await roomManager.respondTrade({ roomCode: ctx.code, sessionId: ctx.srhSession, tradeId: pending.rows[0].id, action: 'accept' });

    // Host clicks End Auction -> room enters 10-minute 'results' period
    await roomManager.endAuction({ roomCode: ctx.code, sessionId: ctx.cskSession });
    const afterEndState = await roomManager.getRoomState(ctx.code);
    assert.equal(afterEndState.room.status, 'results');

    // Hop 2 (after auction completion!): SRH trades Gill to MI for Rohit
    await roomManager.proposeTrade({
      roomCode: ctx.code,
      sessionId: ctx.srhSession,
      targetTeam: 'MI',
      offerPlayerIds: [ctx.pGill],
      requestPlayerIds: [ctx.pRohit]
    });
    pending = await query("SELECT id FROM trades WHERE room_id = $1 AND status = 'pending'", [ctx.roomId]);
    await roomManager.respondTrade({ roomCode: ctx.code, sessionId: ctx.miSession, tradeId: pending.rows[0].id, action: 'accept' });

    // Hop 3 (after auction completion!): MI trades Gill back to CSK for Kohli
    await roomManager.proposeTrade({
      roomCode: ctx.code,
      sessionId: ctx.miSession,
      targetTeam: 'CSK',
      offerPlayerIds: [ctx.pGill],
      requestPlayerIds: [ctx.pKohli]
    });
    pending = await query("SELECT id FROM trades WHERE room_id = $1 AND status = 'pending'", [ctx.roomId]);
    await roomManager.respondTrade({ roomCode: ctx.code, sessionId: ctx.cskSession, tradeId: pending.rows[0].id, action: 'accept' });

    // Purses unchanged across zero-cash swaps, original price preserved on Gill (3300)
    const purses = await getPurses(ctx.roomId);
    assert.equal(purses.CSK.remaining_purse, 8500);
    assert.equal(purses.SRH.remaining_purse, 11770);
    assert.equal(purses.MI.remaining_purse, 11500);
    assert.equal((await getOwner(ctx.roomId, ctx.pGill)).team_code, 'CSK');
    assert.equal((await getOwner(ctx.roomId, ctx.pGill)).sold_price, 3300);

    // Check trade_transactions snapshots exist
    const txRes = await query('SELECT * FROM trade_transactions WHERE room_id = $1', [ctx.roomId]);
    assert.equal(txRes.rows.length, 3);
    assert.equal(txRes.rows[1].offer_players[0].original_price, 3300);
  } finally {
    await roomManager.deleteRoom(ctx.code);
  }
});

test('Scenarios 9, 10, 11: Insufficient purse (all-cash & cash diff), Overseas limit (>8), and Squad size limit validation', async () => {
  const ctx = await setupRoom();
  try {
    // 9. Insufficient purse on all-cash buyout: lower SRH purse to 1000L so it cannot buy Gill (3300L)
    await query("UPDATE room_teams SET remaining_purse = 1000 WHERE room_id = $1 AND team_code = 'SRH'", [ctx.roomId]);
    await assert.rejects(
      () =>
        roomManager.proposeTrade({
          roomCode: ctx.code,
          sessionId: ctx.srhSession,
          targetTeam: 'CSK',
          offerPlayerIds: [],
          requestPlayerIds: [ctx.pGill]
        }),
      /enough purse/i
    );
    await query("UPDATE room_teams SET remaining_purse = 11770 WHERE room_id = $1 AND team_code = 'SRH'", [ctx.roomId]);

    // 10. Overseas limit (>8): Give CSK 8 OS players and MI 1 OS player, swap CSK domestic for MI OS -> blocked
    const cskEightOs = ctx.osIds.slice(0, 8);
    const miOneOs = ctx.osIds[8];
    await query(
      `UPDATE room_players SET status = 'sold', team_code = 'CSK', sold_price = 200 WHERE room_id = $1 AND player_id = ANY($2::int[])`,
      [ctx.roomId, cskEightOs]
    );
    await query(
      `UPDATE room_players SET status = 'sold', team_code = 'MI', sold_price = 200 WHERE room_id = $1 AND player_id = $2`,
      [ctx.roomId, miOneOs]
    );
    await assert.rejects(
      () =>
        roomManager.proposeTrade({
          roomCode: ctx.code,
          sessionId: ctx.cskSession,
          targetTeam: 'MI',
          offerPlayerIds: [ctx.pGill],
          requestPlayerIds: [miOneOs]
        }),
      /overseas/i
    );

    // 11. Squad size limit violation: set maxSquad = 2, SRH has 1 player, CSK has 10; wait test maxSquad=2 with MI (2) + CSK -> actually test pure validateTrade maxSquad=2
    const maxCheck = validateTrade({
      room: { status: 'live', settings: { minSquad: 0, maxSquad: 2 } },
      proposerTeam: { team_code: 'CSK', remaining_purse: 5000 },
      targetTeam: { team_code: 'SRH', remaining_purse: 5000 },
      proposerSquad: [
        { player_id: 1, is_overseas: false, sold_price: 200 },
        { player_id: 2, is_overseas: false, sold_price: 200 }
      ],
      targetSquad: [
        { player_id: 3, is_overseas: false, sold_price: 200 },
        { player_id: 4, is_overseas: false, sold_price: 200 }
      ],
      offerPlayerIds: [1],
      offerCash: 0,
      requestPlayerIds: [3, 4],
      requestCash: 0
    });
    assert.equal(maxCheck.valid, false);
    assert.match(maxCheck.reason, /maximum squad size/i);
  } finally {
    await roomManager.deleteRoom(ctx.code);
  }
});

test('Scenarios 12, 13, 14, 15: Reject, Counteroffer, Concurrent Duplicate Acceptance, and Overlapping Pending Trade Guard', async () => {
  const ctx = await setupRoom();
  try {
    // Propose Trade #1: SRH offers Kohli (230L) for CSK Gill (3300L)
    await roomManager.proposeTrade({
      roomCode: ctx.code,
      sessionId: ctx.srhSession,
      targetTeam: 'CSK',
      offerPlayerIds: [ctx.pKohli],
      requestPlayerIds: [ctx.pGill]
    });
    const t1Res = await query("SELECT id FROM trades WHERE room_id = $1 AND status = 'pending'", [ctx.roomId]);
    const t1Id = t1Res.rows[0].id;

    // 15. Cannot propose another trade involving Gill while Trade #1 is pending
    await assert.rejects(
      () =>
        roomManager.proposeTrade({
          roomCode: ctx.code,
          sessionId: ctx.miSession,
          targetTeam: 'CSK',
          offerPlayerIds: [ctx.pRohit],
          requestPlayerIds: [ctx.pGill]
        }),
      /already part of another pending trade/i
    );

    // 13. CSK sends a counteroffer to SRH (+200L cash requested from SRH? Actually CSK gives Gill for Kohli + 200L)
    await roomManager.proposeTrade({
      roomCode: ctx.code,
      sessionId: ctx.cskSession,
      targetTeam: 'SRH',
      offerPlayerIds: [ctx.pGill],
      offerCash: 0,
      requestPlayerIds: [ctx.pKohli],
      requestCash: 200,
      parentTradeId: t1Id
    });
    const origRow = await query('SELECT status FROM trades WHERE id = $1', [t1Id]);
    assert.equal(origRow.rows[0].status, 'countered');

    const counterRes = await query("SELECT id FROM trades WHERE room_id = $1 AND status = 'pending'", [ctx.roomId]);
    const counterId = counterRes.rows[0].id;

    // 14. Concurrent / duplicate acceptance race: only 1 succeeds
    const results = await Promise.allSettled([
      roomManager.respondTrade({ roomCode: ctx.code, sessionId: ctx.srhSession, tradeId: counterId, action: 'accept' }),
      roomManager.respondTrade({ roomCode: ctx.code, sessionId: ctx.srhSession, tradeId: counterId, action: 'accept' })
    ]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(results.filter((r) => r.status === 'rejected').length, 1);

    // Cash settles strictly by user cash: CSK 8500 + 200 = 8700L; SRH 11770 - 200 = 11570L
    const purses = await getPurses(ctx.roomId);
    assert.equal(purses.CSK.remaining_purse, 8700);
    assert.equal(purses.SRH.remaining_purse, 11570);

    // Exactly 1 trade_transactions row
    const txRes = await query('SELECT * FROM trade_transactions WHERE room_id = $1', [ctx.roomId]);
    assert.equal(txRes.rows.length, 1);

    // 12. Reject trade test: MI proposes Rohit for CSK Spare; CSK rejects -> no purse change
    await roomManager.proposeTrade({
      roomCode: ctx.code,
      sessionId: ctx.miSession,
      targetTeam: 'CSK',
      offerPlayerIds: [ctx.pRohit],
      requestPlayerIds: [ctx.pSpare]
    });
    const rejRes = await query("SELECT id FROM trades WHERE room_id = $1 AND status = 'pending'", [ctx.roomId]);
    await roomManager.respondTrade({
      roomCode: ctx.code,
      sessionId: ctx.cskSession,
      tradeId: rejRes.rows[0].id,
      action: 'reject'
    });
    const afterRej = await getPurses(ctx.roomId);
    assert.equal(afterRej.CSK.remaining_purse, 8700);
    assert.equal(afterRej.MI.remaining_purse, 11500);
    assert.equal((await getOwner(ctx.roomId, ctx.pRohit)).team_code, 'MI');
  } finally {
    await roomManager.deleteRoom(ctx.code);
  }
});

test('Phase 1: getRoomState returns consistent Purse Left, Net Spent (120 Cr - Left), and Squad Player Value across auction & trades', async () => {
  const ctx = await setupRoom();
  try {
    await query(
      `UPDATE room_players SET status = 'active' WHERE room_id = $1 AND player_id = $2`,
      [ctx.roomId, ctx.osIds[0]]
    );
    await query(
      `UPDATE rooms SET current_player_id = $1, current_bid = 1000, highest_bidder_team_code = 'CSK', status = 'live' WHERE id = $2`,
      [ctx.osIds[0], ctx.roomId]
    );
    await roomManager.resolveCurrentPlayer(ctx.code);

    let st = await roomManager.getRoomState(ctx.code);
    let csk = st.teams.find((t) => t.team_code === 'CSK');
    let srh = st.teams.find((t) => t.team_code === 'SRH');

    assert.equal(csk.remaining_purse, 7500);
    assert.equal(csk.netSpent, 4500);
    assert.equal(csk.spent_purse, 4500);
    assert.equal(csk.squadValue, 4500);
    assert.equal(csk.squadCount, 3);
    assert.equal(csk.overseasCount, 1);

    await roomManager.proposeTrade({
      roomCode: ctx.code,
      sessionId: ctx.cskSession,
      targetTeam: 'SRH',
      offerPlayerIds: [ctx.pGill],
      offerCash: 500,
      requestPlayerIds: [ctx.pKohli]
    });
    const pend = await query("SELECT id FROM trades WHERE room_id = $1 AND status = 'pending'", [ctx.roomId]);
    await roomManager.respondTrade({ roomCode: ctx.code, sessionId: ctx.srhSession, tradeId: pend.rows[0].id, action: 'accept' });

    st = await roomManager.getRoomState(ctx.code);
    csk = st.teams.find((t) => t.team_code === 'CSK');
    srh = st.teams.find((t) => t.team_code === 'SRH');

    // Only 500L cash moves from CSK -> SRH
    assert.equal(csk.remaining_purse, 7000);
    assert.equal(csk.netSpent, 5000);
    assert.equal(csk.spent_purse, 5000);
    assert.equal(csk.squadValue, 1430);
    assert.equal(csk.overseasCount, 1);

    assert.equal(srh.remaining_purse, 12270);
    assert.equal(srh.netSpent, -270);
    assert.equal(srh.spent_purse, -270);
    assert.equal(srh.squadValue, 3300);
  } finally {
    await roomManager.deleteRoom(ctx.code);
  }
});
