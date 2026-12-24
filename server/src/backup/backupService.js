import crypto from 'crypto';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import { query, withTransaction } from '../db/pool.js';

export const BACKUP_TABLES = [
  'players',
  'rooms',
  'participants',
  'room_teams',
  'room_players',
  'bids',
  'trades',
  'trade_transactions',
  'watchlists',
  'chat_messages'
];

const DEFAULT_LOCAL_BACKUP_DIR = path.join(os.tmpdir(), 'ipl-auction-arena-backups');
const JSONB_COLS = new Set([
  'settings',
  'set_order_list',
  'awards_data',
  'awards_state',
  'offer_players',
  'request_players'
]);

function deriveKey(secret) {
  if (!secret || secret.length < 8) {
    throw new Error('BACKUP_ENCRYPTION_KEY (min 8 chars) is required.');
  }
  return crypto.scryptSync(secret, 'ipl-auction-arena-backup-salt-v1', 32);
}

export function encryptAndCompressPayload(payloadObj, encryptionKey) {
  const jsonStr = JSON.stringify(payloadObj);
  const sha256 = crypto.createHash('sha256').update(jsonStr).digest('hex');
  const envelope = JSON.stringify({ ...payloadObj, sha256 });
  const compressed = zlib.gzipSync(Buffer.from(envelope, 'utf-8'));

  const key = deriveKey(encryptionKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(compressed), cipher.final()]);
  const authTag = cipher.getAuthTag();

  // Magic header "IPLB1" (5 bytes) + iv (12) + tag (16) + ciphertext
  const magic = Buffer.from('IPLB1', 'ascii');
  return {
    buffer: Buffer.concat([magic, iv, authTag, encrypted]),
    sha256
  };
}

export function decryptAndVerifyPayload(buffer, encryptionKey) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 34) {
    throw new Error('Corrupted or truncated backup file.');
  }
  const magic = buffer.subarray(0, 5).toString('ascii');
  if (magic !== 'IPLB1') {
    throw new Error('Invalid backup file format header.');
  }
  const iv = buffer.subarray(5, 17);
  const authTag = buffer.subarray(17, 33);
  const ciphertext = buffer.subarray(33);

  const key = deriveKey(encryptionKey);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);

  let decompressed;
  try {
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    decompressed = zlib.gunzipSync(decrypted);
  } catch {
    throw new Error('Backup integrity check failed (corrupted data or wrong encryption key).');
  }

  const parsed = JSON.parse(decompressed.toString('utf-8'));
  const { sha256, ...rest } = parsed;
  const recomputed = crypto.createHash('sha256').update(JSON.stringify(rest)).digest('hex');
  if (!sha256 || sha256 !== recomputed) {
    throw new Error('Backup SHA-256 checksum mismatch.');
  }
  return { ...rest, sha256 };
}

class LocalExternalStore {
  constructor(dir) {
    this.dir = dir || process.env.BACKUP_DIR || DEFAULT_LOCAL_BACKUP_DIR;
    this.name = 'local_external';
  }
  async put(filename, buffer) {
    await fs.mkdir(this.dir, { recursive: true });
    await fs.writeFile(path.join(this.dir, filename), buffer);
  }
  async get(filename) {
    return fs.readFile(path.join(this.dir, filename));
  }
  async list() {
    await fs.mkdir(this.dir, { recursive: true });
    const files = await fs.readdir(this.dir);
    return files
      .filter((f) => f.endsWith('.iplb.enc'))
      .sort()
      .reverse();
  }
  async remove(filename) {
    await fs.unlink(path.join(this.dir, filename)).catch(() => {});
  }
}

