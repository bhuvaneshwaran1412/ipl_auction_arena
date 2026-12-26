export const TIER_POINTS = {
  Elite: 10,
  Star: 8,
  Good: 6,
  Useful: 4,
  Filler: 2
};

export const BOWLING_ROLES = new Set(['All-Rounder', 'Spinner', 'Fast Bowler']);
export const MAX_XI_SIZE = 11;
export const MAX_XI_OVERSEAS = 4;
export const MISSING_SLOT_PENALTY = 5;

function compareCandidates(a, b) {
  if (b.points !== a.points) return b.points - a.points;
  if (Number(b.sold_price || 0) !== Number(a.sold_price || 0)) {
    return Number(b.sold_price || 0) - Number(a.sold_price || 0);
  }
  return String(a.name || '').localeCompare(String(b.name || ''));
}

function prefixSums(list) {
  const pref = [0];
  for (let i = 0; i < list.length; i++) {
    pref.push(pref[i] + list[i].points);
  }
  return pref;
}

/**
 * Picks the optimal Best XI for a single team given:
 * - Tier points: Elite 10, Star 8, Good 6, Useful 4, Filler 2
 * - Requirements: 1 WK, 5 bowling options (All-Rounder / Spinner / Fast Bowler), max 4 overseas, max 11 total
 * - Penalty: -5 per missing WK (0 or 1) and -5 per missing bowling option (0..5)
 */
export function selectTeamBestXI(squad = []) {
  const missingDataPlayers = [];
  const enriched = squad.map((p) => {
    const pts = TIER_POINTS[p.tier];
    const hasMissingTier = pts === undefined;
    const hasMissingRole = !p.role;
    if (hasMissingTier || hasMissingRole) {
      missingDataPlayers.push({
        player_id: p.player_id,
        name: p.name,
        missingTier: hasMissingTier,
        missingRole: hasMissingRole
      });
    }
    return {
      player_id: p.player_id,
      name: p.name,
      role: p.role,
      tier: p.tier || null,
      points: pts ?? 0,
      is_overseas: Boolean(p.is_overseas),
      sold_price: Number(p.sold_price || 0)
    };
  });

  const wkInd = enriched.filter((p) => p.role === 'Wicket-Keeper' && !p.is_overseas).sort(compareCandidates);
  const wkOs = enriched.filter((p) => p.role === 'Wicket-Keeper' && p.is_overseas).sort(compareCandidates);
  const bowlInd = enriched.filter((p) => BOWLING_ROLES.has(p.role) && !p.is_overseas).sort(compareCandidates);
  const bowlOs = enriched.filter((p) => BOWLING_ROLES.has(p.role) && p.is_overseas).sort(compareCandidates);
  const batInd = enriched
    .filter((p) => p.role !== 'Wicket-Keeper' && !BOWLING_ROLES.has(p.role) && !p.is_overseas)
    .sort(compareCandidates);
  const batOs = enriched
    .filter((p) => p.role !== 'Wicket-Keeper' && !BOWLING_ROLES.has(p.role) && p.is_overseas)
    .sort(compareCandidates);

  const pWkInd = prefixSums(wkInd);
  const pWkOs = prefixSums(wkOs);
  const pBowlInd = prefixSums(bowlInd);
  const pBowlOs = prefixSums(bowlOs);
  const pBatInd = prefixSums(batInd);
  const pBatOs = prefixSums(batOs);

  let best = null;

  const maxK = (arr, limit) => Math.min(arr.length, limit);

  for (let wOs = 0; wOs <= maxK(wkOs, MAX_XI_OVERSEAS); wOs++) {
    for (let wInd = 0; wInd <= maxK(wkInd, MAX_XI_SIZE - wOs); wInd++) {
      const remAfterWk = MAX_XI_SIZE - wOs - wInd;
      const remOsAfterWk = MAX_XI_OVERSEAS - wOs;

      for (let bOs = 0; bOs <= maxK(bowlOs, Math.min(remOsAfterWk, remAfterWk)); bOs++) {
        for (let bInd = 0; bInd <= maxK(bowlInd, remAfterWk - bOs); bInd++) {
          const remAfterBowl = remAfterWk - bOs - bInd;
          const remOsAfterBowl = remOsAfterWk - bOs;

          for (let fOs = 0; fOs <= maxK(batOs, Math.min(remOsAfterBowl, remAfterBowl)); fOs++) {
            const fInd = maxK(batInd, remAfterBowl - fOs);
            const totalPlayers = wOs + wInd + bOs + bInd + fOs + fInd;
            const totalWk = wOs + wInd;
            const totalBowl = bOs + bInd;
            const missingWK = Math.max(0, 1 - totalWk);
            const missingBowl = Math.max(0, 5 - totalBowl);
            const penalty = (missingWK + missingBowl) * MISSING_SLOT_PENALTY;
            const baseScore =
              pWkOs[wOs] +
              pWkInd[wInd] +
              pBowlOs[bOs] +
              pBowlInd[bInd] +
              pBatOs[fOs] +
              pBatInd[fInd];
            const finalScore = baseScore - penalty;
            const overseasCount = wOs + bOs + fOs;

            const isBetter =
              !best ||
              finalScore > best.finalScore ||
              (finalScore === best.finalScore && totalPlayers > best.totalPlayers) ||
              (finalScore === best.finalScore &&
                totalPlayers === best.totalPlayers &&
                overseasCount < best.overseasCount);

            if (isBetter) {
              best = {
                counts: { wOs, wInd, bOs, bInd, fOs, fInd },
                totalPlayers,
                overseasCount,
                missingWK,
                missingBowl,
                penalty,
                baseScore,
                finalScore
              };
            }
          }
        }
      }
    }
  }

  const c = best ? best.counts : { wOs: 0, wInd: 0, bOs: 0, bInd: 0, fOs: 0, fInd: 0 };
  const xi = [
    ...wkOs.slice(0, c.wOs),
    ...wkInd.slice(0, c.wInd),
    ...bowlOs.slice(0, c.bOs),
    ...bowlInd.slice(0, c.bInd),
    ...batOs.slice(0, c.fOs),
    ...batInd.slice(0, c.fInd)
  ].sort(compareCandidates);

  const penalties = [];
  if ((best?.missingWK ?? 1) > 0) {
    penalties.push({ label: 'Missing Wicketkeeper', count: best.missingWK, points: best.missingWK * MISSING_SLOT_PENALTY });
  }
  if ((best?.missingBowl ?? 5) > 0) {
    penalties.push({
      label: `Missing Bowling Option${best.missingBowl > 1 ? 's' : ''}`,
      count: best.missingBowl,
      points: best.missingBowl * MISSING_SLOT_PENALTY
    });
  }

  return {
    xi,
    baseScore: best?.baseScore ?? 0,
    penalty: best?.penalty ?? (6 * MISSING_SLOT_PENALTY),
    score: best?.finalScore ?? -(6 * MISSING_SLOT_PENALTY),
    overseasCount: best?.overseasCount ?? 0,
    missingWK: best?.missingWK ?? 1,
    missingBowl: best?.missingBowl ?? 5,
    penalties,
    missingDataPlayers
  };
}

