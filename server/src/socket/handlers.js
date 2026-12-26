import { roomManager } from '../engine/roomManager.js';

export const ALLOWED_REACTIONS = new Set(['🔥', '👏', '😂', '😱', '💸', '❤️']);

export function createReactionLimiter({ maxPerSec = 5, windowMs = 1000 } = {}) {
  const buckets = new Map();
  return {
    allow(userKey, now = Date.now()) {
      const prev = buckets.get(userKey) || [];
      const recent = prev.filter((t) => now - t < windowMs);
      if (recent.length >= maxPerSec) {
        buckets.set(userKey, recent);
        return false;
      }
      recent.push(now);
      buckets.set(userKey, recent);
      if (buckets.size > 1000) {
        for (const [k, times] of buckets.entries()) {
          if (times.every((t) => now - t >= windowMs)) buckets.delete(k);
        }
      }
      return true;
    },
    clear(userKey) {
      buckets.delete(userKey);
    }
  };
}

export function registerSocketHandlers(io) {
  roomManager.setIO(io);
  const reactionLimiter = createReactionLimiter({ maxPerSec: 5, windowMs: 1000 });

  io.on('connection', (socket) => {
    const emitError = (cb, err) => {
      const msg = err?.message || 'Action failed.';
      if (typeof cb === 'function') cb({ ok: false, error: msg });
      else socket.emit('action:error', { error: msg });
    };

    const wrap = (fn) => async (payload = {}, cb) => {
      try {
        if (roomManager.isRestoring) {
          throw new Error('Database restore in progress. Please wait.');
        }
        const result = await fn(payload);
        if (typeof cb === 'function') cb({ ok: true, data: result });
      } catch (err) {
        emitError(cb, err);
      }
    };

    socket.on('room:join', wrap(async ({ roomCode, sessionId, deviceId, username }) => {
      if (!roomCode || !sessionId) throw new Error('Room code and session ID are required.');
      const code = roomCode.toUpperCase();

      if (socket.data.roomCode && socket.data.roomCode !== code) {
        socket.leave(socket.data.roomCode);
      }

      const resolvedDeviceId = String(deviceId || '').trim();
      const state = await roomManager.joinRoom({
        roomCode: code,
        sessionId,
        deviceId: resolvedDeviceId,
        username
      });

      socket.data.roomCode = code;
      socket.data.sessionId = sessionId;
      socket.data.deviceId = resolvedDeviceId;
      socket.data.joinStamp = Date.now();
      socket.join(code);

      return state;
    }));

    socket.on('room:leave', wrap(async () => {
      const { roomCode, sessionId } = socket.data;
      if (!roomCode || !sessionId) return;
      socket.leave(roomCode);
      socket.data.roomCode = null;
      const remaining = await io.in(roomCode).fetchSockets();
      const stillConnected = remaining.some((s) => s.data.sessionId === sessionId);
      if (!stillConnected) {
        await roomManager.handleDisconnect({ roomCode, sessionId });
      }
    }));

    socket.on('team:select', wrap(async ({ teamCode }) => {
      await roomManager.selectTeam({
        roomCode: socket.data.roomCode,
        sessionId: socket.data.sessionId,
        teamCode
      });
    }));

    socket.on('team:leave', wrap(async () => {
      await roomManager.leaveTeam({
        roomCode: socket.data.roomCode,
        sessionId: socket.data.sessionId
      });
    }));

    socket.on('host:cohost', wrap(async ({ targetSessionId }) => {
      await roomManager.appointCoHost({
        roomCode: socket.data.roomCode,
        sessionId: socket.data.sessionId,
        targetSessionId
      });
    }));

    socket.on('host:kick', wrap(async ({ targetSessionId }) => {
      const code = socket.data.roomCode;
      const res = await roomManager.kickParticipant({
        roomCode: code,
        sessionId: socket.data.sessionId,
        targetSessionId
      });
      if (code && res) {
        const sockets = await io.in(code).fetchSockets();
        for (const s of sockets) {
          if (
            s.data.sessionId === res.kickedSessionId ||
            (res.kickedDeviceId && s.data.deviceId === res.kickedDeviceId)
          ) {
            s.leave(code);
            s.data.roomCode = null;
          }
        }
      }
    }));

    socket.on('host:settings', wrap(async ({ settings }) => {
      await roomManager.updateSettings({
        roomCode: socket.data.roomCode,
        sessionId: socket.data.sessionId,
        settings
      });
    }));

    socket.on('auction:start', wrap(async () => {
      await roomManager.startAuction({
        roomCode: socket.data.roomCode,
        sessionId: socket.data.sessionId
      });
    }));

    socket.on('auction:cancelCountdown', wrap(async () => {
      await roomManager.cancelCountdown({
        roomCode: socket.data.roomCode,
        sessionId: socket.data.sessionId
      });
    }));

    socket.on('auction:pause', wrap(async () => {
      await roomManager.pauseAuction({
        roomCode: socket.data.roomCode,
        sessionId: socket.data.sessionId
      });
    }));

    socket.on('auction:resume', wrap(async () => {
      await roomManager.resumeAuction({
        roomCode: socket.data.roomCode,
        sessionId: socket.data.sessionId
      });
    }));

    socket.on('auction:end', wrap(async () => {
      await roomManager.endAuction({
        roomCode: socket.data.roomCode,
        sessionId: socket.data.sessionId
      });
    }));

    socket.on('auction:restartBid', wrap(async () => {
      await roomManager.restartBid({
        roomCode: socket.data.roomCode,
        sessionId: socket.data.sessionId
      });
    }));

    socket.on('auction:reauctionPlayer', wrap(async ({ playerId }) => {
      await roomManager.reauctionPlayer({
        roomCode: socket.data.roomCode,
        sessionId: socket.data.sessionId,
        playerId
      });
    }));

    socket.on('auction:bid', wrap(async ({ bidAmount }) => {
      await roomManager.placeBid({
        roomCode: socket.data.roomCode,
        sessionId: socket.data.sessionId,
        bidAmount
      });
    }));

    socket.on('trade:toggleAvailability', wrap(async ({ playerId }) => {
      await roomManager.toggleTradeAvailability({
        roomCode: socket.data.roomCode,
        sessionId: socket.data.sessionId,
        playerId
      });
    }));

    socket.on('trade:propose', wrap(async (payload) => {
      await roomManager.proposeTrade({
        roomCode: socket.data.roomCode,
        sessionId: socket.data.sessionId,
        ...payload
      });
    }));

    socket.on('trade:respond', wrap(async ({ tradeId, action }) => {
      await roomManager.respondTrade({
        roomCode: socket.data.roomCode,
        sessionId: socket.data.sessionId,
        tradeId,
        action
      });
    }));

    socket.on('chat:send', wrap(async ({ message }) => {
      await roomManager.sendChatMessage({
        roomCode: socket.data.roomCode,
        sessionId: socket.data.sessionId,
        message
      });
    }));

    socket.on('watchlist:get', wrap(async () => {
      const playerIds = await roomManager.getWatchlist({
        roomCode: socket.data.roomCode,
        sessionId: socket.data.sessionId
      });
      return { playerIds };
    }));

    socket.on('watchlist:toggle', wrap(async ({ playerId }) => {
      const playerIds = await roomManager.toggleWatchlist({
        roomCode: socket.data.roomCode,
        sessionId: socket.data.sessionId,
        playerId
      });
      return { playerIds };
    }));

    socket.on('awards:control', wrap(async ({ action }) => {
      await roomManager.controlAwards({
        roomCode: socket.data.roomCode,
        sessionId: socket.data.sessionId,
        action
      });
    }));

    socket.on('reaction:send', ({ emoji } = {}, cb) => {
      const { roomCode, sessionId } = socket.data;
      if (!roomCode || !sessionId) {
        if (typeof cb === 'function') cb({ ok: false, error: 'Join a room first.' });
        return;
      }
      if (!ALLOWED_REACTIONS.has(emoji)) {
        if (typeof cb === 'function') cb({ ok: false, error: 'Unsupported reaction.' });
        return;
      }
      const key = `${roomCode}:${sessionId}`;
      if (!reactionLimiter.allow(key)) {
        if (typeof cb === 'function') cb({ ok: false, error: 'Reaction rate limit exceeded (max 5/sec).' });
        return;
      }
      io.to(roomCode).emit('reaction:burst', {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        emoji,
        drift: Math.round((Math.random() - 0.5) * 44)
      });
      if (typeof cb === 'function') cb({ ok: true });
    });

    socket.on('disconnect', async () => {
      const { roomCode, sessionId } = socket.data;
      if (roomCode && sessionId) {
        reactionLimiter.clear(`${roomCode}:${sessionId}`);
        try {
          const remaining = await io.in(roomCode).fetchSockets();
          const stillConnected = remaining.some((s) => s.data.sessionId === sessionId);
          if (!stillConnected) {
            await roomManager.handleDisconnect({ roomCode, sessionId });
          }
        } catch (err) {
          console.error('Disconnect handler error:', err);
        }
      }
    });
  });
}
