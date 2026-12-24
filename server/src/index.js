import http from 'http';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { Server } from 'socket.io';
import roomsRouter from './routes/rooms.js';
import adminBackupRouter from './routes/adminBackup.js';
import { registerSocketHandlers } from './socket/handlers.js';
import { roomManager } from './engine/roomManager.js';
import { runMigrations } from './db/migrate.js';
import { seedPlayers } from './db/seed.js';
import { syncPlayerTiersAndRashid } from './db/syncTiers.js';
import { query } from './db/pool.js';

dotenv.config();

const app = express();
const server = http.createServer(app);

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim());

app.use(cors({
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
      cb(null, true);
    } else {
      cb(null, true); // Allow preview/mobile origins cleanly
    }
  },
  credentials: true
}));
app.use(express.json({ limit: '25mb' }));

app.use('/api/admin/backups', adminBackupRouter);
app.use('/api', (req, res, next) => {
  if (roomManager.isRestoring && req.path !== '/health') {
    return res.status(503).json({ error: 'Database restore in progress. Please retry in a few seconds.' });
  }
  next();
}, roomsRouter);

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  pingInterval: 20000,
  pingTimeout: 25000
});

registerSocketHandlers(io);

const PORT = process.env.PORT || 5000;

async function bootstrap() {
  try {
    await runMigrations();
    const countRes = await query('SELECT COUNT(*)::int AS cnt FROM players');
    if (countRes.rows[0].cnt === 0) {
      await seedPlayers({ enrich: false });
    }
    await syncPlayerTiersAndRashid();
    await roomManager.recoverActiveTimers();
  } catch (err) {
    console.warn('Database startup warning (check DATABASE_URL):', err.message);
  }

  server.listen(PORT, () => {
    console.log(`IPL Auction Arena server running on port ${PORT}`);
  });
}

bootstrap();