class GitHubPrivateRepoStore {
  constructor({ repo, token, branch = 'main' }) {
    this.repo = repo;
    this.token = token;
    this.branch = branch;
    this.name = 'github_private_repo';
  }
  async _req(urlPath, opts = {}) {
    const res = await fetch(`https://api.github.com/repos/${this.repo}/contents/${urlPath}`, {
      ...opts,
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'ipl-auction-arena-backup',
        ...(opts.headers || {})
      }
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`GitHub backup store error (${res.status}): ${txt.slice(0, 160)}`);
    }
    return res.json();
  }
  async put(filename, buffer) {
    await this._req(`backups/${filename}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: `Backup ${filename}`,
        content: buffer.toString('base64'),
        branch: this.branch
      })
    });
  }
  async get(filename) {
    const data = await this._req(`backups/${filename}?ref=${this.branch}`);
    return Buffer.from(data.content, 'base64');
  }
  async list() {
    try {
      const items = await this._req(`backups?ref=${this.branch}`);
      if (!Array.isArray(items)) return [];
      return items
        .map((i) => i.name)
        .filter((f) => f.endsWith('.iplb.enc'))
        .sort()
        .reverse();
    } catch (err) {
      if (String(err.message).includes('(404)')) return [];
      throw err;
    }
  }
  async remove(filename) {
    const existing = await this._req(`backups/${filename}?ref=${this.branch}`);
    await this._req(`backups/${filename}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: `Prune old backup ${filename}`,
        sha: existing.sha,
        branch: this.branch
      })
    });
  }
}

export function getBackupStore(overrideDir) {
  if (overrideDir) return new LocalExternalStore(overrideDir);
  if (process.env.BACKUP_GITHUB_REPO && process.env.BACKUP_GITHUB_TOKEN) {
    return new GitHubPrivateRepoStore({
      repo: process.env.BACKUP_GITHUB_REPO,
      token: process.env.BACKUP_GITHUB_TOKEN,
      branch: process.env.BACKUP_GITHUB_BRANCH || 'main'
    });
  }
  return new LocalExternalStore();
}

export async function runBackup({
  triggerType = 'manual',
  encryptionKey = process.env.BACKUP_ENCRYPTION_KEY,
  store = getBackupStore(),
  avoidLiveLoad = triggerType === 'auto',
  keepCount = 7
} = {}) {
  if (avoidLiveLoad) {
    const liveRes = await query("SELECT COUNT(*)::int AS cnt FROM rooms WHERE status = 'live'");
    if (liveRes.rows[0].cnt > 0) {
      const skipRes = await query(
        `INSERT INTO backup_runs (trigger_type, status, storage_target, error_message)
         VALUES ($1, 'skipped', $2, 'Deferred because a live auction is active') RETURNING *`,
        [triggerType, store.name]
      );
      return { skipped: true, run: skipRes.rows[0] };
    }
  }

  let runRow;
  try {
    const ins = await query(
      `INSERT INTO backup_runs (trigger_type, status, storage_target) VALUES ($1, 'running', $2) RETURNING *`,
      [triggerType, store.name]
    );
    runRow = ins.rows[0];

    const data = {};
    const rowCounts = {};
    for (const tbl of BACKUP_TABLES) {
      const res = await query(`SELECT * FROM ${tbl} ORDER BY id ASC`);
      data[tbl] = res.rows;
      rowCounts[tbl] = res.rows.length;
    }

    const payload = {
      version: 1,
      createdAt: new Date().toISOString(),
      rowCounts,
      data
    };

    const { buffer, sha256 } = encryptAndCompressPayload(payload, encryptionKey);
    const stamp = payload.createdAt.replace(/[:.]/g, '-');
    const filename = `ipl-backup-${stamp}.iplb.enc`;

    await store.put(filename, buffer);

    // Read back and verify BEFORE deleting any older backups
    const readBack = await store.get(filename);
    const verified = decryptAndVerifyPayload(readBack, encryptionKey);
    if (verified.sha256 !== sha256) {
      throw new Error('Post-upload backup verification failed.');
    }

    const upd = await query(
      `UPDATE backup_runs
       SET status = 'success', filename = $1, checksum_sha256 = $2, size_bytes = $3, verified_at = NOW()
       WHERE id = $4 RETURNING *`,
      [filename, sha256, buffer.length, runRow.id]
    );

    // Prune older backups beyond keepCount (7) ONLY after verification succeeded
    const allFiles = await store.list();
    if (allFiles.length > keepCount) {
      for (const oldFile of allFiles.slice(keepCount)) {
        await store.remove(oldFile);
      }
    }

    return { skipped: false, filename, sha256, sizeBytes: buffer.length, rowCounts, run: upd.rows[0] };
  } catch (err) {
    if (runRow?.id) {
      await query(
        `UPDATE backup_runs SET status = 'failed', error_message = $1 WHERE id = $2`,
        [String(err.message || err).slice(0, 500), runRow.id]
      ).catch(() => {});
    }
    throw err;
  }
}