/**
 * Computes ranked Best XI Leaderboard across active/participating teams.
 * Ties broken by remaining purse (DESC), then squad count (DESC).
 */
export function computeBestXILeaderboard(teams = []) {
  const activeTeams = teams.filter((t) => Boolean(t.owner_session_id) || Number(t.squadCount || 0) > 0);
  const allMissing = [];

  const entries = activeTeams.map((team) => {
    const res = selectTeamBestXI(team.squad || []);
    for (const mp of res.missingDataPlayers) {
      allMissing.push({ teamCode: team.team_code, city: team.city, ...mp });
    }
    return {
      team_code: team.team_code,
      city: team.city,
      color: team.color,
      textColor: team.textColor,
      ownerUsername: team.ownerUsername || null,
      remaining_purse: Number(team.remaining_purse || 0),
      squadCount: Number(team.squadCount || (team.squad || []).length),
      score: res.score,
      baseScore: res.baseScore,
      penalty: res.penalty,
      overseasCount: res.overseasCount,
      missingWK: res.missingWK,
      missingBowl: res.missingBowl,
      penalties: res.penalties,
      xi: res.xi
    };
  });

  entries.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.remaining_purse !== a.remaining_purse) return b.remaining_purse - a.remaining_purse;
    if (b.baseScore !== a.baseScore) return b.baseScore - a.baseScore;
    return b.squadCount - a.squadCount;
  });

  const ranked = entries.map((e, idx) => ({
    rank: idx + 1,
    ...e
  }));

  return {
    entries: ranked,
    missingDataPlayers: allMissing
  };
}
