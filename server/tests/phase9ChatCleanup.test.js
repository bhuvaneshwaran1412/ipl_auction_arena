import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { runMigrations } from '../src/db/migrate.js';
import { pool, query } from '../src/db/pool.js';
import { roomManager } from '../src/engine/roomManager.js';

before(async () => {
  await runMigrations();
});

after(async () => {
  await pool.end();
});

test('Phase 9: createRoom deletes chat_messages older than 7 days without touching newer messages or other tables', async () => {
  const s1 = `p9-a-${Date.now()}`;
  const r1 = await roomManager.createRoom({ type: 'private', sessionId: s1, username: 'OldHost' });
  const r2Codes = [];

  try {
    const oldRes = await query(
      `INSERT INTO chat_messages (room_id, sender_name, is_system, message, created_at)
       VALUES ($1, 'OldUser', FALSE, '8 days old message', NOW() - INTERVAL '8 days') RETURNING id`,
      [r1.room.id]
    );
    const freshRes = await query(
      `INSERT INTO chat_messages (room_id, sender_name, is_system, message, created_at)
       VALUES ($1, 'FreshUser', FALSE, '1 day old message', NOW() - INTERVAL '1 day') RETURNING id`,
      [r1.room.id]
    );

    const r2 = await roomManager.createRoom({ type: 'private', sessionId: `p9-b-${Date.now()}`, username: 'NewHost' });
    r2Codes.push(r2.room.code);

    const oldCheck = await query('SELECT id FROM chat_messages WHERE id = $1', [oldRes.rows[0].id]);
    const freshCheck = await query('SELECT id FROM chat_messages WHERE id = $1', [freshRes.rows[0].id]);
    const roomCheck = await query('SELECT id FROM rooms WHERE id = $1', [r1.room.id]);

    assert.equal(oldCheck.rows.length, 0);
    assert.equal(freshCheck.rows.length, 1);
    assert.equal(roomCheck.rows.length, 1);
  } finally {
    await roomManager.deleteRoom(r1.room.code);
    for (const c of r2Codes) await roomManager.deleteRoom(c);
  }
});
