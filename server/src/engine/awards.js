import { TEAM_MAP } from '../constants/teams.js';

function formatCrore(lakhs) {
  const cr = Number(lakhs || 0) / 100;
  return `₹${cr.toFixed(2).replace(/\.?0+$/, '')} Cr`;
}

/**
 * Pure deterministic award computation for an auction room.
 * Uses only original auction sales (never overwritten by later trades), bids, and end-of-auction purses.
 * Always skips any award lacking sufficient data and includes all tied winners.
 */
export function computeRoomAwards({ sales = [], bids = [], teamsAtEnd = [], minSquad = 18 }) {
  const awards = [];
  const saleByPlayerId = new Map(sales.map((s) => [s.player_id, s]));

  // 1. Best Bargain: sold players with score >= 6, highest score / price_in_cr
  const bargainCandidates = sales
    .filter((s) => Number(s.score) >= 6 && Number(s.sold_price) > 0 && s.buyer_team_code)
    .map((s) => {
      const priceCr = Number(s.sold_price) / 100;
      const ratio = Number(s.score) / priceCr;
      return { ...s, ratio };
    });

  if (bargainCandidates.length > 0) {
    const maxRatio = Math.max(...bargainCandidates.map((c) => c.ratio));
    const winners = bargainCandidates
      .filter((c) => Math.abs(c.ratio - maxRatio) < 1e-6)
      .map((c) => ({
        teamCode: c.buyer_team_code,
        city: TEAM_MAP[c.buyer_team_code]?.city || c.buyer_team_code,
        color: TEAM_MAP[c.buyer_team_code]?.color || '#22d3ee',
        textColor: TEAM_MAP[c.buyer_team_code]?.textColor || '#000',
        playerName: c.name,
        metric: `${c.ratio.toFixed(2)} pts/Cr (Score ${c.score} at ${formatCrore(c.sold_price)})`
      }));

    awards.push({
      id: 'best_bargain',
      title: 'Best Bargain',
      subtitle: 'Highest score per Crore (Score 6+)',
      winners
    });
  }

  // 2. Biggest Overpay: tiers with 2+ sales, max (sold_price - tier_avg) > 0
  const byTier = new Map();
  for (const s of sales) {
    if (!s.tier || Number(s.sold_price) <= 0 || !s.buyer_team_code) continue;
    if (!byTier.has(s.tier)) byTier.set(s.tier, []);
    byTier.get(s.tier).push(s);
  }

  const overpayCandidates = [];
  for (const [tier, list] of byTier.entries()) {
    if (list.length < 2) continue;
    const avg = list.reduce((sum, x) => sum + Number(x.sold_price), 0) / list.length;
    for (const s of list) {
      const diff = Number(s.sold_price) - avg;
      if (diff > 0) {
        overpayCandidates.push({ ...s, tier, avg, diff });
      }
    }
  }

  if (overpayCandidates.length > 0) {
    const maxDiff = Math.max(...overpayCandidates.map((c) => c.diff));
    const winners = overpayCandidates
      .filter((c) => Math.abs(c.diff - maxDiff) < 1e-6)
      .map((c) => ({
        teamCode: c.buyer_team_code,
        city: TEAM_MAP[c.buyer_team_code]?.city || c.buyer_team_code,
        color: TEAM_MAP[c.buyer_team_code]?.color || '#22d3ee',
        textColor: TEAM_MAP[c.buyer_team_code]?.textColor || '#000',
        playerName: c.name,
        metric: `+${formatCrore(c.diff)} above ${c.tier} avg (${formatCrore(c.sold_price)} vs ${formatCrore(c.avg)})`
      }));

    awards.push({
      id: 'biggest_overpay',
      title: 'Biggest Overpay',
      subtitle: 'Furthest above tier average (2+ sales)',
      winners
    });
  }

  // 3. Purse Saver: most purse left when auction ends among occupied teams reaching minSquad
  const eligibleTeams = teamsAtEnd.filter(
    (t) => t.owner_session_id && Number(t.squadCount) >= Number(minSquad)
  );
  if (eligibleTeams.length > 0) {
    const maxPurse = Math.max(...eligibleTeams.map((t) => Number(t.remaining_purse)));
    const winners = eligibleTeams
      .filter((t) => Number(t.remaining_purse) === maxPurse)
      .map((t) => ({
        teamCode: t.team_code,
        city: TEAM_MAP[t.team_code]?.city || t.team_code,
        color: TEAM_MAP[t.team_code]?.color || '#22d3ee',
        textColor: TEAM_MAP[t.team_code]?.textColor || '#000',
        playerName: `${t.squadCount} Players`,
        metric: `${formatCrore(t.remaining_purse)} left`
      }));

    awards.push({
      id: 'purse_saver',
      title: 'Purse Saver',
      subtitle: `Most purse left with min ${minSquad}+ squad`,
      winners
    });
  }

  // 4. Most Stubborn Bidder: team with the most bids on a single player
  if (bids.length > 0) {
    const teamPlayerCounts = new Map();
    for (const b of bids) {
      const key = `${b.team_code}:${b.player_id}`;
      const cur = teamPlayerCounts.get(key) || { team_code: b.team_code, player_id: b.player_id, player_name: b.player_name, count: 0 };
      cur.count++;
      teamPlayerCounts.set(key, cur);
    }
    const countsArr = [...teamPlayerCounts.values()];
    const maxTeamBids = Math.max(...countsArr.map((x) => x.count));
    if (maxTeamBids > 0) {
      const winners = countsArr
        .filter((x) => x.count === maxTeamBids)
        .map((x) => ({
          teamCode: x.team_code,
          city: TEAM_MAP[x.team_code]?.city || x.team_code,
          color: TEAM_MAP[x.team_code]?.color || '#22d3ee',
          textColor: TEAM_MAP[x.team_code]?.textColor || '#000',
          playerName: x.player_name || saleByPlayerId.get(x.player_id)?.name || `Player #${x.player_id}`,
          metric: `${x.count} ${x.count === 1 ? 'bid' : 'bids'}`
        }));

      awards.push({
        id: 'most_stubborn_bidder',
        title: 'Most Stubborn Bidder',
        subtitle: 'Most bids by one team on one player',
        winners
      });
    }

    // 5. Bidding War: player with most total bids
    const playerCounts = new Map();
    for (const b of bids) {
      const cur = playerCounts.get(b.player_id) || { player_id: b.player_id, player_name: b.player_name, count: 0 };
      cur.count++;
      playerCounts.set(b.player_id, cur);
    }
    const warArr = [...playerCounts.values()];
    const maxWarBids = Math.max(...warArr.map((x) => x.count));
    if (maxWarBids > 0) {
      const winners = warArr
        .filter((x) => x.count === maxWarBids)
        .map((x) => {
          const sale = saleByPlayerId.get(x.player_id);
          const buyerCode = sale?.buyer_team_code || null;
          return {
            teamCode: buyerCode || 'NONE',
            city: buyerCode ? TEAM_MAP[buyerCode]?.city : 'Unsold',
            color: buyerCode ? TEAM_MAP[buyerCode]?.color : '#64748b',
            textColor: buyerCode ? TEAM_MAP[buyerCode]?.textColor : '#ffffff',
            playerName: x.player_name || sale?.name || `Player #${x.player_id}`,
            metric: `${x.count} total ${x.count === 1 ? 'bid' : 'bids'}${sale ? ` · ${formatCrore(sale.sold_price)}` : ''}`
          };
        });

      awards.push({
        id: 'bidding_war',
        title: 'Bidding War',
        subtitle: 'Player with the most total bids',
        winners
      });
    }
  }

  return awards;
}
