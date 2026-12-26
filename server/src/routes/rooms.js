import express from 'express';
import { query } from '../db/pool.js';
import { roomManager } from '../engine/roomManager.js';

const router = express.Router();

router.get('/health', (req, res) => {
  res.json({ ok: true, service: 'ipl-auction-arena', timestamp: new Date().toISOString() });
});

router.get('/rooms/public', async (req, res) => {
  try {
    const data = await roomManager.getPublicRooms();
    res.json(data);
  } catch (err) {
    console.error('Error fetching public rooms:', err);
    res.status(500).json({ error: 'Failed to load public rooms.' });
  }
});

router.post('/rooms', async (req, res) => {
  try {
    const { type, sessionId, username } = req.body;
    if (!sessionId) {
      return res.status(400).json({ error: 'Session ID is required.' });
    }
    const state = await roomManager.createRoom({ type, sessionId, username });
    res.status(201).json({ code: state.room.code, state });
  } catch (err) {
    console.error('Error creating room:', err);
    res.status(500).json({ error: err.message || 'Failed to create room.' });
  }
});

router.get('/rooms/:code', async (req, res) => {
  try {
    const room = await roomManager.getRoomByCode(req.params.code);
    if (!room) {
      return res.status(404).json({ error: 'Room not found or has expired.' });
    }
    res.json({ exists: true, code: room.code, type: room.type, status: room.status });
  } catch (err) {
    console.error('Error checking room:', err);
    res.status(500).json({ error: 'Failed to check room.' });
  }
});

router.get('/visitors', async (req, res) => {
  try {
    const r = await query("SELECT total_visitors FROM site_stats WHERE id = 'global'");
    res.json({ totalVisitors: Number(r.rows[0]?.total_visitors || 0) });
  } catch (err) {
    console.error('Error fetching visitors:', err);
    res.status(500).json({ error: 'Failed to load visitor count.' });
  }
});

router.post('/visitors/ping', async (req, res) => {
  try {
    const cleanDevice = String(req.body?.deviceId || '').trim().slice(0, 128);
    if (!cleanDevice) {
      const r = await query("SELECT total_visitors FROM site_stats WHERE id = 'global'");
      return res.json({ totalVisitors: Number(r.rows[0]?.total_visitors || 0), counted: false });
    }
    const r = await query(
      `WITH ins AS (
         INSERT INTO site_visitors (day_key, device_id)
         VALUES ((NOW() AT TIME ZONE 'Asia/Kolkata')::date, $1)
         ON CONFLICT (day_key, device_id) DO NOTHING
         RETURNING 1
       ),
       upd AS (
         UPDATE site_stats
         SET total_visitors = total_visitors + (SELECT COUNT(*) FROM ins),
             updated_at = NOW()
         WHERE id = 'global'
         RETURNING total_visitors
       )
       SELECT total_visitors, (SELECT COUNT(*) > 0 FROM ins) AS counted FROM upd`,
      [cleanDevice]
    );
    res.json({
      totalVisitors: Number(r.rows[0]?.total_visitors || 0),
      counted: Boolean(r.rows[0]?.counted)
    });
  } catch (err) {
    console.error('Error recording visitor:', err);
    res.status(500).json({ error: 'Failed to record visitor.' });
  }
});

export default router;
