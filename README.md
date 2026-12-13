# Island Sniper Duel — Tactical Edition

**Island Sniper Duel — Tactical Edition** is a **9:16 portrait Web 3D turn-based sniper & hiding duel game** built with **Three.js, TypeScript, and Vite**.

Set across two opposing islands separated by water, canyon chasms, or neon harbor docks, two sharpshooters alternate between **zoomed sniper shooting** and **real-time beach hiding behind destructible cover**. Every half-turn is a psychological mind-game: when an opponent hides behind intact cover, they are **100% invisible**, and with **zero laser pointers or aim warnings**, neither side knows where the other is aiming or hiding until bullets shatter the wall or a greedy dash into the open exposes their position.

> **Technical Architecture & Engineering Spec**: See [docs/TECHNICAL_DOCUMENT.md](docs/TECHNICAL_DOCUMENT.md) for the full state-machine specification, coordinate & ballistics math, blind-guessing AI design, procedural cel-shaded character pipeline, and data schema.

---

## Core Gameplay Loop

```mermaid
flowchart LR
    Lobby["3D Lobby & Loadout"] --> VS["VS Matchmaking Card"]
    VS --> Shoot["Shooting Phase (Zoomed Scope)"]
    Shoot -->|"Hit / Out of Bullets"| Hide["Hiding Phase (Dodge & Collect Ammo)"]
    Hide -->|"Hit / Enemy Out of Bullets"| Shoot
    Shoot -->|"Enemy HP = 0"| Result["Victory & Foil Booster Loot"]
    Hide -->|"Player HP = 0"| Result
    Result --> Lobby
```

1. **Shooting Phase (`GUESS & FIRE!`)**
   - Zoom through a circular sniper optic across the water toward the rival's two destructible cover walls.
   - Rivals behind intact wall columns are completely concealed — watch for fleeting glimpses when they sprint across open lanes for ammo, blow holes through cover, detonate barrels, or switch to tactical rounds (`Pierce`, `Buster`, `Scatter`).
2. **Hiding Phase (`TIME TO HIDE`)**
   - Control your agent in third-person behind your own destructible walls (run laterally, crouch behind low bricks, crawl prone on the sand, or dive-roll across gaps).
   - **Greed vs. Survival**: Bullets for your next shooting turn, special rounds, medkits, wall-patch kits, and cash spawn in exposed beach lanes — dash out to stock up, or deploy a **Cardboard Decoy** to bait and waste the rival sniper's shots.

---

## Creative Tactical Elements

