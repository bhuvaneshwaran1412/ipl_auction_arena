import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getBidIncrement,
  getNextBidAmount,
  validateBid,
  validateTrade
} from '../src/engine/auctionRules.js';

test('getBidIncrement follows fixed IPL rules', () => {
  assert.equal(getBidIncrement(200), 25);
  assert.equal(getBidIncrement(150), 15);
  assert.equal(getBidIncrement(100), 15);
  assert.equal(getBidIncrement(50), 10);
  assert.equal(getBidIncrement(30), 10);
});

test('getNextBidAmount handles opening vs subsequent bids', () => {
  assert.equal(getNextBidAmount(200, 0, null), 200);
  assert.equal(getNextBidAmount(200, 200, 'CSK'), 225);
  assert.equal(getNextBidAmount(100, 115, 'MI'), 130);
});

test('validateBid supports jump hikes and enforces overseas/reserve limits', () => {
  const baseRoom = {
    status: 'live',
    current_bid: 200,
    highest_bidder_team_code: 'MI',
    auction_phase: 'normal',
    settings: { minSquad: 18, maxSquad: 25 }
  };

  // Overseas limit (8)
  const fullOverseasSquad = Array.from({ length: 8 }, () => ({ is_overseas: true }));
  const osRes = validateBid({
    room: baseRoom,
    team: { team_code: 'CSK', remaining_purse: 10000 },
    squadPlayers: fullOverseasSquad,
    currentPlayer: { base_price: 200, is_overseas: true },
    bidAmount: 225
  });
  assert.equal(osRes.valid, false);
  assert.match(osRes.reason, /Overseas/i);

  // Min-squad reserve check: 0 players, minSquad 18 -> must reserve 17 * 30 = 510L
  const reserveRes = validateBid({
    room: baseRoom,
    team: { team_code: 'RCB', remaining_purse: 600 },
    squadPlayers: [],
    currentPlayer: { base_price: 200, is_overseas: false },
    bidAmount: 225
  });
  assert.equal(reserveRes.valid, false);
  assert.match(reserveRes.reason, /reserve/i);

  // Valid jump hike (+3 Cr = 300L -> 500L total)
  const hikeRes = validateBid({
    room: baseRoom,
    team: { team_code: 'RCB', remaining_purse: 12000 },
    squadPlayers: [],
    currentPlayer: { base_price: 200, is_overseas: false },
    bidAmount: 500
  });
  assert.equal(hikeRes.valid, true);

  // Max player cap enforced on validateBid
  const cappedRes = validateBid({
    room: { ...baseRoom, settings: { minSquad: 18, maxSquad: 25, maxPlayerPrice: 2500 } },
    team: { team_code: 'RCB', remaining_purse: 12000 },
    squadPlayers: [],
    currentPlayer: { base_price: 200, is_overseas: false },
    bidAmount: 2600
  });
  assert.equal(cappedRes.valid, false);
  assert.match(cappedRes.reason, /max player cap/i);
});

test('validateTrade allows post-auction results trading, enforces player exchange on both sides, and checks limits', () => {
  const liveRoom = { status: 'live', settings: { minSquad: 18, maxSquad: 25 } };
  const resultsRoom = {
    status: 'results',
    cleanup_at: new Date(Date.now() + 5 * 60_000).toISOString(),
    settings: { minSquad: 0, maxSquad: 25, maxPlayerPrice: 2500 }
  };

  // Pure no-player cash gift blocked
  const noPlayers = validateTrade({
    room: liveRoom,
    proposerTeam: { team_code: 'CSK', remaining_purse: 5000 },
    targetTeam: { team_code: 'MI', remaining_purse: 5000 },
    proposerSquad: [{ player_id: 1, is_overseas: false, sold_price: 500 }],
    targetSquad: [{ player_id: 2, is_overseas: false, sold_price: 500 }],
    offerPlayerIds: [],
    offerCash: 100,
    requestPlayerIds: [],
    requestCash: 0
  });
  assert.equal(noPlayers.valid, false);

  // Cash-only one-sided buy blocked (cash must accompany a player exchange)
  const oneSidedBuy = validateTrade({
    room: liveRoom,
    proposerTeam: { team_code: 'CSK', remaining_purse: 5000 },
    targetTeam: { team_code: 'MI', remaining_purse: 5000 },
    proposerSquad: [{ player_id: 1, is_overseas: false, sold_price: 500 }],
    targetSquad: [{ player_id: 2, is_overseas: false, sold_price: 500 }],
    offerPlayerIds: [],
    offerCash: 500,
    requestPlayerIds: [2],
    requestCash: 0
  });
  assert.equal(oneSidedBuy.valid, false);

  // Player + Cash swap allowed during results window (Gill 33Cr + 2Cr cash for Kohli 2.3Cr)
  const postAuctionSwap = validateTrade({
    room: resultsRoom,
    proposerTeam: { team_code: 'CSK', remaining_purse: 8500 },
    targetTeam: { team_code: 'SRH', remaining_purse: 11770 },
    proposerSquad: [{ player_id: 1, is_overseas: false, sold_price: 3300 }],
    targetSquad: [{ player_id: 2, is_overseas: false, sold_price: 230 }],
    offerPlayerIds: [1],
    offerCash: 200,
    requestPlayerIds: [2],
    requestCash: 0
  });
  assert.equal(postAuctionSwap.valid, true);
  assert.equal(postAuctionSwap.settlement.proposerNetDelta, 2870);
  assert.equal(postAuctionSwap.settlement.targetNetDelta, -2870);
});
