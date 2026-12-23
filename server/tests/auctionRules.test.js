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

  // Valid jump hike (+5 Cr = 500L -> 700L total)
  const hikeRes = validateBid({
    room: baseRoom,
    team: { team_code: 'RCB', remaining_purse: 12000 },
    squadPlayers: [],
    currentPlayer: { base_price: 200, is_overseas: false },
    bidAmount: 700
  });
  assert.equal(hikeRes.valid, true);
});

test('validateTrade allows all-cash player buys and blocks empty cash-only gifts', () => {
  const room = { status: 'live', settings: { minSquad: 18, maxSquad: 25 } };

  // Pure no-player cash gift blocked
  const noPlayers = validateTrade({
    room,
    proposerTeam: { team_code: 'CSK', remaining_purse: 5000 },
    targetTeam: { team_code: 'MI', remaining_purse: 5000 },
    proposerSquad: [{ player_id: 1, is_overseas: false }],
    targetSquad: [{ player_id: 2, is_overseas: false }],
    offerPlayerIds: [],
    offerCash: 100,
    requestPlayerIds: [],
    requestCash: 0
  });
  assert.equal(noPlayers.valid, false);

  // All-cash player purchase allowed (CSK pays 5Cr for MI's player 2)
  const allCashBuy = validateTrade({
    room,
    proposerTeam: { team_code: 'CSK', remaining_purse: 5000 },
    targetTeam: { team_code: 'MI', remaining_purse: 5000 },
    proposerSquad: [{ player_id: 1, is_overseas: false }],
    targetSquad: [{ player_id: 2, is_overseas: false }],
    offerPlayerIds: [],
    offerCash: 500,
    requestPlayerIds: [2],
    requestCash: 0
  });
  assert.equal(allCashBuy.valid, true);

  // Player + Cash swap allowed (Rohit 5Cr + 3Cr cash for Kohli 8Cr)
  const swapWithCash = validateTrade({
    room,
    proposerTeam: { team_code: 'CSK', remaining_purse: 5000 },
    targetTeam: { team_code: 'SRH', remaining_purse: 5000 },
    proposerSquad: [{ player_id: 1, is_overseas: false }],
    targetSquad: [{ player_id: 2, is_overseas: false }],
    offerPlayerIds: [1],
    offerCash: 300,
    requestPlayerIds: [2],
    requestCash: 0
  });
  assert.equal(swapWithCash.valid, true);
});
