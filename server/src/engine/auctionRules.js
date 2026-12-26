import { AUCTION_CONSTANTS } from '../constants/teams.js';

/**
 * Fixed automatic bid increment based on player's base price (in Lakhs).
 * - >= 200L (₹2 Cr+): +25L
 * - 100L to < 200L (₹1 Cr to < ₹2 Cr): +15L
 * - 30L to < 100L (₹30 L to < ₹1 Cr): +10L
 */
export function getBidIncrement(basePriceLakhs) {
  if (basePriceLakhs >= 200) return 25;
  if (basePriceLakhs >= 100) return 15;
  return 10;
}

export function getNextBidAmount(basePriceLakhs, currentBidLakhs, highestBidderTeamCode) {
  if (!highestBidderTeamCode || currentBidLakhs === 0) {
    return basePriceLakhs;
  }
  return currentBidLakhs + getBidIncrement(basePriceLakhs);
}

/**
 * Minimum purse a team must keep in reserve to afford remaining required minimum squad slots
 * at the ₹30L minimum base price.
 */
export function getRequiredReserve(projectedSquadSize, minSquadSize) {
  const remainingSlots = Math.max(0, minSquadSize - projectedSquadSize);
  return remainingSlots * AUCTION_CONSTANTS.MIN_BASE_PRICE_LAKHS;
}

/**
 * Authoritative server-side bid validation.
 * Supports standard auto-increment bids as well as higher jump/hike bids (+1Cr, +5Cr, +10Cr, +15Cr).
 */
export function validateBid({
  room,
  team,
  squadPlayers,
  currentPlayer,
  bidAmount
}) {
  if (room.status !== 'live') {
    return { valid: false, reason: 'Auction is not currently live.' };
  }
  if (!currentPlayer) {
    return { valid: false, reason: 'No active player on the block.' };
  }
  if (room.highest_bidder_team_code === team.team_code) {
    return { valid: false, reason: 'Your team already holds the highest bid.' };
  }
  if (!Number.isInteger(bidAmount) || bidAmount <= 0) {
    return { valid: false, reason: 'Bid amount must be a valid whole number.' };
  }

  const minExpectedBid = getNextBidAmount(
    currentPlayer.base_price,
    room.current_bid,
    room.highest_bidder_team_code
  );
  if (bidAmount < minExpectedBid) {
    return { valid: false, reason: `Bid must be at least ₹${minExpectedBid} L.` };
  }

  const settings = room.settings || {};
  const maxPlayerPrice = Number(settings.maxPlayerPrice || 0);
  if (maxPlayerPrice > 0 && bidAmount > maxPlayerPrice) {
    return {
      valid: false,
      reason: `Bid cannot exceed max player cap (₹${maxPlayerPrice / 100} Cr).`
    };
  }
  const minSquad = settings.minSquad ?? AUCTION_CONSTANTS.DEFAULT_MIN_SQUAD;
  const maxSquad = settings.maxSquad ?? AUCTION_CONSTANTS.DEFAULT_MAX_SQUAD;
  const max15CrPlayers =
    settings.max15CrPlayers === undefined ? 3 : Number(settings.max15CrPlayers || 0);
  const max20CrPlayers =
    settings.max20CrPlayers === undefined ? 1 : Number(settings.max20CrPlayers || 0);

  if (bidAmount >= 2000 && max20CrPlayers > 0) {
    const count20 = squadPlayers.filter((p) => Number(p.sold_price || 0) >= 2000).length;
    if (count20 >= max20CrPlayers) {
      return {
        valid: false,
        reason: `Limit reached: max ${max20CrPlayers} player(s) at ₹20 Cr+ per team.`
      };
    }
  }

  if (bidAmount >= 1500 && max15CrPlayers > 0) {
    const count15 = squadPlayers.filter((p) => Number(p.sold_price || 0) >= 1500).length;
    if (count15 >= max15CrPlayers) {
      return {
        valid: false,
        reason: `Limit reached: max ${max15CrPlayers} player(s) at ₹15 Cr+ per team.`
      };
    }
  }

  if (room.auction_phase === 'min_squad_completion' && squadPlayers.length >= minSquad) {
    return { valid: false, reason: 'Your team has already reached the minimum squad size.' };
  }

  if (squadPlayers.length >= maxSquad) {
    return { valid: false, reason: `Maximum squad size (${maxSquad}) reached.` };
  }

  const overseasCount = squadPlayers.filter((p) => p.is_overseas).length;
  if (currentPlayer.is_overseas && overseasCount >= AUCTION_CONSTANTS.MAX_OVERSEAS) {
    return { valid: false, reason: `Overseas player limit (${AUCTION_CONSTANTS.MAX_OVERSEAS}) reached.` };
  }

  if (team.remaining_purse < bidAmount) {
    return { valid: false, reason: 'Insufficient purse balance for this bid.' };
  }

  const reserveNeeded = getRequiredReserve(squadPlayers.length + 1, minSquad);
  if (team.remaining_purse - bidAmount < reserveNeeded) {
    return {
      valid: false,
      reason: `Cannot bid: must reserve ₹${reserveNeeded} L to complete the minimum ${minSquad}-player squad.`
    };
  }

  return { valid: true };
}

