# IPL Auction Arena

A real-time multiplayer IPL cricket auction platform built for mobile and desktop.

## Features

- **No Signup Required**: Instant guest access with persistent session IDs and automatic reconnection.
- **Public & Private Rooms**: Auto-generated 6-character room codes, permanent invite links, WhatsApp/native mobile share, and a live public room browser (Waiting & Playing rooms).
- **10 Official IPL Franchises**: City identities, franchise colors, fixed ₹120 Cr starting purse, and fixed maximum 8 overseas players per squad.
- **Host & Co-Host Controls**: Appoint/remove co-host, kick participants, customize timer/squad limits/late joining, pause/resume, host-only **Restart Bid** (resets current player back to base price), end auction, and automatic 1-minute host transfer on disconnect.
- **Spectator Mode**: Watch live bidding, inspect squads, view purses and trades, chat, and claim an available team anytime (when late join is enabled).
- **310-Player Database Across 31 Sets**: Preserves set and player order with permitted player photos (and default avatar fallback), plus a searchable/filterable Sets modal (`Upcoming`, `Sold`, `Unsold`).
- **Server-Authoritative Bidding**: Fixed automatic increments (`₹25L` / `₹15L` / `₹10L`), synchronized countdowns (10s default, 3s accelerated), unsold-player round, minimum-squad completion phase, and strict server-side purse/squad/overseas validation.
- **Live Trade Board**: Player-for-player and player+cash trades, counteroffers, trade-availability toggles, and atomic validation.
- **Common Room Chat & System Feed**: Real-time chat and live auction activity stream saved per active room.
- **Results & Squad Exports**: 10-minute read-only results mode displaying all teams equally with **Text**, **PNG Image**, and **PDF** squad downloads.
- **Mobile-First & Custom Preferences**: Thumb-zone bottom bid dock, 1-tap all-franchise purse overview, optional sound effects (OFF by default), Dark/Light theme switch, and PWA home-screen install support.
