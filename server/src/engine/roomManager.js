import { customAlphabet } from 'nanoid';
import { randomInt, randomUUID } from 'crypto';
import { pool, query, withTransaction } from '../db/pool.js';
import { AUCTION_CONSTANTS, TEAM_MAP, TEAMS } from '../constants/teams.js';
import { computeRoomAwards } from './awards.js';
import { computeBestXILeaderboard } from './leaderboard.js';
import { getPlayerStatsById } from './playerStats.js';
import {
  calculateTradeSettlement,
  getNextBidAmount,
  getRequiredReserve,
  validateBid,
  validateTrade
} from './auctionRules.js';

const generateRoomCode = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 6);

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function formatLakhs(lakhs) {
  if (lakhs >= 100) {
    const cr = lakhs / 100;
    return `₹${Number.isInteger(cr) ? cr : cr.toFixed(2).replace(/\.?0+$/, '')} Cr`;
  }
  return `₹${lakhs} L`;
}

class RoomManager {
  constructor() {
    this.io = null;
    this.locks = new Map();            // roomCode -> Promise chain
    this.auctionTimers = new Map();    // roomCode -> Timeout
    this.countdownTimers = new Map();  // roomCode -> Timeout
    this.hostTransferTimers = new Map(); // roomCode -> Timeout
    this.cleanupTimers = new Map();    // roomCode -> Timeout
    this.idleWaitingTimers = new Map(); // roomCode -> Timeout
    this.idleSweepInterval = null;
    this.pausedRemainingMs = new Map(); // roomCode -> number
    this.hikeCooldownUntil = new Map(); // roomCode -> epoch ms
  }

  getHikeCooldownState(roomCode) {
    const code = roomCode.toUpperCase();
    const until = this.hikeCooldownUntil.get(code) || 0;
    const remMs = Math.max(0, until - Date.now());
    if (remMs <= 0) {
      this.hikeCooldownUntil.delete(code);
      return { hikeCooldownEndsAt: null, hikeCooldownMs: 0 };
    }
    return {
      hikeCooldownEndsAt: new Date(until).toISOString(),
      hikeCooldownMs: remMs
    };
  }

  setIO(io) {
    this.io = io;
  }

