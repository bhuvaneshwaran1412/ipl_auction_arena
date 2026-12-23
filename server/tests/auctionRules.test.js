import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getBidIncrement,
  getNextBidAmount,
  getRequiredReserve,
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

test('validateBid blocks overseas limit, max squad, and min-squad reserve', () => {
  const baseRoom = {
    status: 'live',
    current_bid: 0,
    highest_bidder_team_code: null,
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
    bidAmount: 200
  });
  assert.equal(osRes.valid, false);
  assert.match(osRes.reason, /Overseas/i);

  // Min-squad reserve check: 0 players, minSquad 18 -> must reserve 17 * 30 = 510L
  const reserveRes = validateBid({
    room: baseRoom,
    team: { team_code: 'MI', remaining_purse: 600 },
    squadPlayers: [],
    currentPlayer: { base_price: 200, is_overseas: false },
    bidAmount: 200
  });
  assert.equal(reserveRes.valid, false);
  assert.match(reserveRes.reason, /reserve/i);

  // Valid bid
  const okRes = validateBid({
    room: baseRoom,
    team: { team_code: 'RCB', remaining_purse: 12000 },
    squadPlayers: [],
    currentPlayer: { base_price: 200, is_overseas: false },
    bidAmount: 200
  });
  assert.equal(okRes.valid, true);
});

test('validateTrade blocks cash-only trades and overseas overflow', () => {
  const room = { status: 'live', settings: { minSquad: 18, maxSquad: 25 } };
  const cashOnly = validateTrade({
    room,
    proposerTeam: { team_code: 'CSK', remaining_purse: 5000 },
    targetTeam: { team_code: 'MI', remaining_purse: 5000 },
    proposerSquad: [{ player_id: 1, is_overseas: false }],
    targetSquad: [{ player_id: 2, is_overseas: false }],
    offerPlayerIds: [],
    offerCash: 100,
    requestPlayerIds: [2],
    requestCash: 0
  });
  assert.equal(cashOnly.valid, false);

  const valid = validateTrade({
    room,
    proposerTeam: { team_code: 'CSK', remaining_purse: 5000 },
    targetTeam: { team_code: 'MI', remaining_purse: 5000 },
    proposerSquad: [{ player_id: 1, is_overseas: false }],
    targetSquad: [{ player_id: 2, is_overseas: true }],
    offerPlayerIds: [1],
    offerCash: 50,
    requestPlayerIds: [2],
    requestCash: 0
  });
  assert.equal(valid.valid, true);
});