/**
 * Symmetric player-price settlement + agreed cash calculation.
 * Each player carries their original auction sold_price:
 * - Giving a player refunds their sold_price to the giver's purse.
 * - Receiving a player deducts their sold_price from the receiver's purse.
 * - Agreed offerCash moves from proposer -> target; requestCash moves target -> proposer.
 * Proposer vs target identity never biases player-price accounting.
 */
export function calculateTradeSettlement({
  offeredPlayers = [],
  requestedPlayers = [],
  offerCash = 0,
  requestCash = 0
}) {
  const offeredPlayersPrice = offeredPlayers.reduce((sum, p) => sum + Number(p.sold_price || 0), 0);
  const requestedPlayersPrice = requestedPlayers.reduce((sum, p) => sum + Number(p.sold_price || 0), 0);
  const oCash = Number(offerCash || 0);
  const rCash = Number(requestCash || 0);

  // All-cash buyout when only one side includes player(s): strict bought-price settlement only.
  if (offeredPlayers.length === 0 && requestedPlayers.length > 0) {
    return {
      mode: 'all_cash_buy',
      offeredPlayersPrice: 0,
      requestedPlayersPrice,
      proposerNetDelta: -requestedPlayersPrice,
      targetNetDelta: requestedPlayersPrice
    };
  }
  if (offeredPlayers.length > 0 && requestedPlayers.length === 0) {
    return {
      mode: 'all_cash_sale',
      offeredPlayersPrice,
      requestedPlayersPrice: 0,
      proposerNetDelta: offeredPlayersPrice,
      targetNetDelta: -offeredPlayersPrice
    };
  }

  // Player-for-player (or multi-player) swap: NO player-price difference moves automatically.
  // Only optional user-chosen cash moves between teams.
  const proposerNetDelta = rCash - oCash;
  const targetNetDelta = oCash - rCash;

  return {
    mode: 'player_swap',
    offeredPlayersPrice,
    requestedPlayersPrice,
    proposerNetDelta,
    targetNetDelta
  };
}

/**
 * Authoritative server-side trade validation.
 * Supports:
 * 1) Player-for-player swaps (1-to-1 or multi-player) with NO automatic auction-price diff; optional cash in one direction.
 * 2) All-cash buyouts (player(s) on one side only) strictly at the traded player(s) original auction bought price.
 */
