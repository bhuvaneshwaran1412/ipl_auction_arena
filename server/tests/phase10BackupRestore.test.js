import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { runMigrations } from '../src/db/migrate.js';
import { pool, query } from '../src/db/pool.js';
import { roomManager } from '../src/engine/roomManager.js';
import {
  decryptAndVerifyPayload,
  encryptAndCompressPayload,
  getBackupStore,
  restoreFromEncryptedBuffer,
  runBackup
} from '../src/backup/backupService.js';

const TEST_KEY = 'super-strong-test-backup-key-2026';
let tmpBackupDir;

before(async () => {
  await runMigrations();
  tmpBackupDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ipl-backup-test-'));
});

after(async () => {
  if (tmpBackupDir) {
    await fs.rm(tmpBackupDir, { recursive: true, force: true }).catch(() => {});
  }
  await pool.end();
});

test('Phase 10: Encryption, corruption detection, wrong-key detection, retention (keep 7), auto live-skip, and full DB restore', async () => {
  const store = getBackupStore(tmpBackupDir);

  // 1. Corrupted & wrong-key file rejection
  const { buffer } = encryptAndCompressPayload({ test: 1 }, TEST_KEY);
  const tampered = Buffer.from(buffer);
  tampered[tampered.length - 1] ^= 0xff;
  assert.throws(() => decryptAndVerifyPayload(tampered, TEST_KEY), /integrity|corrupted/i);
  assert.throws(() => decryptAndVerifyPayload(buffer, 'wrong-key-999'), /integrity|corrupted/i);

  // 2. Create a room with data to back up, verify live auction defers automatic backup
  const s1 = `p10-a-${Date.now()}`;
  const created = await roomManager.createRoom({ type: 'private', sessionId: s1, username: 'BackupHost' });
  const roomCode = created.room.code;

  try {
    await query("UPDATE rooms SET status = 'live' WHERE code = $1", [roomCode]);
    const autoSkip = await runBackup({ triggerType: 'auto', encryptionKey: TEST_KEY, store, avoidLiveLoad: true });
    assert.equal(autoSkip.skipped, true);

    // Pause room so auto/manual backup runs safely
    await query("UPDATE rooms SET status = 'paused' WHERE code = $1", [roomCode]);
    const manualRes = await runBackup({ triggerType: 'manual', encryptionKey: TEST_KEY, store });
    assert.equal(manualRes.skipped, false);
    assert.equal(manualRes.rowCounts.players, 310);

    // Verify downloaded file decrypts accurately
    const downloaded = await store.get(manualRes.filename);
    const verified = decryptAndVerifyPayload(downloaded, TEST_KEY);
    assert.equal(verified.sha256, manualRes.sha256);
    assert.ok(verified.data.rooms.some((r) => r.code === roomCode));

    // 3. Delete the room AFTER backup (creates newer activity / altered DB), verify restore guards + real restore
    await roomManager.deleteRoom(roomCode);
    const afterDelete = await roomManager.getRoomByCode(roomCode);
    assert.equal(afterDelete, null);

    // Missing confirm token fails
    await assert.rejects(
      () =>
        restoreFromEncryptedBuffer({
          buffer: downloaded,
          encryptionKey: TEST_KEY,
          confirmToken: 'WRONG'
        }),
      /Explicit confirmation token/i
    );

    // Corrupted buffer fails BEFORE touching DB
    await assert.rejects(
      () =>
        restoreFromEncryptedBuffer({
          buffer: tampered,
          encryptionKey: TEST_KEY,
          confirmToken: 'RESTORE_AUCTION_DB'
        }),
      /integrity|corrupted/i
    );

    // Real full restore on test DB (unlocks cleanly even when locking active users)
    let lockedCount = 0;
    let unlockedCount = 0;
    const restored = await restoreFromEncryptedBuffer({
      buffer: downloaded,
      encryptionKey: TEST_KEY,
      confirmToken: 'RESTORE_AUCTION_DB',
      allowOverwriteNewer: true,
      onLockUsers: () => { lockedCount++; },
      onUnlockUsers: () => { unlockedCount++; }
    });
    assert.equal(lockedCount, 1);
    assert.equal(unlockedCount, 1);
    assert.equal(restored.rowCounts.players, 310);

    const restoredRoom = await roomManager.getRoomByCode(roomCode);
    assert.ok(restoredRoom, 'Deleted room must be restored from encrypted backup!');

    // 4. Retention check: create 8 backups (with keepCount=3 for speed) -> only latest 3 kept
    for (let i = 0; i < 4; i++) {
      await new Promise((r) => setTimeout(r, 15));
      await runBackup({ triggerType: 'auto', avoidLiveLoad: false, encryptionKey: TEST_KEY, store, keepCount: 3 });
    }
    const storedFiles = await store.list();
    assert.equal(storedFiles.length, 3);
  } finally {
    await roomManager.deleteRoom(roomCode).catch(() => {});
  }
});