export async function restoreFromEncryptedBuffer({
  buffer,
  encryptionKey = process.env.BACKUP_ENCRYPTION_KEY,
  confirmToken,
  allowOverwriteNewer = false,
  onLockUsers,
  onUnlockUsers
}) {
  if (confirmToken !== 'RESTORE_AUCTION_DB') {
    throw new Error('Explicit confirmation token RESTORE_AUCTION_DB is required.');
  }

  // Verify integrity BEFORE locking users or touching DB
  const payload = decryptAndVerifyPayload(buffer, encryptionKey);
  if (!payload?.data || !payload?.rowCounts) {
    throw new Error('Backup payload structure is invalid.');
  }

  const backupTime = new Date(payload.createdAt).getTime();
  const newerRes = await query(
    `SELECT GREATEST(
       COALESCE((SELECT MAX(created_at) FROM rooms), '1970-01-01'::timestamptz),
       COALESCE((SELECT MAX(created_at) FROM bids), '1970-01-01'::timestamptz),
       COALESCE((SELECT MAX(created_at) FROM trades), '1970-01-01'::timestamptz)
     ) AS latest_activity`
  );
  const latestActivity = new Date(newerRes.rows[0].latest_activity).getTime();
  if (latestActivity > backupTime && !allowOverwriteNewer) {
    throw new Error('Database contains newer data than this backup. Pass explicit overwrite confirmation to proceed.');
  }

  onLockUsers?.();
  try {
    await withTransaction(async (client) => {
      await client.query(
        'TRUNCATE TABLE chat_messages, watchlists, trade_transactions, trades, bids, room_players, room_teams, participants, rooms, players RESTART IDENTITY CASCADE'
      );

      for (const tbl of BACKUP_TABLES) {
        const rows = payload.data[tbl] || [];
        if (rows.length === 0) continue;
        const cols = Object.keys(rows[0]);
        const colList = cols.map((c) => `"${c}"`).join(', ');

        // Insert in chunks of 100 rows cleanly
        for (let i = 0; i < rows.length; i += 100) {
          const chunk = rows.slice(i, i + 100);
          const params = [];
          const valuePlaceholders = chunk.map((row) => {
            const rowPlaceholders = cols.map((c) => {
              let val = row[c];
              if (val !== null && typeof val === 'object' && !(val instanceof Date)) {
                if (JSONB_COLS.has(c) || !Array.isArray(val)) {
                  val = JSON.stringify(val);
                }
              }
              params.push(val);
              return `$${params.length}`;
            });
            return `(${rowPlaceholders.join(', ')})`;
          });

          await client.query(
            `INSERT INTO ${tbl} (${colList}) OVERRIDING SYSTEM VALUE VALUES ${valuePlaceholders.join(', ')}`,
            params
          );
        }

        // Sync serial sequence safely
        await client.query(
          `SELECT setval(pg_get_serial_sequence('${tbl}', 'id'), COALESCE((SELECT MAX(id) FROM ${tbl}), 1), (SELECT COUNT(*) > 0 FROM ${tbl}))`
        );
      }

      // Post-restore row count verification inside transaction
      for (const tbl of BACKUP_TABLES) {
        const cntRes = await client.query(`SELECT COUNT(*)::int AS cnt FROM ${tbl}`);
        if (cntRes.rows[0].cnt !== (payload.rowCounts[tbl] || 0)) {
          throw new Error(`Post-restore verification mismatch on ${tbl}.`);
        }
      }

      await client.query(
        `INSERT INTO backup_runs (trigger_type, status, checksum_sha256, verified_at)
         VALUES ('restore', 'success', $1, NOW())`,
        [payload.sha256]
      );
    });

    return { restoredAt: new Date().toISOString(), rowCounts: payload.rowCounts, sha256: payload.sha256 };
  } finally {
    onUnlockUsers?.();
  }
}

export async function getBackupDashboard(store = getBackupStore()) {
  const [runsRes, files] = await Promise.all([
    query('SELECT id, trigger_type, status, filename, storage_target, checksum_sha256, size_bytes, error_message, verified_at, created_at FROM backup_runs ORDER BY created_at DESC LIMIT 20'),
    store.list().catch(() => [])
  ]);
  return {
    storageTarget: store.name,
    files,
    history: runsRes.rows,
    latestSuccess: runsRes.rows.find((r) => r.status === 'success' && r.trigger_type !== 'restore') || null
  };
}
