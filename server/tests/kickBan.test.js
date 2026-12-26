import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { runMigrations } from '../src/db/migrate.js';
import { pool } from '../src/db/pool.js';
import { roomManager } from '../src/engine/roomManager.js';

before(async () => {
  await runMigrations();
});

after(async () => {
  await pool.end();
});

test('Kicked participant cannot rejoin the same room via sessionId OR new sessionId on same deviceId, but can join other rooms', async () => {
  const hostSession = `kick-host-${Date.now()}`;
  const targetSession = `kick-user-${Date.now()}`;
  const targetDevice = `dev-xyz-${Date.now()}`;

  const r1 = await roomManager.createRoom({ type: 'private', sessionId: hostSession, username: 'HostK' });
  const r2 = await roomManager.createRoom({ type: 'private', sessionId: hostSession, username: 'HostK2' });
  const code1 = r1.room.code;
  const code2 = r2.room.code;

  try {
    await roomManager.joinRoom({
      roomCode: code1,
      sessionId: targetSession,
      deviceId: targetDevice,
      username: 'Troublemaker'
    });
    await roomManager.selectTeam({ roomCode: code1, sessionId: targetSession, teamCode: 'CSK' });

    const res = await roomManager.kickParticipant({
      roomCode: code1,
      sessionId: hostSession,
      targetSessionId: targetSession
    });
    assert.equal(res.kickedSessionId, targetSession);
    assert.equal(res.kickedDeviceId, targetDevice);

    // Same sessionId rejected
    await assert.rejects(
      () =>
        roomManager.joinRoom({
          roomCode: code1,
          sessionId: targetSession,
          deviceId: targetDevice,
          username: 'Troublemaker'
        }),
      /kicked/i
    );

    // New sessionId on same browser/deviceId STILL rejected for that room!
    await assert.rejects(
      () =>
        roomManager.joinRoom({
          roomCode: code1,
          sessionId: `new-sess-${Date.now()}`,
          deviceId: targetDevice,
          username: 'AliasName'
        }),
      /kicked/i
    );

    // Can still join a different room
    const otherState = await roomManager.joinRoom({
      roomCode: code2,
      sessionId: targetSession,
      deviceId: targetDevice,
      username: 'Troublemaker'
    });
    assert.equal(otherState.room.code, code2);
  } finally {
    await roomManager.deleteRoom(code1);
    await roomManager.deleteRoom(code2);
  }
});