| System | Gameplay Impact |
| :--- | :--- |
| **True Two-Way Blind Cover** | Starting walls are **100% solid, windowless, and seam-free**. No laser pointers, no scope glints, and no AI wallhacks: shooters must deduce and guess hidden positions, while hiders never know where the crosshair is aimed. |
| **Cardboard Decoy & Dive-Roll** | Pop a spring-loaded **Cardboard Decoy** (`DECOY BAITED!`) to trick the opposing sniper into wasting ammo, or trigger an acrobatic **Dive-Roll** with brief evasion frames while crossing open beach gaps. |
| **Tactical Special Ammo** | Collect glowing beach rounds: **Armor-Piercing** (`[2] PIERCE` wall-bangs straight through intact brick for a `BLIND SHOT!`), **Bunker-Buster** (`[3] BUSTER` blasts a `3x3` crater in cover), and **Scatter Shot** (`[4] SCATTER` fires a 3-pellet horizontal spread for wide blind guesses). |
| **Tactical Limb Injuries** | Locational hits apply real duel debuffs: **Headshot** (`1.6x` critical damage), **Broken Arm** (`+85%` sniper scope sway on the victim's next shooting turn), and **Broken Leg** (`-35%` horizontal beach dodge speed). |
| **Multi-Material Cover & Props** | Walls combine **Wood Planks** (1 HP, splinters & allows bullet penetration), **Masonry Brick** (2 HP, cracks then shatters), and **Ricochet Steel Deflectors** (banks bullets inward behind cover for `RICOCHET!` shots), flanked by **Explosive Barrels** (`BARREL BLAST!`) and **Wall-Patch Pickups**. |
| **Real-Time 2P Online PvP + Solo VS AI** | Dual Lobby modes: play **Solo VS AI** against arena bots, or enter **2-Player Online PvP** over encrypted WebSockets (`wss://`) with **Quick Match**, **4-Digit Friend Room Codes**, **1-Click Invite Links (`?room=XXXX`)**, and **Fair Competitive vs. Full Gear** stats modes. |
| **Cel-Shaded Anime Agents & SVG Loadout** | Switch freely between **NOVA** and **KAI**, and manage gear in a **Visual Grouped Inventory** featuring custom colored SVG artwork across 4 distinct categories (`Weapons`, `Tops`, `Pants`, `Shoes`). |

---

## Arenas & Arcade Meta-Progression

Progress saves automatically in `localStorage`:

- **3 Escalating 3D Arena Biomes**:
  1. **Arena 1 — Sea Islands** (`0+` Trophies): Sunny turquoise lagoon, driftwood & masonry cover, red fuel barrels.
  2. **Arena 2 — Red Canyon Gorge** (`45+` Trophies): Desert sandstone mesas, wood-framed demolition cover, TNT crates.
  3. **Arena 3 — Neon Harbor Rooftops** (`110+` Trophies): Dusk cyberpunk container docks, reinforced ricochet steel plates, plasma cells.
- **Loadout Inventory**: Unlock, equip, and upgrade 12 weapons and outfits (*Island Carbine*, *Canyon Piercer*, *Neon Rail-Sniper*, *Striker Jacket*, *Crimson Trench*, *Phantom Exo-Coat*, *Mag-Lev Stompers*, and more).
- **Cover Wall Workshop**: Spend earned **Bricks** (`Tier 1 → Tier 5`) to reinforce your starting cover layout from penetrable wood planks into masonry brick and angled ricochet steel deflectors.
- **Foil Booster Packs & Tactical Tasks**: Rip open Common, Rare, and Epic foil packs (`TAP TO OPEN`) and complete tactical challenges (*Blind Shots*, *Limb Injuries*, *Decoy Baits*, *Barrel Blasts*).

---

## Controls

The game renders inside a responsive **9:16 mobile-arcade viewport** (full-screen on mobile browsers, centered arcade frame on desktop) with full touch and keyboard/mouse parity:

| Phase | Mobile / Touch | Desktop Keyboard & Mouse |
| :--- | :--- | :--- |
| **Shooting Phase** | **Press & drag anywhere** to aim scope • **Release finger to fire** (slide to bottom strip to cancel) • Tap `[1]–[4]` ammo pills | Press-drag-release with mouse or `WASD` / Arrow keys to aim + `Space` / `Enter` to fire • `1–4` keys switch ammo |
| **Hiding Phase** | **Touch & drag anywhere** for dynamic floating joystick (left/right = sprint, pull straight down = crouch / prone crawl) • **DIVE** & **DECOY** buttons | `A/D` or `←/→` run • `S/↓` crouch • `C` or `Left Ctrl` prone crawl • `Space` Dive-Roll • `E` Deploy Decoy |

---

## Tech Stack

- **3D Rendering**: [Three.js](https://threejs.org/) (procedural cel-shaded toon characters, destructible multi-material cover, dynamic biome props, slow-mo ragdoll impact camera)
- **Language & Build**: TypeScript (`strict: true`) + Vite
- **Audio**: Zero-dependency procedural Web Audio API synthesizer (`src/audio/sfx.ts`)
- **Unit Testing**: Vitest (`src/core/__tests__/`)

---

## Getting Started

### Prerequisites
- **Node.js** `>= 18` and **npm**

### Install & Run

```bash
# Install dependencies
npm install

# Start Vite development server (http://localhost:5173)
npm run dev

# Run automated unit tests (ballistics, multi-material cover, blind concealment, progression)
npm test

# Type-check and build production bundle into dist/
npm run build

# Preview production build
npm run preview
```

---

## Repository Structure

```text
game-shooting-duel/
├── index.html                        # 9:16 arcade frame & circular sniper scope SVG overlay
├── package.json                      # Scripts & Three.js / TypeScript / Vite / Vitest deps
├── docs/
│   └── TECHNICAL_DOCUMENT.md         # Full architecture, ballistics, AI & 3D rendering spec
└── src/
    ├── main.ts                       # Core game loop & turn-based duel state coordinator
    ├── styles/
    │   └── main.css                  # Responsive 9:16 arcade UI, cards, scope & HUD styling
    ├── core/                         # Pure TypeScript simulation (100% WebGL-independent)
    │   ├── types.ts                  # Domain interfaces & state types
    │   ├── coverSystem.ts            # Solid multi-material wall generation, patching & concealment check
    │   ├── ballistics.ts             # Ray-plane ballistics, penetration, craters, ricochets & scatter
    │   ├── pickupSystem.ts           # Risk-reward beach ammo/medkit/decoy/patch spawning
    │   ├── aiController.ts           # Non-cheating blind-guessing AI sniper & tactical hiding AI
    │   ├── progression.ts            # Arenas, 12-item gear catalog, wall workshop, quests & save system
    │   └── __tests__/                # Vitest unit suites for ballistics & meta-progression
    ├── scene/                        # Three.js 3D world, characters & cinematography
    │   ├── worldBuilder.ts           # Procedural 3D biomes (Sea Islands, Red Canyon, Neon Harbor)
    │   ├── characterRig.ts           # Cel-shaded anime agents (NOVA & KAI) with 2-joint elbow rigs
    │   ├── coverMesh.ts              # Zero-seam destructible 3D cover blocks, barrels, decoys & tracers
    │   └── cameraDirector.ts         # Lobby, Overwatch, Scope Zoom, Slow-Mo Impact & Hiding cameras
    ├── input/
    │   └── controls.ts               # Unified virtual joystick, touch scope drag & keyboard/mouse input
    ├── audio/
    │   └── sfx.ts                    # Procedural Web Audio sound effects synthesizer
    └── ui/
        ├── lobbyUI.ts                # Foil pack opener, Lobby, Inventory, Wall Workshop, Shop & Quests
        └── hudUI.ts                  # Live combat HUD, ammo pills, comic impact callouts & results
```
