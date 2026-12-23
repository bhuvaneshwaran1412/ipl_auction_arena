# IPL Auction Arena

A real-time multiplayer IPL cricket auction platform built with **React**, **Tailwind CSS**, **Node.js**, **Express**, **Socket.IO**, and **PostgreSQL**.

---

## Features

- **No Signup Required**: Instant guest access with persistent `sessionId` and automatic reconnection.
- **Public & Private Rooms**: Auto-generated 6-character room codes, permanent invite links (`/?room=CODE`), public room discovery (Waiting & Playing).
- **10 Official IPL Franchises**: City names, franchise colors, ₹120 Cr fixed starting purse, max 8 overseas players.
- **Host, Co-Host & Spectator System**: Appoint/remove co-host, kick participants, automatic 1-minute host transfer on disconnect, and automatic host restoration on reconnect.
- **Server-Authoritative Bidding**: Fixed automatic bid increments (₹25L / ₹15L / ₹10L), synchronized countdown timers (10s default / 3s accelerated), race-condition locking, and strict purse/squad/overseas validation.
- **Accelerated, Unsold & Min-Squad Completion Phases**: Automated progression across sets, unsold rounds, and minimum-squad completion.
- **Live Trade Board**: Player-for-player and player+cash trades, counteroffers, availability toggles, and atomic server validation.
- **Common Room Chat & System Feed**: Real-time chat + system announcements saved per room.
- **Results & Downloads**: 10-minute read-only results mode with PNG Image and PDF squad downloads.
- **Optional Sound Effects & Dark/Light Mode**: Sound effects OFF by default; dark stadium theme by default.

---

## Local Development Setup

### Prerequisites
- Node.js v20+
- PostgreSQL (local or a free [Neon](https://neon.tech) database)

### 1. Configure Backend
```bash
cd server
cp .env.example .env
# Edit .env and set DATABASE_URL=postgresql://...
npm install
npm run migrate
```

### 2. Add Your Player Sets & Seed
Populate `server/data/players.seed.json` using this format (base prices in **Lakhs**, minimum `30`):
```json
{
  "sets": [
    {
      "name": "Marquee Set 1",
      "order": 1,
      "isAccelerated": false,
      "players": [
        { "name": "Player Name", "basePrice": 200 }
      ]
    }
  ]
}
```
Then run:
```bash
cd server
npm run seed
# Or to auto-enrich missing photos/nationality/roles from Wikipedia:
node src/db/seed.js --enrich
```

### 3. Run Backend & Frontend
In terminal 1:
```bash
cd server
npm run dev
```
In terminal 2:
```bash
cd client
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## ₹0 Deployment Guide (No Credit Card Required)

### 1. Database — Neon (Free Tier)
1. Sign up at [neon.tech](https://neon.tech) using GitHub or Google (no card required).
2. Create a project and copy the **Connection String** (`DATABASE_URL`).
   - **Limits**: 1 GB storage, 100 CU-hours/month, 5 GB egress/month. Scales to zero after 5 mins of inactivity (<1s wake-up).

### 2. Backend — Render (Free Web Service)
1. Push this repository to GitHub.
2. Sign up at [render.com](https://render.com) with GitHub (no card required).
3. Create a **New Web Service** connected to your repo:
   - **Root Directory**: `server`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Environment Variables**:
     - `DATABASE_URL` = your Neon connection string
     - `CLIENT_URL` = your Cloudflare Pages URL (or `*`)
     - `NODE_ENV` = `production`
   - **Limits**: 750 hours/month, 512 MB RAM. Spins down after 15 mins of zero traffic (~30–60s cold start for first visitor; active WebSocket connections keep it awake during auctions).

### 3. Frontend — Cloudflare Pages (Free Tier)
1. Sign up at [dash.cloudflare.com](https://dash.cloudflare.com) (no card required).
2. Go to **Workers & Pages** -> **Create** -> **Pages** -> **Connect to Git**.
3. Configure build:
   - **Root Directory**: `client`
   - **Build Command**: `npm run build`
   - **Build Output Directory**: `dist`
   - **Environment Variables**:
     - `VITE_API_URL` = `https://your-render-service.onrender.com`
     - `VITE_SOCKET_URL` = `https://your-render-service.onrender.com`
   - **Limits**: Unlimited static bandwidth, 500 builds/month.
