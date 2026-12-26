import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBestXILeaderboard, selectTeamBestXI } from '../src/engine/leaderboard.js';

function makePlayer(id, { role = 'Batter', tier = 'Good', isOverseas = false, soldPrice = 200 } = {}) {
  return {
    player_id: id,
    name: `Player ${id}`,
    role,
    tier,
    is_overseas: isOverseas,
    sold_price: soldPrice
  };
}

test('selectTeamBestXI enforces 1 WK, 5 bowling options, max 4 overseas, and calculates penalties', () => {
  const squad = [
    makePlayer(1, { role: 'Wicket-Keeper', tier: 'Elite', isOverseas: false }),
    makePlayer(2, { role: 'Fast Bowler', tier: 'Elite', isOverseas: true }),
    makePlayer(3, { role: 'Spinner', tier: 'Star', isOverseas: true }),
    makePlayer(4, { role: 'All-Rounder', tier: 'Star', isOverseas: false }),
    makePlayer(5, { role: 'Fast Bowler', tier: 'Good', isOverseas: false }),
    makePlayer(6, { role: 'Spinner', tier: 'Good', isOverseas: false }),
    makePlayer(7, { role: 'Batter', tier: 'Elite', isOverseas: true }),
    makePlayer(8, { role: 'Batter', tier: 'Star', isOverseas: true }),
    makePlayer(9, { role: 'Batter', tier: 'Star', isOverseas: true }), // 5th OS: must be excluded
    makePlayer(10, { role: 'Batter', tier: 'Good', isOverseas: false }),
    makePlayer(11, { role: 'Batter', tier: 'Good', isOverseas: false }),
    makePlayer(12, { role: 'Batter', tier: 'Useful', isOverseas: false })
  ];

  const res = selectTeamBestXI(squad);
  assert.equal(res.xi.length, 11);
  assert.ok(res.overseasCount <= 4);
  assert.equal(res.missingWK, 0);
  assert.equal(res.missingBowl, 0);
  assert.equal(res.penalty, 0);
  // Excluded player 9 (5th OS Star = 8) in favor of player 12 (Indian Useful = 4)
  assert.equal(res.xi.some((p) => p.player_id === 12), true);
  assert.equal(res.xi.some((p) => p.player_id === 9), false);
});

test('selectTeamBestXI subtracts 5 per missing WK or bowling option', () => {
  const squad = [
    makePlayer(1, { role: 'Batter', tier: 'Elite', isOverseas: false }), // 10
    makePlayer(2, { role: 'Fast Bowler', tier: 'Star', isOverseas: false }), // 8
    makePlayer(3, { role: 'Spinner', tier: 'Good', isOverseas: false }) // 6
  ];
  // Base score = 24. Missing 1 WK (5) + Missing 3 bowling options (15) = penalty 20 -> score = 4
  const res = selectTeamBestXI(squad);
  assert.equal(res.baseScore, 24);
  assert.equal(res.missingWK, 1);
  assert.equal(res.missingBowl, 3);
  assert.equal(res.penalty, 20);
  assert.equal(res.score, 4);
});

test('computeBestXILeaderboard ranks by score desc and breaks ties by remaining purse desc', () => {
  const full11 = (prefix) => [
    makePlayer(prefix + 1, { role: 'Wicket-Keeper', tier: 'Good' }),
    makePlayer(prefix + 2, { role: 'Fast Bowler', tier: 'Good' }),
    makePlayer(prefix + 3, { role: 'Fast Bowler', tier: 'Good' }),
    makePlayer(prefix + 4, { role: 'Spinner', tier: 'Good' }),
    makePlayer(prefix + 5, { role: 'All-Rounder', tier: 'Good' }),
    makePlayer(prefix + 6, { role: 'All-Rounder', tier: 'Good' }),
    makePlayer(prefix + 7, { role: 'Batter', tier: 'Good' }),
    makePlayer(prefix + 8, { role: 'Batter', tier: 'Good' }),
    makePlayer(prefix + 9, { role: 'Batter', tier: 'Good' }),
    makePlayer(prefix + 10, { role: 'Batter', tier: 'Good' }),
    makePlayer(prefix + 11, { role: 'Batter', tier: 'Good' })
  ];

  const teams = [
    {
      team_code: 'CSK',
      city: 'Chennai',
      color: '#FACC15',
      textColor: '#000',
      owner_session_id: 's1',
      remaining_purse: 500,
      squadCount: 11,
      squad: full11(100)
    },
    {
      team_code: 'MI',
      city: 'Mumbai',
      color: '#2563EB',
      textColor: '#fff',
      owner_session_id: 's2',
      remaining_purse: 1200,
      squadCount: 11,
      squad: full11(200)
    }
  ];

  const lb = computeBestXILeaderboard(teams);
  assert.equal(lb.entries.length, 2);
  assert.equal(lb.entries[0].team_code, 'MI');
  assert.equal(lb.entries[0].rank, 1);
  assert.equal(lb.entries[1].team_code, 'CSK');
  assert.equal(lb.entries[1].rank, 2);
});
