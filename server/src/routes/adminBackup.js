import crypto from 'crypto';
import express from 'express';
import {
  getBackupDashboard,
  getBackupStore,
  restoreFromEncryptedBuffer,
  runBackup
} from '../backup/backupService.js';
import { roomManager } from '../engine/roomManager.js';

const router = express.Router();

function timingSafeEqualStr(a = '', b = '') {
  const bufA = Buffer.from(String(a), 'utf-8');
  const bufB = Buffer.from(String(b), 'utf-8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function requireAdminSecret(req, res, next) {
  const configured = process.env.ADMIN_SECRET || '';
  if (!configured) {
    return res.status(503).json({ error: 'Admin backup access is not configured on this server.' });
  }
  const provided = req.headers['x-admin-secret'] || '';
  if (!timingSafeEqualStr(provided, configured)) {
    return res.status(401).json({ error: 'Unauthorized: invalid admin secret.' });
  }
  next();
}

router.use(requireAdminSecret);

router.get('/', async (req, res) => {
  try {
    const dashboard = await getBackupDashboard();
    res.json(dashboard);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/run', async (req, res) => {
  try {
    const result = await runBackup({ triggerType: 'manual', avoidLiveLoad: false });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/latest/download', async (req, res) => {
  try {
    const store = getBackupStore();
    const files = await store.list();
    if (files.length === 0) {
      return res.status(404).json({ error: 'No verified backup files available.' });
    }
    const latest = files[0];
    const buf = await store.get(latest);
    res.setHeader('Content-Disposition', `attachment; filename="${latest}"`);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.send(buf);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/restore', async (req, res) => {
  try {
    const { filename, base64Buffer, confirmToken, allowOverwriteNewer } = req.body || {};
    let buffer;
    if (base64Buffer) {
      buffer = Buffer.from(base64Buffer, 'base64');
    } else if (filename) {
      const store = getBackupStore();
      buffer = await store.get(filename);
    } else {
      return res.status(400).json({ error: 'Provide either filename or base64Buffer.' });
    }

    const result = await restoreFromEncryptedBuffer({
      buffer,
      confirmToken,
      allowOverwriteNewer: Boolean(allowOverwriteNewer),
      onLockUsers: () => {
        roomManager.isRestoring = true;
      },
      onUnlockUsers: () => {
        roomManager.isRestoring = false;
      }
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

export default router;