export function validateTrade({
  room,
  proposerTeam,
  targetTeam,
  proposerSquad,
  targetSquad,
  offerPlayerIds,
  offerCash,
  requestPlayerIds,
  requestCash
}) {
  if (!room) {
    return { valid: false, reason: 'Room not found.' };
  }
  if (room.cleanup_at && new Date(room.cleanup_at).getTime() <= Date.now()) {
    return { valid: false, reason: 'This room has expired.' };
  }
  if (!proposerTeam || !targetTeam) {
    return { valid: false, reason: 'Both trading teams must exist in this room.' };
  }
  if (proposerTeam.team_code === targetTeam.team_code) {
    return { valid: false, reason: 'Cannot trade with your own team.' };
  }
  if (offerCash < 0 || requestCash < 0 || !Number.isInteger(offerCash) || !Number.isInteger(requestCash)) {
    return { valid: false, reason: 'Cash amounts must be non-negative whole numbers (in Lakhs).' };
  }
  if (offerCash > 0 && requestCash > 0) {
    return { valid: false, reason: 'Additional cash can only be paid in one direction per trade.' };
  }
  if (offerPlayerIds.length === 0 && requestPlayerIds.length === 0) {
    return {
      valid: false,
      reason: 'Select at least one player to trade (pure cash transfers without any player are not allowed).'
    };
  }
  const isOneSidedAllCash =
    (offerPlayerIds.length === 0 && requestPlayerIds.length > 0) ||
    (offerPlayerIds.length > 0 && requestPlayerIds.length === 0);
  if (isOneSidedAllCash && (offerCash > 0 || requestCash > 0)) {
    return {
      valid: false,
      reason: 'All-cash trades strictly use the traded player(s) bought price with no extra custom cash.'
    };
  }

  const offerSet = new Set(offerPlayerIds);
  const requestSet = new Set(requestPlayerIds);
  if (offerSet.size !== offerPlayerIds.length || requestSet.size !== requestPlayerIds.length) {
    return { valid: false, reason: 'Duplicate players cannot appear in the same trade.' };
  }
  for (const pid of offerSet) {
    if (requestSet.has(pid)) {
      return { valid: false, reason: 'The same player cannot appear on both sides of a trade.' };
    }
  }

  const proposerIds = new Set(proposerSquad.map((p) => p.player_id));
  const targetIds = new Set(targetSquad.map((p) => p.player_id));

  for (const pid of offerPlayerIds) {
    if (!proposerIds.has(pid)) {
      return { valid: false, reason: 'One or more offered players do not belong to the proposing team.' };
    }
  }
  for (const pid of requestPlayerIds) {
    if (!targetIds.has(pid)) {
      return { valid: false, reason: 'One or more requested players do not belong to the target team.' };
    }
  }

  const offeredPlayers = proposerSquad.filter((p) => offerPlayerIds.includes(p.player_id));
  const requestedPlayers = targetSquad.filter((p) => requestPlayerIds.includes(p.player_id));

  const settlement = calculateTradeSettlement({
    offeredPlayers,
    requestedPlayers,
    offerCash,
    requestCash
  });

  const proposerNewPurse = proposerTeam.remaining_purse + settlement.proposerNetDelta;
  const targetNewPurse = targetTeam.remaining_purse + settlement.targetNetDelta;

  if (proposerNewPurse < 0) {
    return { valid: false, reason: `${proposerTeam.team_code} does not have enough purse for this trade settlement.` };
  }
  if (targetNewPurse < 0) {
    return { valid: false, reason: `${targetTeam.team_code} does not have enough purse for this trade settlement.` };
  }

  const settings = room.settings || {};
  const minSquad = settings.minSquad ?? AUCTION_CONSTANTS.DEFAULT_MIN_SQUAD;
  const maxSquad = settings.maxSquad ?? AUCTION_CONSTANTS.DEFAULT_MAX_SQUAD;

  const proposerNewSize = proposerSquad.length - offeredPlayers.length + requestedPlayers.length;
  const targetNewSize = targetSquad.length - requestedPlayers.length + offeredPlayers.length;

  if (proposerNewSize > maxSquad || targetNewSize > maxSquad) {
    return { valid: false, reason: `Trade would exceed maximum squad size (${maxSquad}).` };
  }

  const proposerReserve = getRequiredReserve(proposerNewSize, minSquad);
  const targetReserve = getRequiredReserve(targetNewSize, minSquad);

  if (proposerNewPurse < proposerReserve) {
    return { valid: false, reason: `${proposerTeam.team_code} must reserve ₹${proposerReserve} L for minimum squad completion.` };
  }
  if (targetNewPurse < targetReserve) {
    return { valid: false, reason: `${targetTeam.team_code} must reserve ₹${targetReserve} L for minimum squad completion.` };
  }

  const proposerNewOverseas =
    proposerSquad.filter((p) => p.is_overseas).length -
    offeredPlayers.filter((p) => p.is_overseas).length +
    requestedPlayers.filter((p) => p.is_overseas).length;

  const targetNewOverseas =
    targetSquad.filter((p) => p.is_overseas).length -
    requestedPlayers.filter((p) => p.is_overseas).length +
    offeredPlayers.filter((p) => p.is_overseas).length;

  if (proposerNewOverseas > AUCTION_CONSTANTS.MAX_OVERSEAS) {
    return { valid: false, reason: `${proposerTeam.team_code} would exceed the ${AUCTION_CONSTANTS.MAX_OVERSEAS} overseas player limit.` };
  }
  if (targetNewOverseas > AUCTION_CONSTANTS.MAX_OVERSEAS) {
    return { valid: false, reason: `${targetTeam.team_code} would exceed the ${AUCTION_CONSTANTS.MAX_OVERSEAS} overseas player limit.` };
  }

  return { valid: true, settlement };
}