  async withRoomLock(roomCode, fn) {
    const prev = this.locks.get(roomCode) || Promise.resolve();
    let release;
    const next = new Promise((resolve) => {
      release = resolve;
    });
    const tail = prev.then(() => next);
    this.locks.set(roomCode, tail);
    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (this.locks.get(roomCode) === tail) {
        this.locks.delete(roomCode);
      }
    }
  }

  clearTimer(map, roomCode) {
    const t = map.get(roomCode);
    if (t) {
      clearTimeout(t);
      map.delete(roomCode);
    }
  }

  clearAllTimers(roomCode) {
    this.clearTimer(this.auctionTimers, roomCode);
    this.clearTimer(this.countdownTimers, roomCode);
    this.clearTimer(this.hostTransferTimers, roomCode);
    this.clearTimer(this.cleanupTimers, roomCode);
    this.clearTimer(this.idleWaitingTimers, roomCode);
    this.pausedRemainingMs.delete(roomCode);
  }

  scheduleIdleWaitingCleanup(roomCode, delayMs = AUCTION_CONSTANTS.IDLE_WAITING_ROOM_MS) {
    const code = roomCode.toUpperCase();
    this.clearTimer(this.idleWaitingTimers, code);
    const waitMs = Math.max(500, delayMs);
    const timer = setTimeout(() => {
      this._deleteIfIdleUnstarted(code).catch((e) => console.error('Idle waiting room cleanup error:', e));
    }, waitMs);
    timer.unref?.();
    this.idleWaitingTimers.set(code, timer);
  }

  async touchWaitingRoom(roomCode, roomId) {
    const code = roomCode.toUpperCase();
    if (roomId) {
      await query(
        "UPDATE rooms SET last_activity_at = NOW() WHERE id = $1 AND status IN ('waiting', 'countdown')",
        [roomId]
      );
    }
    this.scheduleIdleWaitingCleanup(code, AUCTION_CONSTANTS.IDLE_WAITING_ROOM_MS);
  }

  async _deleteIfIdleUnstarted(roomCode) {
    const code = roomCode.toUpperCase();
    await this.withRoomLock(code, async () => {
      const room = await this.getRoomByCode(code);
      if (!room) return;
      if (room.status !== 'waiting' && room.status !== 'countdown') {
        this.clearTimer(this.idleWaitingTimers, code);
        return;
      }
      const lastActiveMs = new Date(room.last_activity_at || room.created_at).getTime();
      const idleMs = Date.now() - lastActiveMs;
      if (idleMs >= AUCTION_CONSTANTS.IDLE_WAITING_ROOM_MS - 1000) {
        await this.deleteRoom(code);
      } else {
        this.scheduleIdleWaitingCleanup(code, AUCTION_CONSTANTS.IDLE_WAITING_ROOM_MS - idleMs);
      }
    });
  }

  async sweepIdleWaitingRooms() {
    const cutoff = new Date(Date.now() - AUCTION_CONSTANTS.IDLE_WAITING_ROOM_MS);
    const res = await query(
      `SELECT code FROM rooms
       WHERE status IN ('waiting', 'countdown')
         AND COALESCE(last_activity_at, created_at) <= $1`,
      [cutoff]
    );
    for (const row of res.rows) {
      await this._deleteIfIdleUnstarted(row.code).catch((e) => console.error('Sweep idle room error:', e));
    }
  }

  async addSystemMessage(roomId, message, client = pool) {
    await client.query(
      `INSERT INTO chat_messages (room_id, sender_name, is_system, message)
       VALUES ($1, 'System', TRUE, $2)`,
      [roomId, message]
    );
  }

  async getRoomByCode(roomCode) {
    const res = await query('SELECT * FROM rooms WHERE code = $1', [roomCode.toUpperCase()]);
    return res.rows[0] || null;
  }

  async getPublicRooms() {
    await this.sweepIdleWaitingRooms();
    const res = await query(`
      SELECT
        r.id, r.code, r.status, r.created_at, r.settings,
        (SELECT COUNT(*) FROM room_teams rt WHERE rt.room_id = r.id AND rt.owner_session_id IS NOT NULL)::int AS occupied_teams,
        (SELECT COALESCE(ARRAY_AGG(rt.team_code), '{}') FROM room_teams rt WHERE rt.room_id = r.id AND rt.owner_session_id IS NOT NULL) AS occupied_team_codes,
        (SELECT COUNT(*) FROM participants p WHERE p.room_id = r.id AND p.is_online = TRUE)::int AS online_count,
        (SELECT COUNT(*) FROM participants p WHERE p.room_id = r.id AND p.is_online = TRUE AND p.team_code IS NULL)::int AS spectator_count
      FROM rooms r
      WHERE r.type = 'public' AND r.status != 'results'
      ORDER BY r.created_at DESC
    `);

    const waiting = [];
    const playing = [];
    for (const row of res.rows) {
      if (row.status === 'waiting' || row.status === 'countdown') {
        waiting.push(row);
      } else {
        playing.push(row);
      }
    }
    return { waiting, playing };
  }

  async getRoomState(roomCode) {
    const room = await this.getRoomByCode(roomCode);
    if (!room) return null;

    const [teamsRes, participantsRes, playersRes, tradesRes, chatRes] = await Promise.all([
      query('SELECT * FROM room_teams WHERE room_id = $1 ORDER BY id ASC', [room.id]),
      query('SELECT * FROM participants WHERE room_id = $1 ORDER BY joined_at ASC', [room.id]),
      query(`
        SELECT
          rp.id AS room_player_id, rp.player_id, rp.status, rp.team_code, rp.sold_price, rp.available_for_trade, rp.sold_at,
          p.name,
          COALESCE(rp.set_name, p.set_name) AS set_name,
          COALESCE(rp.set_order, p.set_order) AS set_order,
          COALESCE(rp.player_order, p.player_order) AS player_order,
          COALESCE(rp.is_accelerated, p.is_accelerated) AS is_accelerated,
          p.base_price, p.nationality, p.country_code, p.is_overseas, p.role, p.batting_hand, p.bowling_style, p.image_url,
          p.tier, p.score, p.stats_id
        FROM room_players rp
        JOIN players p ON p.id = rp.player_id
        WHERE rp.room_id = $1
        ORDER BY COALESCE(rp.set_order, p.set_order) ASC, COALESCE(rp.player_order, p.player_order) ASC
      `, [room.id]),
      query(
        `SELECT t.*,
                tt.offer_players, tt.request_players,
                tt.offered_players_price, tt.requested_players_price, tt.cash_direction,
                tt.proposer_net_delta, tt.target_net_delta,
                tt.proposer_purse_before, tt.proposer_purse_after,
                tt.target_purse_before, tt.target_purse_after
         FROM trades t
         LEFT JOIN trade_transactions tt ON tt.trade_id = t.id
         WHERE t.room_id = $1
         ORDER BY t.created_at DESC
         LIMIT 100`,
        [room.id]
      ),
      query('SELECT * FROM (SELECT * FROM chat_messages WHERE room_id = $1 ORDER BY created_at DESC, id DESC LIMIT 60) sub ORDER BY created_at ASC, id ASC', [room.id])
    ]);

    const playersByTeam = {};
    for (const t of TEAMS) playersByTeam[t.code] = [];

    let currentPlayer = null;
    const setsMap = new Map();

    for (const p of playersRes.rows) {
      if (p.player_id === room.current_player_id) {
        currentPlayer = p;
      }
      if (p.status === 'sold' && p.team_code && playersByTeam[p.team_code]) {
        playersByTeam[p.team_code].push(p);
      }
      if (!setsMap.has(p.set_name)) {
        setsMap.set(p.set_name, {
          name: p.set_name,
          order: p.set_order,
          isAccelerated: p.is_accelerated,
          total: 0,
          upcoming: 0,
          sold: 0,
          unsold: 0
        });
      }
      const s = setsMap.get(p.set_name);
      s.total++;
      if (p.status === 'upcoming') s.upcoming++;
      else if (p.status === 'sold') s.sold++;
      else if (p.status === 'unsold') s.unsold++;
    }

    const participantBySession = Object.fromEntries(
      participantsRes.rows.map((pt) => [pt.session_id, pt])
    );

    const teams = teamsRes.rows.map((rt) => {
      const squad = playersByTeam[rt.team_code] || [];
      const overseasCount = squad.filter((p) => p.is_overseas).length;
      const squadValue = squad.reduce((sum, p) => sum + Number(p.sold_price || 0), 0);
      const netSpent = AUCTION_CONSTANTS.STARTING_PURSE_LAKHS - Number(rt.remaining_purse || 0);
      const owner = rt.owner_session_id ? participantBySession[rt.owner_session_id] : null;
      return {
        ...rt,
        ...TEAM_MAP[rt.team_code],
        ownerUsername: owner?.username || null,
        ownerOnline: owner?.is_online ?? false,
        squadCount: squad.length,
        overseasCount,
        indianCount: squad.length - overseasCount,
        netSpent,
        squadValue,
        squad
      };
    });

    const enrichedCurrentPlayer = currentPlayer
      ? {
          ...currentPlayer,
          stats: getPlayerStatsById(currentPlayer.stats_id)
        }
      : null;

    const nextBidAmount = enrichedCurrentPlayer
      ? getNextBidAmount(enrichedCurrentPlayer.base_price, room.current_bid, room.highest_bidder_team_code)
      : 0;
    const { hikeCooldownEndsAt, hikeCooldownMs } = this.getHikeCooldownState(room.code);
    const leaderboard = room.status === 'results' ? computeBestXILeaderboard(teams) : null;

    return {
      room: {
        ...room,
        nextBidAmount,
        hikeCooldownEndsAt,
        hikeCooldownMs,
        serverNow: Date.now(),
        pausedRemainingMs: room.paused_remaining_ms ?? this.pausedRemainingMs.get(room.code) ?? null
      },
      teams,
      participants: participantsRes.rows,
      currentPlayer: enrichedCurrentPlayer,
      sets: Array.from(setsMap.values()),
      roomPlayers: playersRes.rows,
      trades: tradesRes.rows,
      chatMessages: chatRes.rows,
      leaderboard
    };
  }

  async broadcastState(roomCode) {
    if (!this.io) return;
    const state = await this.getRoomState(roomCode);
    if (state) {
      this.io.to(roomCode).emit('room:state', state);
    }
  }

  async createRoom({ type = 'public', sessionId, username }) {
    const cleanType = type === 'private' ? 'private' : 'public';
    const cleanName = (username || 'Player').trim().slice(0, 24) || 'Player';

    let code = generateRoomCode();
    // Ensure uniqueness
    for (let i = 0; i < 5; i++) {
      const existing = await this.getRoomByCode(code);
      if (!existing) break;
      code = generateRoomCode();
    }

    // Keep current set order (M1..XUSP1); shuffle ONLY players inside each set, and snapshot onto room_players
    const playersMetaRes = await query(
      'SELECT id, set_name, set_order, player_order, is_accelerated FROM players ORDER BY set_order ASC, player_order ASC'
    );
    const bySet = new Map();
    for (const p of playersMetaRes.rows) {
      if (!bySet.has(p.set_name)) bySet.set(p.set_name, []);
      bySet.get(p.set_name).push(p);
    }
    const orderedPlayerIds = [];
    const orderedPositions = [];
    const orderedSetNames = [];
    const orderedSetOrders = [];
    const orderedPlayerOrders = [];
    const orderedIsAccelerated = [];
    for (const [, list] of bySet.entries()) {
      const shuffled = shuffleArray(list);
      shuffled.forEach((p, idx) => {
        orderedPlayerIds.push(p.id);
        orderedPositions.push(idx + 1);
        orderedSetNames.push(p.set_name);
        orderedSetOrders.push(p.set_order);
        orderedPlayerOrders.push(p.player_order);
        orderedIsAccelerated.push(Boolean(p.is_accelerated));
      });
    }

    await withTransaction(async (client) => {
      const defaultSettings = {
        bidTimerSec: 10,
        minSquad: 18,
        maxSquad: 25,
        maxPlayerPrice: 0,
        max15CrPlayers: 3,
        max20CrPlayers: 1,
        lateJoin: true
      };
      const roomRes = await client.query(
        `INSERT INTO rooms (code, type, status, host_session_id, settings)
         VALUES ($1, $2, 'waiting', $3, $4) RETURNING *`,
        [code, cleanType, sessionId, JSON.stringify(defaultSettings)]
      );
      const room = roomRes.rows[0];

      for (const team of TEAMS) {
        await client.query(
          `INSERT INTO room_teams (room_id, team_code, remaining_purse, spent_purse)
           VALUES ($1, $2, $3, 0)`,
          [room.id, team.code, AUCTION_CONSTANTS.STARTING_PURSE_LAKHS]
        );
      }

      await client.query(
        `INSERT INTO participants (room_id, session_id, username, role, is_online)
         VALUES ($1, $2, $3, 'host', TRUE)`,
        [room.id, sessionId, cleanName]
      );

      if (orderedPlayerIds.length > 0) {
        await client.query(
          `INSERT INTO room_players (room_id, player_id, status, auction_order, set_name, set_order, player_order, is_accelerated)
           SELECT $1, pid, 'upcoming', pos, sname, sorder, porder, iacc
           FROM UNNEST($2::int[], $3::int[], $4::text[], $5::int[], $6::int[], $7::boolean[]) AS t(pid, pos, sname, sorder, porder, iacc)`,
          [room.id, orderedPlayerIds, orderedPositions, orderedSetNames, orderedSetOrders, orderedPlayerOrders, orderedIsAccelerated]
        );
      }

      // Phase 9: Delete chat messages older than 7 days only when a new room is created
      await client.query("DELETE FROM chat_messages WHERE created_at < NOW() - INTERVAL '7 days'");

      await this.addSystemMessage(room.id, `${cleanName} created the room.`, client);
    });

    this.scheduleIdleWaitingCleanup(code);
    return this.getRoomState(code);
  }

  async joinRoom({ roomCode, sessionId, deviceId = '', username }) {
    const code = roomCode.toUpperCase();
    const cleanName = (username || 'Player').trim().slice(0, 24) || 'Player';
    const cleanDeviceId = String(deviceId || '').trim().slice(0, 128);

    return this.withRoomLock(code, async () => {
      const room = await this.getRoomByCode(code);
      if (!room) {
        throw new Error('Room not found or has expired.');
      }

      const banRes = await query(
        `SELECT id FROM room_kicks
         WHERE room_id = $1
           AND (session_id = $2 OR ($3 <> '' AND device_id = $3))
         LIMIT 1`,
        [room.id, sessionId, cleanDeviceId]
      );
      if (banRes.rows.length > 0) {
        throw new Error('You were kicked from this room and cannot rejoin from this browser or device.');
      }

      // Cancel empty-room deletion timer if someone joins/reconnects
      this.clearTimer(this.cleanupTimers, code);
      if (room.status !== 'results' && room.cleanup_at) {
        await query('UPDATE rooms SET cleanup_at = NULL WHERE id = $1', [room.id]);
      }

      const existingRes = await query(
        'SELECT * FROM participants WHERE room_id = $1 AND session_id = $2',
        [room.id, sessionId]
      );
      const existing = existingRes.rows[0];

      if (existing) {
        await query(
          `UPDATE participants
           SET is_online = TRUE, disconnected_at = NULL, username = $1,
               device_id = COALESCE(NULLIF($2, ''), device_id)
           WHERE id = $3`,
          [cleanName, cleanDeviceId, existing.id]
        );

        // If original host reconnects, restore their main host status
        if (room.host_session_id === sessionId) {
          this.clearTimer(this.hostTransferTimers, code);
          await query("UPDATE participants SET role = 'host' WHERE id = $1", [existing.id]);
          if (room.temp_host_session_id) {
            await query('UPDATE rooms SET temp_host_session_id = NULL WHERE id = $1', [room.id]);
            await this.addSystemMessage(room.id, `Original host ${cleanName} reconnected and resumed control.`);
          }
        }
      } else {
        await query(
          `INSERT INTO participants (room_id, session_id, device_id, username, role, is_online)
           VALUES ($1, $2, $3, $4, 'spectator', TRUE)`,
          [room.id, sessionId, cleanDeviceId || null, cleanName]
        );
        await this.addSystemMessage(room.id, `${cleanName} joined the room.`);
      }

      const state = await this.getRoomState(code);
      if (room.status === 'waiting' || room.status === 'countdown') {
        await this.touchWaitingRoom(code, room.id);
      }
      if (this.io && state) {
        this.io.to(code).emit('room:state', state);
      }
      return state;
    });
  }

  async handleDisconnect({ roomCode, sessionId }) {
    const code = roomCode.toUpperCase();
    return this.withRoomLock(code, async () => {
      const room = await this.getRoomByCode(code);
      if (!room) return;

      await query(
        `UPDATE participants SET is_online = FALSE, disconnected_at = NOW()
         WHERE room_id = $1 AND session_id = $2`,
        [room.id, sessionId]
      );

      const onlineRes = await query(
        'SELECT * FROM participants WHERE room_id = $1 AND is_online = TRUE',
        [room.id]
      );

      // If everyone is offline, start 1-minute cleanup grace period
      if (onlineRes.rows.length === 0 && room.status !== 'results') {
        this.clearTimer(this.cleanupTimers, code);
        const cleanupAt = new Date(Date.now() + AUCTION_CONSTANTS.EMPTY_ROOM_CLEANUP_MS);
        await query('UPDATE rooms SET cleanup_at = $1 WHERE id = $2', [cleanupAt, room.id]);

        const timer = setTimeout(() => {
          this.deleteRoom(code).catch((e) => console.error('Room cleanup error:', e));
        }, AUCTION_CONSTANTS.EMPTY_ROOM_CLEANUP_MS);
        this.cleanupTimers.set(code, timer);
      }

      // If main host disconnected, start 1-minute host transfer timer
      if (room.host_session_id === sessionId && room.status !== 'results') {
        this.clearTimer(this.hostTransferTimers, code);
        const timer = setTimeout(() => {
          this.transferHostOnTimeout(code).catch((e) => console.error('Host transfer error:', e));
        }, AUCTION_CONSTANTS.HOST_TRANSFER_GRACE_MS);
        this.hostTransferTimers.set(code, timer);
      }

      await this.broadcastState(code);
    });
  }

  async transferHostOnTimeout(roomCode) {
    return this.withRoomLock(roomCode, async () => {
      const room = await this.getRoomByCode(roomCode);
      if (!room || room.status === 'results') return;

      const hostRes = await query(
        'SELECT * FROM participants WHERE room_id = $1 AND session_id = $2',
        [room.id, room.host_session_id]
      );
      if (hostRes.rows[0]?.is_online) return; // Host reconnected in time

      const onlineRes = await query(
        'SELECT * FROM participants WHERE room_id = $1 AND is_online = TRUE',
        [room.id]
      );
      if (onlineRes.rows.length === 0) return;

      let successor = null;
      if (room.co_host_session_id) {
        successor = onlineRes.rows.find((p) => p.session_id === room.co_host_session_id);
      }
      if (!successor) {
        const idx = Math.floor(Math.random() * onlineRes.rows.length);
        successor = onlineRes.rows[idx];
      }

      await query('UPDATE rooms SET temp_host_session_id = $1 WHERE id = $2', [
        successor.session_id,
        room.id
      ]);
      await this.addSystemMessage(room.id, `Host transferred to ${successor.username}.`);
      await this.broadcastState(roomCode);
    });
  }

  async deleteRoom(roomCode) {
    const code = roomCode.toUpperCase();
    this.clearAllTimers(code);
    this.pausedRemainingMs.delete(code);
    this.hikeCooldownUntil.delete(code);
    await query('DELETE FROM rooms WHERE code = $1', [code]);
    if (this.io) {
      this.io.to(code).emit('room:deleted', { message: 'Room has been closed and deleted.' });
    }
    this.locks.delete(code);
  }

  isEffectiveHost(room, sessionId) {
    if (room.temp_host_session_id) {
      return room.temp_host_session_id === sessionId || room.host_session_id === sessionId;
    }
    return room.host_session_id === sessionId;
  }

  isHostOrCoHost(room, sessionId) {
    return this.isEffectiveHost(room, sessionId) || room.co_host_session_id === sessionId;
  }

  async selectTeam({ roomCode, sessionId, teamCode }) {
    const code = roomCode.toUpperCase();
    if (!TEAM_MAP[teamCode]) throw new Error('Invalid team code.');

    return this.withRoomLock(code, async () => {
      const room = await this.getRoomByCode(code);
      if (!room) throw new Error('Room not found.');
      if (room.status === 'results') throw new Error('Auction has ended.');

      const participantRes = await query(
        'SELECT * FROM participants WHERE room_id = $1 AND session_id = $2',
        [room.id, sessionId]
      );
      const participant = participantRes.rows[0];
      if (!participant) throw new Error('Participant not found.');

      const settings = room.settings || {};
      const isOngoing = room.status === 'live' || room.status === 'paused';
      if (isOngoing && settings.lateJoin === false && !participant.team_code) {
        throw new Error('Late joining as a team owner is disabled by the host.');
      }

      const targetTeamRes = await query(
        'SELECT * FROM room_teams WHERE room_id = $1 AND team_code = $2',
        [room.id, teamCode]
      );
      const targetTeam = targetTeamRes.rows[0];
      if (targetTeam.owner_session_id && targetTeam.owner_session_id !== sessionId) {
        throw new Error(`${TEAM_MAP[teamCode].city} is already occupied.`);
      }

      await withTransaction(async (client) => {
        // Release previous team if any
        if (participant.team_code && participant.team_code !== teamCode) {
          await client.query(
            'UPDATE room_teams SET owner_session_id = NULL WHERE room_id = $1 AND team_code = $2',
            [room.id, participant.team_code]
          );
        }

        await client.query(
          'UPDATE room_teams SET owner_session_id = $1 WHERE room_id = $2 AND team_code = $3',
          [sessionId, room.id, teamCode]
        );

        const nextRole = participant.role === 'spectator' ? 'owner' : participant.role;
        await client.query(
          'UPDATE participants SET team_code = $1, role = $2 WHERE id = $3',
          [teamCode, nextRole, participant.id]
        );

        await this.addSystemMessage(
          room.id,
          `${participant.username} selected ${TEAM_MAP[teamCode].city}.`,
          client
        );
      });

      // Check if all 10 teams are now occupied
      const occupiedRes = await query(
        'SELECT COUNT(*)::int AS cnt FROM room_teams WHERE room_id = $1 AND owner_session_id IS NOT NULL',
        [room.id]
      );
      if (occupiedRes.rows[0].cnt === AUCTION_CONSTANTS.MAX_TEAMS && room.status === 'waiting') {
        await this.beginAutoStartCountdown(code, room.id);
      }
      if (room.status === 'waiting' || room.status === 'countdown') {
        await this.touchWaitingRoom(code, room.id);
      }

      await this.broadcastState(code);
    });
  }

  async leaveTeam({ roomCode, sessionId }) {
    const code = roomCode.toUpperCase();
    return this.withRoomLock(code, async () => {
      const room = await this.getRoomByCode(code);
      if (!room) throw new Error('Room not found.');

      const pRes = await query(
        'SELECT * FROM participants WHERE room_id = $1 AND session_id = $2',
        [room.id, sessionId]
      );
      const p = pRes.rows[0];
      if (!p || !p.team_code) return;

      const oldCity = TEAM_MAP[p.team_code]?.city || p.team_code;
      await withTransaction(async (client) => {
        await client.query(
          'UPDATE room_teams SET owner_session_id = NULL WHERE room_id = $1 AND team_code = $2',
          [room.id, p.team_code]
        );
        const nextRole = p.role === 'owner' ? 'spectator' : p.role;
        await client.query(
          'UPDATE participants SET team_code = NULL, role = $1 WHERE id = $2',
          [nextRole, p.id]
        );
        await this.addSystemMessage(room.id, `${p.username} released ${oldCity}.`, client);
      });

      if (room.status === 'countdown') {
        this.clearTimer(this.countdownTimers, code);
        await query("UPDATE rooms SET status = 'waiting', phase_ends_at = NULL WHERE id = $1", [room.id]);
        await this.addSystemMessage(room.id, 'Auto-start countdown cancelled because a team became available.');
      }
      if (room.status === 'waiting' || room.status === 'countdown') {
        await this.touchWaitingRoom(code, room.id);
      }

      await this.broadcastState(code);
    });
  }

  async beginAutoStartCountdown(roomCode, roomId) {
    this.clearTimer(this.countdownTimers, roomCode);
    const endsAt = new Date(Date.now() + AUCTION_CONSTANTS.AUTO_START_COUNTDOWN_SEC * 1000);
    await query("UPDATE rooms SET status = 'countdown', phase_ends_at = $1 WHERE id = $2", [endsAt, roomId]);
    await this.addSystemMessage(roomId, 'All 10 teams occupied! Auction starting in 10 seconds...');

    const timer = setTimeout(() => {
      this.withRoomLock(roomCode, async () => {
        const room = await this.getRoomByCode(roomCode);
        if (room && room.status === 'countdown') {
          await this._startAuctionInternal(room);
        }
      }).catch((e) => console.error('Auto-start error:', e));
    }, AUCTION_CONSTANTS.AUTO_START_COUNTDOWN_SEC * 1000);

    this.countdownTimers.set(roomCode, timer);
  }

  async cancelCountdown({ roomCode, sessionId }) {
    const code = roomCode.toUpperCase();
    return this.withRoomLock(code, async () => {
      const room = await this.getRoomByCode(code);
      if (!room || room.status !== 'countdown') return;
      if (!this.isEffectiveHost(room, sessionId)) {
        throw new Error('Only the host can cancel the countdown.');
      }
      this.clearTimer(this.countdownTimers, code);
      await query("UPDATE rooms SET status = 'waiting', phase_ends_at = NULL WHERE id = $1", [room.id]);
      await this.addSystemMessage(room.id, 'Host cancelled the auto-start countdown.');
      await this.broadcastState(code);
    });
  }

  async appointCoHost({ roomCode, sessionId, targetSessionId }) {
    const code = roomCode.toUpperCase();
    return this.withRoomLock(code, async () => {
      const room = await this.getRoomByCode(code);
      if (!room) throw new Error('Room not found.');
      if (!this.isEffectiveHost(room, sessionId)) {
        throw new Error('Only the main host can appoint or remove a co-host.');
      }
      if (targetSessionId === room.host_session_id) {
        throw new Error('Main host cannot be appointed as co-host.');
      }

      if (!targetSessionId || targetSessionId === room.co_host_session_id) {
        // Remove co-host
        if (room.co_host_session_id) {
          await query('UPDATE rooms SET co_host_session_id = NULL WHERE id = $1', [room.id]);
          await query(
            `UPDATE participants SET role = CASE WHEN team_code IS NOT NULL THEN 'owner' ELSE 'spectator' END
             WHERE room_id = $1 AND session_id = $2`,
            [room.id, room.co_host_session_id]
          );
          await this.addSystemMessage(room.id, 'Co-host role was removed by the host.');
        }
      } else {
        const targetRes = await query(
          'SELECT * FROM participants WHERE room_id = $1 AND session_id = $2',
          [room.id, targetSessionId]
        );
        const target = targetRes.rows[0];
        if (!target) throw new Error('Target participant not found.');

        if (room.co_host_session_id) {
          await query(
            `UPDATE participants SET role = CASE WHEN team_code IS NOT NULL THEN 'owner' ELSE 'spectator' END
             WHERE room_id = $1 AND session_id = $2`,
            [room.id, room.co_host_session_id]
          );
        }
        await query('UPDATE rooms SET co_host_session_id = $1 WHERE id = $2', [targetSessionId, room.id]);
        await query("UPDATE participants SET role = 'co_host' WHERE id = $1", [target.id]);
        await this.addSystemMessage(room.id, `${target.username} was appointed as Co-Host.`);
      }

      if (room.status === 'waiting' || room.status === 'countdown') {
        await this.touchWaitingRoom(code, room.id);
      }
      await this.broadcastState(code);
    });
  }

  async kickParticipant({ roomCode, sessionId, targetSessionId }) {
    const code = roomCode.toUpperCase();
    return this.withRoomLock(code, async () => {
      const room = await this.getRoomByCode(code);
      if (!room) throw new Error('Room not found.');
      if (!this.isEffectiveHost(room, sessionId)) {
        throw new Error('Only the main host can kick participants.');
      }
      if (targetSessionId === room.host_session_id || targetSessionId === sessionId) {
        throw new Error('Cannot kick the host.');
      }

      const targetRes = await query(
        'SELECT * FROM participants WHERE room_id = $1 AND session_id = $2',
        [room.id, targetSessionId]
      );
      const target = targetRes.rows[0];
      if (!target) throw new Error('Participant not found.');

      await withTransaction(async (client) => {
        if (target.team_code) {
          await client.query(
            'UPDATE room_teams SET owner_session_id = NULL WHERE room_id = $1 AND team_code = $2',
            [room.id, target.team_code]
          );
        }
        if (room.co_host_session_id === targetSessionId) {
          await client.query('UPDATE rooms SET co_host_session_id = NULL WHERE id = $1', [room.id]);
        }
        await client.query(
          `INSERT INTO room_kicks (room_id, session_id, device_id)
           VALUES ($1, $2, $3)`,
          [room.id, target.session_id, target.device_id || null]
        );
        await client.query('DELETE FROM participants WHERE id = $1', [target.id]);
        await this.addSystemMessage(room.id, `${target.username} was kicked from the room by the host.`, client);
      });

      if (room.status === 'countdown') {
        this.clearTimer(this.countdownTimers, code);
        await query("UPDATE rooms SET status = 'waiting', phase_ends_at = NULL WHERE id = $1", [room.id]);
      }

      if (this.io) {
        this.io.to(code).emit('participant:kicked', {
          sessionId: targetSessionId,
          deviceId: target.device_id || null
        });
      }
      if (room.status === 'waiting' || room.status === 'countdown') {
        await this.touchWaitingRoom(code, room.id);
      }
      await this.broadcastState(code);
      return { kickedSessionId: targetSessionId, kickedDeviceId: target.device_id || null };
    });
  }

  async updateSettings({ roomCode, sessionId, settings }) {
    const code = roomCode.toUpperCase();
    return this.withRoomLock(code, async () => {
      const room = await this.getRoomByCode(code);
      if (!room) throw new Error('Room not found.');
      if (!this.isEffectiveHost(room, sessionId)) {
        throw new Error('Only the main host can change room settings.');
      }

      const bidTimerSec = Math.min(60, Math.max(5, Number(settings.bidTimerSec ?? room.settings.bidTimerSec ?? 10)));
      const minSquad = Math.min(25, Math.max(1, Number(settings.minSquad ?? room.settings.minSquad ?? 18)));
      const maxSquad = Math.min(35, Math.max(minSquad, Number(settings.maxSquad ?? room.settings.maxSquad ?? 25)));
      const lateJoin = typeof settings.lateJoin === 'boolean' ? settings.lateJoin : Boolean(room.settings.lateJoin);
      const rawCap = settings.maxPlayerPrice !== undefined ? Number(settings.maxPlayerPrice) : Number(room.settings.maxPlayerPrice || 0);
      const maxPlayerPrice = Number.isFinite(rawCap) && rawCap > 0 ? Math.min(12000, Math.round(rawCap)) : 0;

      // Validate that new limits do not invalidate existing squads or purses
      const teamsRes = await query('SELECT * FROM room_teams WHERE room_id = $1', [room.id]);
      const squadsRes = await query(
        "SELECT team_code, COUNT(*)::int AS cnt FROM room_players WHERE room_id = $1 AND status = 'sold' GROUP BY team_code",
        [room.id]
      );
      const counts = Object.fromEntries(squadsRes.rows.map((r) => [r.team_code, r.cnt]));

      for (const t of teamsRes.rows) {
        const cnt = counts[t.team_code] || 0;
        if (cnt > maxSquad) {
          throw new Error(`${TEAM_MAP[t.team_code].city} already has ${cnt} players, exceeding max squad ${maxSquad}.`);
        }
        const reserve = getRequiredReserve(cnt, minSquad);
        if (t.remaining_purse < reserve) {
          throw new Error(`${TEAM_MAP[t.team_code].city} cannot afford min squad ${minSquad} with remaining purse.`);
        }
      }

      const cur15Cap = room.settings?.max15CrPlayers === undefined ? 3 : Number(room.settings.max15CrPlayers || 0);
      const cur20Cap = room.settings?.max20CrPlayers === undefined ? 1 : Number(room.settings.max20CrPlayers || 0);
      const isPreAuction = room.status === 'waiting' || room.status === 'countdown';

      let max15CrPlayers = cur15Cap;
      let max20CrPlayers = cur20Cap;
      if (settings.max15CrPlayers !== undefined || settings.max20CrPlayers !== undefined) {
        const req15 = settings.max15CrPlayers === undefined || settings.max15CrPlayers === null
          ? cur15Cap
          : Math.max(0, Math.min(25, Math.round(Number(settings.max15CrPlayers || 0))));
        const req20 = settings.max20CrPlayers === undefined || settings.max20CrPlayers === null
          ? cur20Cap
          : Math.max(0, Math.min(25, Math.round(Number(settings.max20CrPlayers || 0))));
        if (!isPreAuction && (req15 !== cur15Cap || req20 !== cur20Cap)) {
          throw new Error('₹15 Cr+ and ₹20 Cr+ team caps can only be changed before the auction starts.');
        }
        max15CrPlayers = req15;
        max20CrPlayers = req20;
      }

      const newSettings = {
        bidTimerSec,
        minSquad,
        maxSquad,
        maxPlayerPrice,
        max15CrPlayers,
        max20CrPlayers,
        lateJoin
      };
      await query('UPDATE rooms SET settings = $1 WHERE id = $2', [JSON.stringify(newSettings), room.id]);
      if (room.status === 'waiting' || room.status === 'countdown') {
        await this.touchWaitingRoom(code, room.id);
      }
      await this.addSystemMessage(
        room.id,
        `Room settings updated (Timer: ${bidTimerSec}s, Squad: ${minSquad}-${maxSquad}${maxPlayerPrice > 0 ? `, Max/Player: ₹${maxPlayerPrice / 100} Cr` : ''}, 15Cr+: ${max15CrPlayers > 0 ? max15CrPlayers : 'Off'}, 20Cr+: ${max20CrPlayers > 0 ? max20CrPlayers : 'Off'}, Late Join: ${lateJoin ? 'On' : 'Off'}).`
      );
      await this.broadcastState(code);
    });
  }

  async startAuction({ roomCode, sessionId }) {
    const code = roomCode.toUpperCase();
    return this.withRoomLock(code, async () => {
      const room = await this.getRoomByCode(code);
      if (!room) throw new Error('Room not found.');
      if (!this.isEffectiveHost(room, sessionId)) {
        throw new Error('Only the main host can start the auction.');
      }
      if (room.status !== 'waiting' && room.status !== 'countdown') {
        throw new Error('Auction has already started.');
      }

      const occupiedRes = await query(
        'SELECT COUNT(*)::int AS cnt FROM room_teams WHERE room_id = $1 AND owner_session_id IS NOT NULL',
        [room.id]
      );
      if (occupiedRes.rows[0].cnt < AUCTION_CONSTANTS.MIN_TEAMS_TO_START) {
        throw new Error(`At least ${AUCTION_CONSTANTS.MIN_TEAMS_TO_START} occupied team(s) required to start the auction.`);
      }

      const playerCountRes = await query('SELECT COUNT(*)::int AS cnt FROM room_players WHERE room_id = $1', [room.id]);
      if (playerCountRes.rows[0].cnt === 0) {
        throw new Error('No players loaded in the database. Please seed the player sets first.');
      }

      this.clearTimer(this.countdownTimers, code);
      await this._startAuctionInternal(room);
    });
  }

  async _startAuctionInternal(room) {
    this.clearTimer(this.idleWaitingTimers, room.code);
    await query("UPDATE rooms SET status = 'live' WHERE id = $1", [room.id]);
    await this.addSystemMessage(room.id, 'Auction started! Good luck to all franchises.');
    if (this.io) this.io.to(room.code).emit('auction:started');
    await this._advanceToNextPlayer(room.code);
  }

  async _advanceToNextPlayer(roomCode) {
    const code = roomCode.toUpperCase();
    this.hikeCooldownUntil.delete(code);
    const room = await this.getRoomByCode(code);
    if (!room || room.status !== 'live') return;

    // 1. Try next upcoming player (original set order, randomized player order inside set)
    let nextRes = await query(`
      SELECT rp.id AS room_player_id,
             p.*,
             COALESCE(rp.set_name, p.set_name) AS set_name,
             COALESCE(rp.set_order, p.set_order) AS set_order,
             COALESCE(rp.player_order, p.player_order) AS player_order,
             COALESCE(rp.is_accelerated, p.is_accelerated) AS is_accelerated
      FROM room_players rp
      JOIN players p ON p.id = rp.player_id
      WHERE rp.room_id = $1 AND rp.status = 'upcoming'
      ORDER BY COALESCE(rp.set_order, p.set_order) ASC, COALESCE(rp.auction_order, rp.player_order, p.player_order) ASC
      LIMIT 1
    `, [room.id]);

    let nextPhase = room.auction_phase;

    if (nextRes.rows.length > 0) {
      const p = nextRes.rows[0];
      nextPhase = p.is_accelerated ? 'accelerated' : 'normal';
    } else if (room.auction_phase === 'normal' || room.auction_phase === 'accelerated') {
      // 2. Move to Unsold Round if any unsold players exist
      const unsoldRes = await query(`
        SELECT rp.id AS room_player_id,
               p.*,
               COALESCE(rp.set_name, p.set_name) AS set_name,
               COALESCE(rp.set_order, p.set_order) AS set_order,
               COALESCE(rp.player_order, p.player_order) AS player_order,
               COALESCE(rp.is_accelerated, p.is_accelerated) AS is_accelerated
        FROM room_players rp
        JOIN players p ON p.id = rp.player_id
        WHERE rp.room_id = $1 AND rp.status = 'unsold'
        ORDER BY COALESCE(rp.set_order, p.set_order) ASC, COALESCE(rp.auction_order, rp.player_order, p.player_order) ASC
      `, [room.id]);

      if (unsoldRes.rows.length > 0) {
        nextPhase = 'unsold';
        await query("UPDATE room_players SET status = 'upcoming' WHERE room_id = $1 AND status = 'unsold'", [room.id]);
        await this.addSystemMessage(room.id, 'Starting Unsold Players Round (3s accelerated timer)!');
        nextRes = { rows: [unsoldRes.rows[0]] };
      }
    }

    // 3. Check Minimum Squad Completion if still no upcoming players
    if (nextRes.rows.length === 0) {
      const minSquad = room.settings?.minSquad ?? AUCTION_CONSTANTS.DEFAULT_MIN_SQUAD;
      const incompleteTeamsRes = await query(`
        SELECT rt.team_code, COUNT(rp.id)::int AS cnt
        FROM room_teams rt
        LEFT JOIN room_players rp ON rp.room_id = rt.room_id AND rp.team_code = rt.team_code AND rp.status = 'sold'
        WHERE rt.room_id = $1 AND rt.owner_session_id IS NOT NULL
        GROUP BY rt.team_code
        HAVING COUNT(rp.id) < $2
      `, [room.id, minSquad]);

      if (incompleteTeamsRes.rows.length > 0) {
        const unsoldCheck = await query(
          "SELECT COUNT(*)::int AS cnt FROM room_players WHERE room_id = $1 AND status = 'unsold'",
          [room.id]
        );
        if (unsoldCheck.rows[0].cnt > 0) {
          nextPhase = 'min_squad_completion';
          await query("UPDATE room_players SET status = 'upcoming' WHERE room_id = $1 AND status = 'unsold'", [room.id]);
          await this.addSystemMessage(
            room.id,
            `Minimum Squad Completion Phase: Only teams below ${minSquad} players may bid.`
          );
          nextRes = await query(`
            SELECT rp.id AS room_player_id,
                   p.*,
                   COALESCE(rp.set_name, p.set_name) AS set_name,
                   COALESCE(rp.set_order, p.set_order) AS set_order,
                   COALESCE(rp.player_order, p.player_order) AS player_order,
                   COALESCE(rp.is_accelerated, p.is_accelerated) AS is_accelerated
            FROM room_players rp
            JOIN players p ON p.id = rp.player_id
            WHERE rp.room_id = $1 AND rp.status = 'upcoming'
            ORDER BY COALESCE(rp.set_order, p.set_order) ASC, COALESCE(rp.auction_order, rp.player_order, p.player_order) ASC
            LIMIT 1
          `, [room.id]);
        }
      }
    }

    if (nextRes.rows.length === 0) {
      await this._finishToResults(room);
      return;
    }

    const player = nextRes.rows[0];
    const isAccel = nextPhase === 'accelerated' || nextPhase === 'unsold' || nextPhase === 'min_squad_completion' || player.is_accelerated;
    const durationSec = isAccel
      ? AUCTION_CONSTANTS.ACCELERATED_BID_TIMER_SEC
      : (room.settings?.bidTimerSec ?? AUCTION_CONSTANTS.DEFAULT_BID_TIMER_SEC);

    const endsAt = new Date(Date.now() + durationSec * 1000);

    await withTransaction(async (client) => {
      await client.query("UPDATE room_players SET status = 'active' WHERE room_id = $1 AND player_id = $2", [
        room.id,
        player.id
      ]);
      await client.query(
        `UPDATE rooms SET
          current_set = $1,
          current_player_id = $2,
          current_bid = 0,
          highest_bidder_team_code = NULL,
          auction_phase = $3,
          phase_ends_at = $4
         WHERE id = $5`,
        [player.set_name, player.id, nextPhase, endsAt, room.id]
      );
    });

    await this.broadcastState(roomCode);
    this._schedulePlayerResolution(roomCode, Math.max(250, endsAt.getTime() - Date.now()));
  }

  _schedulePlayerResolution(roomCode, delayMs) {
    this.clearTimer(this.auctionTimers, roomCode);
    const timer = setTimeout(() => {
      this.resolveCurrentPlayer(roomCode).catch((e) => console.error('Resolve player error:', e));
    }, delayMs);
    this.auctionTimers.set(roomCode, timer);
  }

  async placeBid({ roomCode, sessionId, bidAmount }) {
    const code = roomCode.toUpperCase();
    return this.withRoomLock(code, async () => {
      // Single joined read for room + participant + active player
      const baseRes = await query(
        `SELECT r.*,
                pt.team_code AS p_team_code,
                pl.id AS pl_id, pl.base_price AS pl_base_price, pl.is_overseas AS pl_is_overseas,
                COALESCE(rp.is_accelerated, pl.is_accelerated) AS pl_is_accelerated
         FROM rooms r
         LEFT JOIN participants pt ON pt.room_id = r.id AND pt.session_id = $2
         LEFT JOIN players pl ON pl.id = r.current_player_id
         LEFT JOIN room_players rp ON rp.room_id = r.id AND rp.player_id = r.current_player_id
         WHERE r.code = $1`,
        [code, sessionId]
      );
      const row = baseRes.rows[0];
      if (!row) throw new Error('Room not found.');
      if (!row.p_team_code) {
        throw new Error('Only team owners can place bids.');
      }

      const room = row;
      const currentPlayer = row.pl_id
        ? {
            id: row.pl_id,
            base_price: row.pl_base_price,
            is_overseas: row.pl_is_overseas,
            is_accelerated: row.pl_is_accelerated
          }
        : null;

      const [teamRes, squadRes] = await Promise.all([
        query('SELECT * FROM room_teams WHERE room_id = $1 AND team_code = $2', [room.id, row.p_team_code]),
        query(
          `SELECT rp.player_id, rp.sold_price, p.is_overseas
           FROM room_players rp
           JOIN players p ON p.id = rp.player_id
           WHERE rp.room_id = $1 AND rp.team_code = $2 AND rp.status = 'sold'`,
          [room.id, row.p_team_code]
        )
      ]);
      const team = teamRes.rows[0];

      const check = validateBid({
        room,
        team,
        squadPlayers: squadRes.rows,
        currentPlayer,
        bidAmount: Number(bidAmount)
      });

      if (!check.valid) {
        throw new Error(check.reason);
      }

      const expectedNextBid = getNextBidAmount(
        currentPlayer.base_price,
        room.current_bid,
        room.highest_bidder_team_code
      );
      const numericBid = Number(bidAmount);
      const isHike = numericBid > expectedNextBid;
      const now = Date.now();

      if (isHike) {
        const cooldownUntil = this.hikeCooldownUntil.get(code) || 0;
        const remMs = cooldownUntil - now;
        if (remMs > 0) {
          const waitSec = Math.ceil(remMs / 1000);
          throw new Error(`Hike cooldown active for all teams. Try again in ${waitSec}s.`);
        }
      }

      const isAccel = room.auction_phase !== 'normal' || currentPlayer.is_accelerated;
      const durationSec = isAccel
        ? AUCTION_CONSTANTS.ACCELERATED_BID_TIMER_SEC
        : (room.settings?.bidTimerSec ?? AUCTION_CONSTANTS.DEFAULT_BID_TIMER_SEC);
      const endsAt = new Date(now + durationSec * 1000);

      // Single atomic CTE updates room bid state and logs accepted bid in 1 round-trip
      await query(
        `WITH upd AS (
           UPDATE rooms
           SET current_bid = $1, highest_bidder_team_code = $2, phase_ends_at = $3
           WHERE id = $4
           RETURNING id
         )
         INSERT INTO bids (room_id, player_id, team_code, amount)
         SELECT id, $5, $2, $1 FROM upd`,
        [numericBid, team.team_code, endsAt, room.id, currentPlayer.id]
      );

      if (isHike) {
        this.hikeCooldownUntil.set(code, now + AUCTION_CONSTANTS.HIKE_COOLDOWN_MS);
      }
      const { hikeCooldownEndsAt, hikeCooldownMs } = this.getHikeCooldownState(code);

      this._schedulePlayerResolution(code, Math.max(250, endsAt.getTime() - Date.now()));

      const nextBidAmount = getNextBidAmount(currentPlayer.base_price, numericBid, team.team_code);
      if (this.io) {
        this.io.to(code).emit('auction:bid', {
          teamCode: team.team_code,
          amount: numericBid,
          playerId: currentPlayer.id,
          phaseEndsAt: endsAt.toISOString(),
          serverNow: Date.now(),
          nextBidAmount,
          isHike,
          hikeCooldownEndsAt,
          hikeCooldownMs
        });
      }
    });
  }

  async resolveCurrentPlayer(roomCode) {
    const code = roomCode.toUpperCase();
    return this.withRoomLock(code, async () => {
      let outcome = null;

      await withTransaction(async (client) => {
        const roomRes = await client.query('SELECT * FROM rooms WHERE code = $1 FOR UPDATE', [code]);
        const room = roomRes.rows[0];
        if (!room || room.status !== 'live' || !room.current_player_id) return;

        const playerRes = await client.query('SELECT * FROM players WHERE id = $1', [room.current_player_id]);
        const player = playerRes.rows[0];
        if (!player) return;

        if (room.highest_bidder_team_code && room.current_bid > 0) {
          const winnerCode = room.highest_bidder_team_code;
          const price = room.current_bid;

          const rpUpd = await client.query(
            `UPDATE room_players
             SET status = 'sold', team_code = $1, original_buyer_team_code = COALESCE(original_buyer_team_code, $1),
                 sold_price = $2, sold_at = NOW()
             WHERE room_id = $3 AND player_id = $4 AND status = 'active'
             RETURNING id`,
            [winnerCode, price, room.id, player.id]
          );
          if (rpUpd.rowCount !== 1) return;

          await client.query(
            `UPDATE room_teams
             SET remaining_purse = remaining_purse - $1,
                 spent_purse = $4 - (remaining_purse - $1)
             WHERE room_id = $2 AND team_code = $3`,
            [price, room.id, winnerCode, AUCTION_CONSTANTS.STARTING_PURSE_LAKHS]
          );
          const ownerRes = await client.query(
            `SELECT pt.username
             FROM room_teams rt
             JOIN participants pt ON pt.room_id = rt.room_id AND pt.session_id = rt.owner_session_id
             WHERE rt.room_id = $1 AND rt.team_code = $2`,
            [room.id, winnerCode]
          );
          const ownerUsername = ownerRes.rows[0]?.username;
          const buyerLabel = ownerUsername
            ? `${TEAM_MAP[winnerCode].city} (${ownerUsername})`
            : TEAM_MAP[winnerCode].city;
          await this.addSystemMessage(
            room.id,
            `${buyerLabel} bought ${player.name} for ${formatLakhs(price)}`,
            client
          );
          outcome = { type: 'sold', player, teamCode: winnerCode, price };
        } else {
          const rpUpd = await client.query(
            `UPDATE room_players SET status = 'unsold'
             WHERE room_id = $1 AND player_id = $2 AND status = 'active'
             RETURNING id`,
            [room.id, player.id]
          );
          if (rpUpd.rowCount !== 1) return;

          await this.addSystemMessage(room.id, `${player.name} went UNSOLD.`, client);
          outcome = { type: 'unsold', player };
        }

        await client.query(
          `UPDATE rooms
           SET current_player_id = NULL, current_bid = 0, highest_bidder_team_code = NULL,
               phase_ends_at = NULL, paused_remaining_ms = NULL
           WHERE id = $1`,
          [room.id]
        );
      });

      if (!outcome) return;

      const nextPreviewRes = await query(
        `SELECT rp.player_id, p.name, p.image_url
         FROM room_players rp
         JOIN players p ON p.id = rp.player_id
         WHERE rp.room_id = $1 AND rp.status = 'upcoming'
         ORDER BY COALESCE(rp.set_order, p.set_order) ASC, COALESCE(rp.auction_order, rp.player_order, p.player_order) ASC
         LIMIT 1`,
        [outcome.type === 'sold' || outcome.type === 'unsold' ? (await this.getRoomByCode(code))?.id : null]
      );
      const nextPlayerPreview = nextPreviewRes.rows[0] || null;

      if (this.io) {
        if (outcome.type === 'sold') {
          this.io.to(code).emit('player:sold', {
            player: outcome.player,
            teamCode: outcome.teamCode,
            price: outcome.price,
            nextPlayerPreview
          });
        } else {
          this.io.to(code).emit('player:unsold', {
            player: outcome.player,
            nextPlayerPreview
          });
        }
      }

      await this.broadcastState(code);

      // Brief 2-second pause before presenting the next player
      const nextTimer = setTimeout(() => {
        this.withRoomLock(code, async () => {
          await this._advanceToNextPlayer(code);
        }).catch((e) => console.error('Next player error:', e));
      }, 2000);
      this.auctionTimers.set(code, nextTimer);
    });
  }

  async pauseAuction({ roomCode, sessionId }) {
    const code = roomCode.toUpperCase();
    return this.withRoomLock(code, async () => {
      const room = await this.getRoomByCode(code);
      if (!room || room.status !== 'live') return;
      if (!this.isHostOrCoHost(room, sessionId)) {
        throw new Error('Only host or co-host can pause the auction.');
      }

      this.clearTimer(this.auctionTimers, code);
      const remaining = room.phase_ends_at ? Math.max(1000, new Date(room.phase_ends_at).getTime() - Date.now()) : 5000;
      this.pausedRemainingMs.set(code, remaining);

      await query(
        "UPDATE rooms SET status = 'paused', phase_ends_at = NULL, paused_remaining_ms = $1 WHERE id = $2",
        [remaining, room.id]
      );
      await this.addSystemMessage(room.id, 'Auction paused by host.');
      await this.broadcastState(code);
    });
  }

  async resumeAuction({ roomCode, sessionId }) {
    const code = roomCode.toUpperCase();
    return this.withRoomLock(code, async () => {
      const room = await this.getRoomByCode(code);
      if (!room || room.status !== 'paused') return;
      if (!this.isHostOrCoHost(room, sessionId)) {
        throw new Error('Only host or co-host can resume the auction.');
      }

      const remaining = Number(room.paused_remaining_ms) || this.pausedRemainingMs.get(code) || 5000;
      this.pausedRemainingMs.delete(code);

      if (room.current_player_id) {
        const endsAt = new Date(Date.now() + remaining);
        await query(
          "UPDATE rooms SET status = 'live', phase_ends_at = $1, paused_remaining_ms = NULL WHERE id = $2",
          [endsAt, room.id]
        );
        this._schedulePlayerResolution(code, remaining);
      } else {
        await query(
          "UPDATE rooms SET status = 'live', paused_remaining_ms = NULL WHERE id = $1",
          [room.id]
        );
        await this._advanceToNextPlayer(code);
      }

      await this.addSystemMessage(room.id, 'Auction resumed.');
      await this.broadcastState(code);
    });
  }

  async endAuction({ roomCode, sessionId }) {
    const code = roomCode.toUpperCase();
    return this.withRoomLock(code, async () => {
      const room = await this.getRoomByCode(code);
      if (!room) throw new Error('Room not found.');
      if (!this.isEffectiveHost(room, sessionId)) {
        throw new Error('Only the main host can end the auction.');
      }
      await this._finishToResults(room);
    });
  }

  async _finishToResults(room) {
    this.clearAllTimers(room.code);
    this.hikeCooldownUntil.delete(room.code.toUpperCase());
    const cleanupAt = new Date(Date.now() + AUCTION_CONSTANTS.RESULTS_RETENTION_MS);

    const [salesRes, bidsRes, teamsRes, countsRes] = await Promise.all([
      query(
        `SELECT rp.player_id, rp.sold_price, p.name, p.tier, p.score,
                COALESCE(rp.original_buyer_team_code, (
                  SELECT b.team_code FROM bids b WHERE b.room_id = rp.room_id AND b.player_id = rp.player_id
                  ORDER BY b.amount DESC, b.id DESC LIMIT 1
                ), rp.team_code) AS buyer_team_code
         FROM room_players rp
         JOIN players p ON p.id = rp.player_id
         WHERE rp.room_id = $1 AND rp.status = 'sold'`,
        [room.id]
      ),
      query(
        `SELECT b.player_id, b.team_code, b.amount, p.name AS player_name
         FROM bids b
         JOIN players p ON p.id = b.player_id
         WHERE b.room_id = $1
         ORDER BY b.id ASC`,
        [room.id]
      ),
      query('SELECT * FROM room_teams WHERE room_id = $1', [room.id]),
      query(
        "SELECT team_code, COUNT(*)::int AS cnt FROM room_players WHERE room_id = $1 AND status = 'sold' GROUP BY team_code",
        [room.id]
      )
    ]);

    const squadCounts = Object.fromEntries(countsRes.rows.map((r) => [r.team_code, r.cnt]));
    const teamsAtEnd = teamsRes.rows.map((t) => ({ ...t, squadCount: squadCounts[t.team_code] || 0 }));
    const minSquad = room.settings?.minSquad ?? AUCTION_CONSTANTS.DEFAULT_MIN_SQUAD;
    const awardsData = computeRoomAwards({
      sales: salesRes.rows,
      bids: bidsRes.rows,
      teamsAtEnd,
      minSquad
    });
    const awardsState = { open: false, step: 0, shownOnce: false };

    await query(
      `UPDATE rooms SET
        status = 'results',
        current_player_id = NULL,
        current_bid = 0,
        highest_bidder_team_code = NULL,
        phase_ends_at = NULL,
        paused_remaining_ms = NULL,
        cleanup_at = $1,
        awards_data = $2,
        awards_state = $3
       WHERE id = $4`,
      [cleanupAt, JSON.stringify(awardsData), JSON.stringify(awardsState), room.id]
    );
    await this.addSystemMessage(room.id, 'Auction ended! Results will remain available for 10 minutes.');

    const timer = setTimeout(() => {
      this.deleteRoom(room.code).catch((e) => console.error('Results cleanup error:', e));
    }, AUCTION_CONSTANTS.RESULTS_RETENTION_MS);
    this.cleanupTimers.set(room.code, timer);

    if (this.io) this.io.to(room.code).emit('auction:ended');
    await this.broadcastState(room.code);
  }

  async controlAwards({ roomCode, sessionId, action }) {
    const code = roomCode.toUpperCase();
    return this.withRoomLock(code, async () => {
      const room = await this.getRoomByCode(code);
      if (!room || room.status !== 'results') throw new Error('Awards are available after auction ends.');
      if (!this.isEffectiveHost(room, sessionId)) {
        throw new Error('Only the main host can control awards presentation.');
      }

      const awards = Array.isArray(room.awards_data) ? room.awards_data : [];
      const cur = room.awards_state || { open: false, step: 0, shownOnce: false };
      let nextState = { ...cur };

      if (action === 'open') {
        nextState = { open: true, step: 0, shownOnce: true };
      } else if (action === 'next') {
        nextState = { ...cur, open: true, step: Math.min(awards.length, Number(cur.step || 0) + 1), shownOnce: true };
      } else if (action === 'close') {
        nextState = { ...cur, open: false };
      } else {
        throw new Error('Unknown awards action.');
      }

      await query('UPDATE rooms SET awards_state = $1 WHERE id = $2', [JSON.stringify(nextState), room.id]);
      await this.broadcastState(code);
    });
  }

  async restartBid({ roomCode, sessionId }) {
    const code = roomCode.toUpperCase();
    return this.withRoomLock(code, async () => {
      const room = await this.getRoomByCode(code);
      if (!room) throw new Error('Room not found.');
      if (!this.isEffectiveHost(room, sessionId)) {
        throw new Error('Only the main host can restart bidding.');
      }
      if ((room.status !== 'live' && room.status !== 'paused') || !room.current_player_id) {
        throw new Error('No active player bidding to restart.');
      }

      const playerRes = await query(
        `SELECT p.*, COALESCE(rp.is_accelerated, p.is_accelerated) AS is_accelerated
         FROM players p
         LEFT JOIN room_players rp ON rp.room_id = $2 AND rp.player_id = p.id
         WHERE p.id = $1`,
        [room.current_player_id, room.id]
      );
      const currentPlayer = playerRes.rows[0];
      if (!currentPlayer) throw new Error('Active player not found.');

      const isAccel = room.auction_phase !== 'normal' || currentPlayer.is_accelerated;
      const durationSec = isAccel
        ? AUCTION_CONSTANTS.ACCELERATED_BID_TIMER_SEC
        : (room.settings?.bidTimerSec ?? AUCTION_CONSTANTS.DEFAULT_BID_TIMER_SEC);

      if (room.status === 'live') {
        this.hikeCooldownUntil.delete(code);
        const endsAt = new Date(Date.now() + durationSec * 1000);
        await query(
          `UPDATE rooms SET current_bid = 0, highest_bidder_team_code = NULL, phase_ends_at = $1 WHERE id = $2`,
          [endsAt, room.id]
        );
        this._schedulePlayerResolution(code, durationSec * 1000);
      } else {
        this.hikeCooldownUntil.delete(code);
        this.pausedRemainingMs.set(code, durationSec * 1000);
        await query(
          `UPDATE rooms SET current_bid = 0, highest_bidder_team_code = NULL, phase_ends_at = NULL WHERE id = $1`,
          [room.id]
        );
      }

      await this.addSystemMessage(room.id, `Host restarted bidding for ${currentPlayer.name} from base price.`);
      if (this.io) this.io.to(code).emit('auction:bidRestarted', { playerId: currentPlayer.id });
      await this.broadcastState(code);
    });
  }

  async reauctionPlayer({ roomCode, sessionId, playerId }) {
    const code = roomCode.toUpperCase();
    const pid = Number(playerId);
    return this.withRoomLock(code, async () => {
      const room = await this.getRoomByCode(code);
      if (!room) throw new Error('Room not found.');
      if (room.status !== 'live' && room.status !== 'paused') {
        throw new Error('Re-auction is only available while the auction is live or paused.');
      }
      if (!this.isEffectiveHost(room, sessionId)) {
        throw new Error('Only the main host can undo a sale / re-auction a player.');
      }
      if (room.current_player_id === pid) {
        throw new Error('Player is currently active on the block. Use Restart Bid instead.');
      }

      const actorRes = await query('SELECT username FROM participants WHERE room_id = $1 AND session_id = $2', [room.id, sessionId]);
      const actorName = actorRes.rows[0]?.username || 'Host';

      await withTransaction(async (client) => {
        const rpRes = await client.query(
          `SELECT rp.*, p.name, COALESCE(rp.set_name, p.set_name) AS set_name
           FROM room_players rp
           JOIN players p ON p.id = rp.player_id
           WHERE rp.room_id = $1 AND rp.player_id = $2
           FOR UPDATE OF rp`,
          [room.id, pid]
        );
        const rp = rpRes.rows[0];
        if (!rp) throw new Error('Player not found in this room.');
        if (rp.status !== 'sold' && rp.status !== 'unsold') {
          throw new Error('Only already sold or unsold players can be queued for re-auction.');
        }

        const wasSold = rp.status === 'sold';
        const buyerCode = rp.team_code;
        const refundPrice = Number(rp.sold_price || 0);

        if (wasSold) {
          const tradedCheck = await client.query(
            `SELECT id FROM trades
             WHERE room_id = $1 AND status = 'accepted'
               AND ($2 = ANY(offer_player_ids) OR $2 = ANY(request_player_ids))
             LIMIT 1`,
            [room.id, pid]
          );
          if (
            tradedCheck.rows.length > 0 ||
            (rp.original_buyer_team_code && rp.team_code !== rp.original_buyer_team_code)
          ) {
            throw new Error('Cannot re-auction a player who has already been traded.');
          }

          if (buyerCode && refundPrice > 0) {
            await client.query(
              `UPDATE room_teams
               SET remaining_purse = remaining_purse + $1,
                   spent_purse = $4 - (remaining_purse + $1)
               WHERE room_id = $2 AND team_code = $3`,
              [refundPrice, room.id, buyerCode, AUCTION_CONSTANTS.STARTING_PURSE_LAKHS]
            );
          }
        }

        // Cancel any pending trade offers involving this player
        await client.query(
          `UPDATE trades SET status = 'cancelled', resolved_at = NOW()
           WHERE room_id = $1 AND status = 'pending'
             AND ($2 = ANY(offer_player_ids) OR $2 = ANY(request_player_ids))`,
          [room.id, pid]
        );

        // Clear spam bid logs for this player so awards reflect the clean re-auction
        await client.query('DELETE FROM bids WHERE room_id = $1 AND player_id = $2', [room.id, pid]);

        const minOrdRes = await client.query(
          'SELECT COALESCE(MIN(auction_order), 1) - 1 AS next_ord FROM room_players WHERE room_id = $1',
          [room.id]
        );
        const nextOrd = Number(minOrdRes.rows[0].next_ord);

        await client.query(
          `UPDATE room_players
           SET status = 'upcoming',
               team_code = NULL,
               original_buyer_team_code = NULL,
               sold_price = NULL,
               available_for_trade = FALSE,
               sold_at = NULL,
               auction_order = $1
           WHERE id = $2`,
          [nextOrd, rp.id]
        );

        await this.addSystemMessage(
          room.id,
          `${actorName} queued ${rp.name} (${rp.set_name}) for re-auction as next player${
            wasSold && buyerCode ? ` — refunded ${formatLakhs(refundPrice)} to ${TEAM_MAP[buyerCode]?.city || buyerCode}` : ''
          }.`,
          client
        );
      });

      await this.broadcastState(code);
    });
  }

  async toggleTradeAvailability({ roomCode, sessionId, playerId }) {
    const code = roomCode.toUpperCase();
    return this.withRoomLock(code, async () => {
      const room = await this.getRoomByCode(code);
      if (!room) throw new Error('Room not found.');
      if (room.cleanup_at && new Date(room.cleanup_at).getTime() <= Date.now()) {
        throw new Error('This room has expired.');
      }

      const pRes = await query('SELECT * FROM participants WHERE room_id = $1 AND session_id = $2', [room.id, sessionId]);
      const participant = pRes.rows[0];
      if (!participant?.team_code) throw new Error('Only team owners can update trade availability.');

      const rpRes = await query(
        `SELECT rp.*, p.name FROM room_players rp JOIN players p ON p.id = rp.player_id
         WHERE rp.room_id = $1 AND rp.player_id = $2 AND rp.team_code = $3 AND rp.status = 'sold'`,
        [room.id, playerId, participant.team_code]
      );
      const rp = rpRes.rows[0];
      if (!rp) throw new Error('Player does not belong to your squad.');

      const nextVal = !rp.available_for_trade;
      await query('UPDATE room_players SET available_for_trade = $1 WHERE id = $2', [nextVal, rp.id]);
      await this.addSystemMessage(
        room.id,
        `${rp.name} is ${nextVal ? 'now available for trade' : 'no longer available for trade'}.`
      );
      await this.broadcastState(code);
    });
  }

  async proposeTrade({ roomCode, sessionId, targetTeam, offerPlayerIds = [], offerCash = 0, requestPlayerIds = [], requestCash = 0, parentTradeId = null }) {
    const code = roomCode.toUpperCase();
    return this.withRoomLock(code, async () => {
      const room = await this.getRoomByCode(code);
      if (!room) throw new Error('Room not found.');

      const pRes = await query('SELECT * FROM participants WHERE room_id = $1 AND session_id = $2', [room.id, sessionId]);
      const participant = pRes.rows[0];
      if (!participant?.team_code) throw new Error('Only team owners can propose trades.');

      const proposerCode = participant.team_code;
      const [proposerTeamRes, targetTeamRes, proposerSquadRes, targetSquadRes] = await Promise.all([
        query('SELECT * FROM room_teams WHERE room_id = $1 AND team_code = $2', [room.id, proposerCode]),
        query('SELECT * FROM room_teams WHERE room_id = $1 AND team_code = $2', [room.id, targetTeam]),
        query("SELECT rp.*, p.is_overseas FROM room_players rp JOIN players p ON p.id = rp.player_id WHERE rp.room_id = $1 AND rp.team_code = $2 AND rp.status = 'sold'", [room.id, proposerCode]),
        query("SELECT rp.*, p.is_overseas FROM room_players rp JOIN players p ON p.id = rp.player_id WHERE rp.room_id = $1 AND rp.team_code = $2 AND rp.status = 'sold'", [room.id, targetTeam])
      ]);

      const cleanOfferIds = offerPlayerIds.map(Number);
      const cleanRequestIds = requestPlayerIds.map(Number);
      const cleanOfferCash = Number(offerCash || 0);
      const cleanRequestCash = Number(requestCash || 0);

      const check = validateTrade({
        room,
        proposerTeam: proposerTeamRes.rows[0],
        targetTeam: targetTeamRes.rows[0],
        proposerSquad: proposerSquadRes.rows,
        targetSquad: targetSquadRes.rows,
        offerPlayerIds: cleanOfferIds,
        offerCash: cleanOfferCash,
        requestPlayerIds: cleanRequestIds,
        requestCash: cleanRequestCash
      });

      if (!check.valid) throw new Error(check.reason);

      const allInvolvedIds = [...cleanOfferIds, ...cleanRequestIds];
      const conflictRes = await query(
        `SELECT id FROM trades
         WHERE room_id = $1 AND status = 'pending'
           AND ($2::int IS NULL OR id != $2)
           AND (offer_player_ids && $3::int[] OR request_player_ids && $3::int[])
         LIMIT 1`,
        [room.id, parentTradeId || null, allInvolvedIds]
      );
      if (conflictRes.rows.length > 0) {
        throw new Error('One or more selected players are already part of another pending trade.');
      }

      await withTransaction(async (client) => {
        if (parentTradeId) {
          const parentRes = await client.query(
            `UPDATE trades SET status = 'countered', resolved_at = NOW()
             WHERE id = $1 AND room_id = $2 AND status = 'pending' AND target_team = $3
             RETURNING id`,
            [parentTradeId, room.id, proposerCode]
          );
          if (parentRes.rowCount !== 1) {
            throw new Error('Original trade offer is no longer available for counteroffer.');
          }
        }
        await client.query(
          `INSERT INTO trades (room_id, proposer_team, target_team, status, offer_player_ids, offer_cash, request_player_ids, request_cash, parent_trade_id)
           VALUES ($1, $2, $3, 'pending', $4, $5, $6, $7, $8)`,
          [room.id, proposerCode, targetTeam, cleanOfferIds, cleanOfferCash, cleanRequestIds, cleanRequestCash, parentTradeId]
        );
        await this.addSystemMessage(
          room.id,
          parentTradeId
            ? `${TEAM_MAP[proposerCode].city} sent a counteroffer to ${TEAM_MAP[targetTeam].city}.`
            : `${TEAM_MAP[proposerCode].city} proposed a trade to ${TEAM_MAP[targetTeam].city}.`,
          client
        );
      });

      await this.broadcastState(code);
    });
  }

  async respondTrade({ roomCode, sessionId, tradeId, action }) {
    const code = roomCode.toUpperCase();
    return this.withRoomLock(code, async () => {
      const room = await this.getRoomByCode(code);
      if (!room) throw new Error('Room not found.');
      if (room.cleanup_at && new Date(room.cleanup_at).getTime() <= Date.now()) {
        throw new Error('This room has expired.');
      }

      const pRes = await query('SELECT * FROM participants WHERE room_id = $1 AND session_id = $2', [room.id, sessionId]);
      const participant = pRes.rows[0];
      if (!participant?.team_code) throw new Error('Only team owners can respond to trades.');

      const tradeRes = await query('SELECT * FROM trades WHERE id = $1 AND room_id = $2', [tradeId, room.id]);
      const trade = tradeRes.rows[0];
      if (!trade || trade.status !== 'pending') throw new Error('Trade is no longer pending.');

      if (action === 'cancel') {
        if (participant.team_code !== trade.proposer_team) {
          throw new Error('Only the proposing team can cancel this trade.');
        }
        await query("UPDATE trades SET status = 'cancelled', resolved_at = NOW() WHERE id = $1", [trade.id]);
        await this.addSystemMessage(room.id, `${TEAM_MAP[trade.proposer_team].city} cancelled their trade offer.`);
        await this.broadcastState(code);
        return;
      }

      if (participant.team_code !== trade.target_team) {
        throw new Error('Only the receiving team owner can accept or reject this trade.');
      }

      if (action === 'reject') {
        await query("UPDATE trades SET status = 'rejected', resolved_at = NOW() WHERE id = $1", [trade.id]);
        await this.addSystemMessage(
          room.id,
          `${TEAM_MAP[trade.target_team].city} rejected the trade from ${TEAM_MAP[trade.proposer_team].city}.`
        );
        await this.broadcastState(code);
        return;
      }

      if (action === 'accept') {
        const transactionId = randomUUID();

        await withTransaction(async (client) => {
          // 1. Lock the trade row and enforce strict idempotency
          const lockedTradeRes = await client.query(
            'SELECT * FROM trades WHERE id = $1 AND room_id = $2 FOR UPDATE',
            [tradeId, room.id]
          );
          const lockedTrade = lockedTradeRes.rows[0];
          if (!lockedTrade || lockedTrade.status !== 'pending' || lockedTrade.settled_at) {
            throw new Error('Trade has already been processed.');
          }

          // 2. Lock both team rows in deterministic order to prevent deadlocks
          const teamCodesSorted = [lockedTrade.proposer_team, lockedTrade.target_team].sort();
          const lockedTeamsRes = await client.query(
            'SELECT * FROM room_teams WHERE room_id = $1 AND team_code = ANY($2::text[]) FOR UPDATE',
            [room.id, teamCodesSorted]
          );
          const teamByCode = Object.fromEntries(lockedTeamsRes.rows.map((t) => [t.team_code, t]));
          const proposerTeam = teamByCode[lockedTrade.proposer_team];
          const targetTeam = teamByCode[lockedTrade.target_team];
          if (!proposerTeam || !targetTeam) {
            throw new Error('One of the trading teams could not be found.');
          }

          // 3. Lock all sold players on both squads to guarantee atomic ownership & original price lookup
          const [proposerSquadRes, targetSquadRes] = await Promise.all([
            client.query(
              `SELECT rp.*, p.is_overseas, p.name
               FROM room_players rp
               JOIN players p ON p.id = rp.player_id
               WHERE rp.room_id = $1 AND rp.team_code = $2 AND rp.status = 'sold'
               FOR UPDATE OF rp`,
              [room.id, lockedTrade.proposer_team]
            ),
            client.query(
              `SELECT rp.*, p.is_overseas, p.name
               FROM room_players rp
               JOIN players p ON p.id = rp.player_id
               WHERE rp.room_id = $1 AND rp.team_code = $2 AND rp.status = 'sold'
               FOR UPDATE OF rp`,
              [room.id, lockedTrade.target_team]
            )
          ]);

          // 4. Validate ownership, squad/overseas limits, and purse settlement using locked state
          const check = validateTrade({
            room,
            proposerTeam,
            targetTeam,
            proposerSquad: proposerSquadRes.rows,
            targetSquad: targetSquadRes.rows,
            offerPlayerIds: lockedTrade.offer_player_ids,
            offerCash: lockedTrade.offer_cash,
            requestPlayerIds: lockedTrade.request_player_ids,
            requestCash: lockedTrade.request_cash
          });

          if (!check.valid) throw new Error(check.reason);

          const {
            offeredPlayersPrice,
            requestedPlayersPrice,
            proposerNetDelta,
            targetNetDelta
          } = check.settlement;

          const proposerPurseBefore = proposerTeam.remaining_purse;
          const targetPurseBefore = targetTeam.remaining_purse;
          const proposerPurseAfter = proposerPurseBefore + proposerNetDelta;
          const targetPurseAfter = targetPurseBefore + targetNetDelta;

          // 5. Mark trade accepted atomically (idempotency guard)
          const acceptRes = await client.query(
            `UPDATE trades
             SET status = 'accepted', transaction_id = $1, settled_at = NOW(), resolved_at = NOW()
             WHERE id = $2 AND status = 'pending' AND settled_at IS NULL
             RETURNING *`,
            [transactionId, lockedTrade.id]
          );
          if (acceptRes.rowCount !== 1) {
            throw new Error('Trade has already been settled.');
          }

          // 6. Transfer player ownership (preserving original auction sold_price)
          if (lockedTrade.offer_player_ids.length > 0) {
            await client.query(
              `UPDATE room_players SET team_code = $1, available_for_trade = FALSE
               WHERE room_id = $2 AND player_id = ANY($3::int[]) AND team_code = $4`,
              [lockedTrade.target_team, room.id, lockedTrade.offer_player_ids, lockedTrade.proposer_team]
            );
          }
          if (lockedTrade.request_player_ids.length > 0) {
            await client.query(
              `UPDATE room_players SET team_code = $1, available_for_trade = FALSE
               WHERE room_id = $2 AND player_id = ANY($3::int[]) AND team_code = $4`,
              [lockedTrade.proposer_team, room.id, lockedTrade.request_player_ids, lockedTrade.target_team]
            );
          }

          // 7. Apply atomic purse updates (always enforcing spent_purse = 120 Cr - remaining_purse)
          await client.query(
            `UPDATE room_teams
             SET remaining_purse = remaining_purse + $1,
                 spent_purse = $4 - (remaining_purse + $1)
             WHERE room_id = $2 AND team_code = $3`,
            [proposerNetDelta, room.id, lockedTrade.proposer_team, AUCTION_CONSTANTS.STARTING_PURSE_LAKHS]
          );
          await client.query(
            `UPDATE room_teams
             SET remaining_purse = remaining_purse + $1,
                 spent_purse = $4 - (remaining_purse + $1)
             WHERE room_id = $2 AND team_code = $3`,
            [targetNetDelta, room.id, lockedTrade.target_team, AUCTION_CONSTANTS.STARTING_PURSE_LAKHS]
          );

          // 8. Record immutable transaction audit log with full player & price snapshots
          const offerPlayersSnapshot = proposerSquadRes.rows
            .filter((p) => lockedTrade.offer_player_ids.includes(p.player_id))
            .map((p) => ({
              player_id: p.player_id,
              name: p.name,
              original_price: p.sold_price,
              from_team: lockedTrade.proposer_team,
              to_team: lockedTrade.target_team
            }));
          const requestPlayersSnapshot = targetSquadRes.rows
            .filter((p) => lockedTrade.request_player_ids.includes(p.player_id))
            .map((p) => ({
              player_id: p.player_id,
              name: p.name,
              original_price: p.sold_price,
              from_team: lockedTrade.target_team,
              to_team: lockedTrade.proposer_team
            }));
          const cashDirection =
            lockedTrade.offer_cash > 0 && lockedTrade.request_cash === 0
              ? 'proposer_to_target'
              : lockedTrade.request_cash > 0 && lockedTrade.offer_cash === 0
              ? 'target_to_proposer'
              : lockedTrade.offer_cash > 0 || lockedTrade.request_cash > 0
              ? 'both'
              : 'none';

          await client.query(
            `INSERT INTO trade_transactions (
              room_id, trade_id, transaction_id, proposer_team, target_team,
              offer_players, request_players,
              offered_players_price, requested_players_price, offer_cash, request_cash, cash_direction,
              proposer_net_delta, target_net_delta,
              proposer_purse_before, proposer_purse_after,
              target_purse_before, target_purse_after
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
            [
              room.id, lockedTrade.id, transactionId, lockedTrade.proposer_team, lockedTrade.target_team,
              JSON.stringify(offerPlayersSnapshot), JSON.stringify(requestPlayersSnapshot),
              offeredPlayersPrice, requestedPlayersPrice, lockedTrade.offer_cash, lockedTrade.request_cash, cashDirection,
              proposerNetDelta, targetNetDelta,
              proposerPurseBefore, proposerPurseAfter,
              targetPurseBefore, targetPurseAfter
            ]
          );

          // 9. Cancel other pending trades involving any of the swapped players
          const allSwappedIds = [...lockedTrade.offer_player_ids, ...lockedTrade.request_player_ids];
          await client.query(
            `UPDATE trades SET status = 'cancelled', resolved_at = NOW()
             WHERE room_id = $1 AND status = 'pending' AND id != $2
             AND (offer_player_ids && $3::int[] OR request_player_ids && $3::int[])`,
            [room.id, lockedTrade.id, allSwappedIds]
          );

          const pCity = TEAM_MAP[lockedTrade.proposer_team].city;
          const tCity = TEAM_MAP[lockedTrade.target_team].city;
          const offerSummaryText = [
            ...offerPlayersSnapshot.map((p) => p.name),
            ...(lockedTrade.offer_cash > 0 ? [formatLakhs(lockedTrade.offer_cash)] : [])
          ].join(' + ');
          const requestSummaryText = [
            ...requestPlayersSnapshot.map((p) => p.name),
            ...(lockedTrade.request_cash > 0 ? [formatLakhs(lockedTrade.request_cash)] : [])
          ].join(' + ');

          let tradeChatMsg;
          if (offerPlayersSnapshot.length === 0 && requestPlayersSnapshot.length > 0) {
            tradeChatMsg = `${pCity} acquired ${requestSummaryText} from ${tCity} in an all-cash trade (${formatLakhs(requestedPlayersPrice)}).`;
          } else if (requestPlayersSnapshot.length === 0 && offerPlayersSnapshot.length > 0) {
            tradeChatMsg = `${pCity} sold ${offerSummaryText} to ${tCity} in an all-cash trade (${formatLakhs(offeredPlayersPrice)}).`;
          } else {
            tradeChatMsg = `${pCity} traded ${offerSummaryText} for ${requestSummaryText} with ${tCity}.`;
          }

          await this.addSystemMessage(room.id, tradeChatMsg, client);
        });

        await this.broadcastState(code);
      }
    });
  }

  async getWatchlist({ roomCode, sessionId }) {
    const code = roomCode.toUpperCase();
    const room = await this.getRoomByCode(code);
    if (!room) return [];

    const pRes = await query('SELECT * FROM participants WHERE room_id = $1 AND session_id = $2', [room.id, sessionId]);
    const participant = pRes.rows[0];
    if (!participant?.team_code) return [];

    const wlRes = await query(
      'SELECT player_id FROM watchlists WHERE room_id = $1 AND team_code = $2 ORDER BY created_at ASC',
      [room.id, participant.team_code]
    );
    return wlRes.rows.map((r) => r.player_id);
  }

  async toggleWatchlist({ roomCode, sessionId, playerId }) {
    const code = roomCode.toUpperCase();
    const room = await this.getRoomByCode(code);
    if (!room) throw new Error('Room not found.');

    const pRes = await query('SELECT * FROM participants WHERE room_id = $1 AND session_id = $2', [room.id, sessionId]);
    const participant = pRes.rows[0];
    if (!participant?.team_code) {
      throw new Error('Only team owners can use the private watchlist.');
    }

    const pid = Number(playerId);
    const existsRes = await query(
      'SELECT id FROM watchlists WHERE room_id = $1 AND team_code = $2 AND player_id = $3',
      [room.id, participant.team_code, pid]
    );

    if (existsRes.rows.length > 0) {
      await query('DELETE FROM watchlists WHERE id = $1', [existsRes.rows[0].id]);
    } else {
      await query(
        'INSERT INTO watchlists (room_id, team_code, player_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
        [room.id, participant.team_code, pid]
      );
    }

    return this.getWatchlist({ roomCode: code, sessionId });
  }

  async sendChatMessage({ roomCode, sessionId, message }) {
    const code = roomCode.toUpperCase();
    const cleanMsg = (message || '').trim().slice(0, 400);
    if (!cleanMsg) return;

    const room = await this.getRoomByCode(code);
    if (!room) return;

    const pRes = await query('SELECT * FROM participants WHERE room_id = $1 AND session_id = $2', [room.id, sessionId]);
    const p = pRes.rows[0];
    if (!p) return;

    const res = await query(
      `INSERT INTO chat_messages (room_id, sender_session_id, sender_name, team_code, is_system, message)
       VALUES ($1, $2, $3, $4, FALSE, $5) RETURNING *`,
      [room.id, sessionId, p.username, p.team_code, cleanMsg]
    );

    if (room.status === 'waiting' || room.status === 'countdown') {
      await this.touchWaitingRoom(code, room.id);
    }
    if (this.io) {
      this.io.to(code).emit('chat:message', res.rows[0]);
    }
  }

  async _verifyRoomIntegrity(client, room) {
    const teamsRes = await client.query('SELECT * FROM room_teams WHERE room_id = $1', [room.id]);
    if (teamsRes.rows.length !== TEAMS.length) {
      return { ok: false, reason: 'Missing franchise records' };
    }
    const teamByCode = Object.fromEntries(teamsRes.rows.map((t) => [t.team_code, t]));
    for (const t of teamsRes.rows) {
      if (t.remaining_purse < 0 || t.remaining_purse + t.spent_purse !== AUCTION_CONSTANTS.STARTING_PURSE_LAKHS) {
        return { ok: false, reason: `Inconsistent purse state on ${t.team_code}` };
      }
    }

    if (room.current_player_id) {
      const rpRes = await client.query(
        'SELECT status FROM room_players WHERE room_id = $1 AND player_id = $2',
        [room.id, room.current_player_id]
      );
      if (rpRes.rows.length !== 1 || rpRes.rows[0].status !== 'active') {
        return { ok: false, reason: 'Active player status mismatch' };
      }
      if (room.highest_bidder_team_code || room.current_bid > 0) {
        const leader = teamByCode[room.highest_bidder_team_code];
        if (!leader || room.current_bid <= 0 || leader.remaining_purse < room.current_bid) {
          return { ok: false, reason: 'Highest bid state cannot be verified' };
        }
      }
    }
    return { ok: true };
  }

  /**
   * Re-schedules active auction, countdown, and cleanup timers from PostgreSQL
   * after a server restart so live/paused rooms recover seamlessly and atomically.
   */
  async recoverActiveTimers() {
    await this.sweepIdleWaitingRooms();
    if (!this.idleSweepInterval) {
      this.idleSweepInterval = setInterval(() => {
        this.sweepIdleWaitingRooms().catch((e) => console.error('Periodic idle room sweep error:', e));
      }, 60 * 1000);
      this.idleSweepInterval.unref?.();
    }

    const res = await query(
      "SELECT * FROM rooms WHERE status IN ('waiting', 'countdown', 'live', 'paused', 'results') OR cleanup_at IS NOT NULL"
    );

    const now = Date.now();
    for (const room of res.rows) {
      if (room.status === 'waiting' || room.status === 'countdown') {
        const lastActiveMs = new Date(room.last_activity_at || room.created_at).getTime();
        const remainingIdleMs = AUCTION_CONSTANTS.IDLE_WAITING_ROOM_MS - (now - lastActiveMs);
        this.scheduleIdleWaitingCleanup(room.code, Math.max(1000, remainingIdleMs));
      }
      if (room.cleanup_at) {
        const delay = Math.max(500, new Date(room.cleanup_at).getTime() - now);
        const timer = setTimeout(() => {
          this.deleteRoom(room.code).catch((e) => console.error('Recovered cleanup error:', e));
        }, delay);
        this.cleanupTimers.set(room.code, timer);
      }

      if (room.status === 'countdown' && room.phase_ends_at) {
        const delay = Math.max(500, new Date(room.phase_ends_at).getTime() - now);
        const timer = setTimeout(() => {
          this.withRoomLock(room.code, async () => {
            const latest = await this.getRoomByCode(room.code);
            if (latest && latest.status === 'countdown') {
              await this._startAuctionInternal(latest);
            }
          }).catch((e) => console.error('Recovered countdown error:', e));
        }, delay);
        this.countdownTimers.set(room.code, timer);
      } else if (room.status === 'live' || room.status === 'paused') {
        await withTransaction(async (client) => {
          const lockedRes = await client.query('SELECT * FROM rooms WHERE id = $1 FOR UPDATE', [room.id]);
          const locked = lockedRes.rows[0];
          if (!locked || (locked.status !== 'live' && locked.status !== 'paused')) return;

          const check = await this._verifyRoomIntegrity(client, locked);
          if (!check.ok) {
            const fallbackMs = locked.paused_remaining_ms || 5000;
            await client.query(
              "UPDATE rooms SET status = 'paused', phase_ends_at = NULL, paused_remaining_ms = $1 WHERE id = $2",
              [fallbackMs, locked.id]
            );
            this.pausedRemainingMs.set(locked.code, fallbackMs);
            await this.addSystemMessage(
              locked.id,
              `Recovery safety pause (${check.reason}). Host please review and resume.`,
              client
            );
            return;
          }

          if (locked.status === 'paused') {
            this.pausedRemainingMs.set(locked.code, locked.paused_remaining_ms || 5000);
            await this.addSystemMessage(locked.id, 'Auction state restored automatically (paused).', client);
          } else if (locked.current_player_id) {
            const rawRem = locked.phase_ends_at ? new Date(locked.phase_ends_at).getTime() - now : 3000;
            const delay = Math.max(3000, rawRem);
            if (rawRem < 3000) {
              const newEndsAt = new Date(now + delay);
              await client.query('UPDATE rooms SET phase_ends_at = $1 WHERE id = $2', [newEndsAt, locked.id]);
            }
            this._schedulePlayerResolution(locked.code, delay);
            await this.addSystemMessage(locked.id, 'Auction state restored automatically after restart.', client);
          } else {
            const timer = setTimeout(() => {
              this.withRoomLock(locked.code, async () => {
                await this._advanceToNextPlayer(locked.code);
              }).catch((e) => console.error('Recovered advance error:', e));
            }, 1000);
            this.auctionTimers.set(locked.code, timer);
            await this.addSystemMessage(locked.id, 'Auction state restored automatically.', client);
          }
        });
      }
    }
    if (res.rows.length > 0) {
      console.log(`Recovered timers for ${res.rows.length} active room(s).`);
    }
  }
}

export const roomManager = new RoomManager();
