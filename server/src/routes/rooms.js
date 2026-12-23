import express from 'express';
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

export default router;
