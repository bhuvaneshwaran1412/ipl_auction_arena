import { pool } from '../db/pool.js';
import { runMigrations } from '../db/migrate.js';
import { runBackup } from './backupService.js';

async function main() {
  await runMigrations();
  const maxAttempts = 3;
  let lastErr;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await runBackup({ triggerType: 'auto', avoidLiveLoad: true });
      if (res.skipped) {
        console.log('Backup deferred because a live auction is currently active.');
      } else {
        console.log(`Backup verified: ${res.filename} (${res.sizeBytes} bytes, sha256=${res.sha256})`);
      }
      await pool.end();
      process.exit(0);
    } catch (err) {
      lastErr = err;
      console.error(`Backup attempt ${attempt}/${maxAttempts} failed:`, err.message);
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 2000 * attempt));
      }
    }
  }

  await pool.end();
  console.error('All backup retries failed:', lastErr?.message);
  process.exit(1);
}

main();
