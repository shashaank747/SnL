# 🐍 Snake & Ladder — Multiplayer 3D Board Game 🪜

A real-time multiplayer **Snake and Ladder** web game with a 3D tabletop board, volumetric 3D SVG snakes and ladders, a flying 3D dice animation, and a non-scrollable single-viewport layout.

---

## ✨ Features

- **Real-Time Multiplayer (2–4 Players)**: Create a private room with a unique 6-character Room ID, share it with friends, and play together in sync via **Socket.IO**.
- **Local Pass & Play Mode**: Play with 2–4 players on the same device instantly via **Play Now (Local)**.
- **3D Tabletop Board (1–100 Zigzag)**:
  - Perspective-tilted 3D board with beveled tiles and raised tokens.
  - Volumetric 3D snakes with cast shadows, scale patterns, sculpted viper heads, glowing eyes, and flicking tongues.
  - 3D wooden ladders with drop shadows and specular highlights.
  - Non-overlapping token positioning and clearly marked **START (1)** and **WIN (100)** squares.
- **Flying 3D Virtual Dice**:
  - 6-sided CSS 3D cube that launches out from the tray, tumbles across the board with a moving ground shadow, lands facing the exact rolled number, and glides back.
  - Server-side cryptographically random dice generation (`crypto.randomInt`) to prevent cheating.
- **Classic Rules**:
  - Square-by-square animated token movement.
  - Automatic snake slide-downs and ladder climbs with toast notifications.
  - Extra turn on rolling a **6**.
  - Must land **exactly on square 100** to win.
  - Safe disconnect handling (auto-skips disconnected players and transfers host if needed).
- **Non-Scrollable Single-Viewport UI**: Fits the entire board, dice, players list, and activity log on one screen.

---

## 🛠️ Tech Stack

- **Frontend**: HTML5, CSS3 (3D Transforms & Animations), Vanilla ES6 JavaScript, SVG
- **Backend**: Node.js, Express.js, Socket.IO
- **Storage**: In-memory room & history store (with optional `.env` variables for Supabase)

---

## 📁 Project Structure

```text
├── public/
│   ├── index.html        # Single-page views (Home, Setup, Lobby, Game, Modals)
│   ├── css/
│   │   └── styles.css    # 3D board, 3D dice, animations, non-scrollable layout
│   └── js/
│       ├── board.js      # 1–100 zigzag grid, 3D SVG snakes & ladders, tokens
│       └── app.js        # Socket.IO client, local mode, flying dice & UI state
├── server/
│   ├── index.js          # Express server, REST APIs, Socket.IO event handlers
│   ├── roomManager.js    # Rooms, turns, server dice rolls, snakes/ladders, wins
│   └── gameData.js       # Predefined snakes, ladders, avatars, and colors
├── .env.example
├── .gitignore
└── package.json
```

---

## 🚀 Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) v18 or higher

### Installation & Run

```bash
# 1. Clone the repository
git clone https://github.com/shashaank747/SnL.git
cd SnL

# 2. Install dependencies
npm install

# 3. Start the server
npm start
```

Open **http://localhost:3000** in your browser. Open multiple browser tabs to test real-time multiplayer, or click **Play Now (Local)** to play on one device.

### Development Mode

```bash
npm run dev
```

---

## 🗺️ Snakes & Ladders Map

| Type | Jumps |
| :--- | :--- |
| **Snakes** | `99 → 54`, `95 → 75`, `92 → 88`, `89 → 68`, `74 → 53`, `62 → 19`, `49 → 11`, `46 → 25`, `16 → 6` |
| **Ladders** | `2 → 38`, `7 → 14`, `8 → 31`, `15 → 26`, `21 → 42`, `28 → 84`, `36 → 44`, `51 → 67`, `71 → 91`, `78 → 98`, `87 → 94` |

---

## 🔌 API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Server health and online player count |
| `GET` | `/api/config` | Snakes, ladders, avatars, and color palettes |
| `GET` | `/api/rooms/:code` | Current state of a specific room |
| `GET` | `/api/history` | Recent completed game history |
