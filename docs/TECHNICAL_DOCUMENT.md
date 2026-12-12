# Technical Design & Architecture Document — Island Sniper Duel

## 1. Architectural Overview

**Island Sniper Duel — Tactical Edition** follows a strict separation between **deterministic pure-TypeScript simulation** (`src/core/`) and **Three.js / DOM / Web Audio presentation** (`src/scene/`, `src/ui/`, `src/input/`, `src/audio/`).

- **Pure Core Simulation (`src/core/`)**: Has zero imports from `three` or browser DOM APIs (aside from safe `localStorage` persistence helpers in `progression.ts`). All ballistics, cover destruction, concealment checks, pickup collection, AI decision-making, and economy math execute deterministically and are unit-tested directly under Node via **Vitest**.
- **3D Scene & Cinematography (`src/scene/`)**: Reads simulation state each frame to render the active Arena biome, cel-shaded articulated characters, flush destructible blocks, debris particles, bullet tracers, and phase-driven camera cuts.
- **Presentation & Input (`src/ui/`, `src/input/`, `src/audio/`)**: Renders responsive `9:16` HTML/CSS overlays above the WebGL canvas, synthesizes all sound effects via the Web Audio API without external binary audio assets, and normalizes touch/pointer and keyboard/mouse input into unified snapshots.

```mermaid
flowchart TB
    subgraph InputLayer["Input Layer (src/input)"]
        Input["InputController (Touch Joystick + Pointer Scope + Keyboard/Mouse)"]
    end

    subgraph Coordinator["Game Loop Coordinator (src/main.ts)"]
        Main["IslandSniperDuelGame (requestAnimationFrame + Time Dilation)"]
    end

    subgraph CoreSim["Pure Simulation Layer (src/core)"]
        Cover["coverSystem.ts (Walls, Concealment, Patching)"]
        Ballistics["ballistics.ts (Penetration, Crater, Ricochet, Scatter)"]
        Pickups["pickupSystem.ts (Risk-Reward Lane Spawner)"]
        AI["aiController.ts (Zero-Wallhack Blind-Guessing AI)"]
        Meta["progression.ts (Arenas, Gear, Wall Tiers, Quests, Save v2)"]
    end

    subgraph RenderLayer["Three.js 3D Engine (src/scene)"]
        World["WorldBuilder (3 Procedural Biomes)"]
        Rig["CharacterRig (Cel-Shaded Anime NOVA & KAI)"]
        Props["CoverAndPropsRenderer (Flush Blocks, Barrels, Decoys, Debris)"]
        Cam["CameraDirector (Scope, Overwatch, Slow-Mo Impact, Hiding)"]
    end

    subgraph UILayer["DOM UI & Web Audio (src/ui, src/audio)"]
        Lobby["LobbyUI (Foil Packs, Loadout, Wall Workshop, Shop, Quests)"]
        HUD["CombatHudUI (HP Deltas, Ammo Pills, Comic Callouts)"]
        SFX["SoundEffects (Web Audio Synthesizer)"]
    end

    Input --> Main
    Main --> CoreSim
    CoreSim --> Main
    Main --> RenderLayer
    Main --> UILayer
```

---

## 2. Turn-Based Duel State Machine

`IslandSniperDuelGame` (`src/main.ts`) drives a 9-phase finite state machine with real-time `rawDt` for UI/camera timing and scaled `simDt = rawDt * timeScale` (`0.36x` during slow-motion impact cuts):

```mermaid
stateDiagram-v2
    [*] --> PACK_OPENING: Pending Foil Pack on Launch
    [*] --> LOBBY: Standard Launch
    PACK_OPENING --> LOBBY: Collect Rewards

    LOBBY --> VS_INTRO: Find Match (2.2s Rival Reveal)
    VS_INTRO --> ENEMY_HIDING_COUNTDOWN: 2.6s Overwatch Scan

    ENEMY_HIDING_COUNTDOWN --> PLAYER_SHOOTING: Instant Optical Scope Cut
    PLAYER_SHOOTING --> IMPACT_CAM: Hit Enemy (0.36x Slow-Mo, 1.65s)
    PLAYER_SHOOTING --> TIME_TO_HIDE_COUNTDOWN: Out of Bullets / 15s Timer

    IMPACT_CAM --> MATCH_RESULT: Target HP == 0
    IMPACT_CAM --> TIME_TO_HIDE_COUNTDOWN: Enemy Survived Player Shot
    IMPACT_CAM --> ENEMY_HIDING_COUNTDOWN: Player Survived AI Shot

    TIME_TO_HIDE_COUNTDOWN --> PLAYER_HIDING: 2.6s Countdown
    PLAYER_HIDING --> IMPACT_CAM: AI Hits Player (0.36x Slow-Mo, 1.65s)
    PLAYER_HIDING --> ENEMY_HIDING_COUNTDOWN: AI Out of Bullets / 11.5s Timer

    MATCH_RESULT --> PACK_OPENING: Match Dropped Booster Pack
    MATCH_RESULT --> LOBBY: Return to Lobby
```

---

## 3. World Coordinate System & 100% Blind-Cover Geometry

### 3.1 Spatial Layout
Both islands face each other across the `Z = 0` water/gorge centerline:

| Entity / Plane | Z Coordinate | X Span | Y Height | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Enemy Fighter Lane** | `z = -14.70` | `[-4.80, +4.80]` | `0.00 – 1.84` | `0.90m` behind Enemy Cover Wall |
| **Enemy Cover Walls** | `z = -13.80` | Left `[-4.15, -0.75]` • Right `[+0.75, +4.15]` | `0.00 – 2.32` | `1.50m` exposed center gap `[-0.75, +0.75]` |
| **Lagoon / Chasm Center** | `z = 0.00` | `[-65, +65]` | `y = -0.36` | `-1.45` in Red Canyon Gorge |
| **Player Scope Camera** | `z = +12.60` | `x = 0.00` | `y = 1.52` | Placed `1.20m` ahead of Player Wall (zero self-clipping) |
| **Player Cover Walls** | `z = +13.80` | Left `[-4.15, -0.75]` • Right `[+0.75, +4.15]` | `0.00 – 2.32` | 2 walls × `5` cols × `4` rows (`40` blocks/side) |
| **Player Fighter Lane** | `z = +14.70` | `[-4.80, +4.80]` | `0.00 – 1.84` | `0.90m` behind Player Cover Wall |
| **Player Hiding Camera** | `z = +23.50` | Tracks `0.28 * player.x` | `y = 4.15` | `FOV 50°` framing both full walls & beach pickups |

### 3.2 Two-Way Blind-Cover Concealment Guarantee
To enforce strict blind hide-and-seek (**opponents behind intact obstacles must be 100% invisible**):

1. **Windowless Zero-Seam Wall Construction (`coverSystem.ts`, `coverMesh.ts`)**:
   - Each wall consists of `5 × 4` blocks (`BLOCK_WIDTH = 0.68m`, `BLOCK_HEIGHT = 0.58m`, total wall height `2.32m` — strictly taller than a standing character's `1.84m` silhouette).
   - Each block renders an inner `101%` mortar seal (`width * 1.01`, `height * 1.01`) behind a beveled `94% × 88%` relief brick/wood/steel plate, eliminating all inter-block subpixel seams while preserving crisp 3D masonry depth.
   - Angled `STEEL` ricochet blocks keep their structural core flush (`rotation.y = 0`) and mount an angled metallic deflector prism on their outward face so no diagonal gap opens beside adjacent bricks.
2. **Mathematical Concealment Predicate (`isFighterCompletelyHiddenBehindCover`)**:
   - Evaluates a 2D grid of sample points across the fighter's horizontal shoulder width (`x - 0.22`, `x`, `x + 0.22`) and stance-adjusted vertical profile (`STAND`: `[0.35, 0.95, 1.55]`, `CROUCH`: `[0.35, 0.92]`, `PRONE` / `DIVE_ROLL`: `[0.28]`).
   - Only if every sample point is shielded by an intact block (`hp > 0`) is the fighter classified as **100% concealed**.
   - During `ENEMY_HIDING_COUNTDOWN` and `PLAYER_SHOOTING`, `syncEnemyBlindCoverVisibility()` binds `enemyRig.root.visible = !hidden`, guaranteeing zero edge/hair/outline leakage from extreme perspective angles until the fighter steps into an open lane or a block shielding them is blown open.

---

## 4. Ballistics, Multi-Material Cover & Locational Damage (`src/core/ballistics.ts`)

### 4.1 Ray-Plane Ballistics Pipeline
Shots originate from `{ x: shooter.x, y: 1.48, z: shooter.z }` toward `aimPoint` on the target wall plane (`z = ±13.8`). For `SCATTER_SHOT`, three rays are cast simultaneously with horizontal offsets `dx ∈ {-0.62, 0, +0.62}` at `0.56x` per-pellet damage scale.

Each ray resolves intersections front-to-back:

1. **Cover Wall Plane (`targetBlocks`)**:
   - **`BUNKER_BUSTER`**: Detonates on impact, dealing `3` block damage (`2` to `STEEL`) across a `1.12m` radius (`3x3` crater), chain-detonating any `ExplosiveProp` within `1.55m`, and inflicting `55%` concussive torso splash (`BLIND SHOT!`) if the target stands within `0.95m` directly behind the blast.
   - **`WOOD` (`1 HP`)**: Splinters immediately (`hp = 0`) and **penetrates** onward at `85%` damage (`penetrated = true`). Hitting the hidden fighter behind it scores a `BLIND SHOT!`.
   - **`BRICK` (`2 HP`)**: Loses `1 HP` (`Cracked → Destroyed`). Stops `STANDARD` and `SCATTER_SHOT` pellets; **`ARMOR_PIERCING`** punches straight through intact brick at `95%` damage (`BLIND SHOT!`).
   - **`STEEL` (`4 HP`)**: Impervious to `STANDARD`/`SCATTER_SHOT` (`ARMOR_PIERCING` dents `1 HP`). Reflects the projectile along an inward bank vector behind the cover wall (`ricocheted = true`, `1.15x` style damage bonus) to enable trick shots around intact masonry.
2. **Explosive Props (`FUEL_BARREL` / `TNT_CRATE` / `PLASMA_CELL`)**:
   - Detonates in a `1.95m` block-shattering radius (`-3 HP` to nearby blocks) and deals distance-scaled splash damage (`up to 1.2x baseDamage`, halved during `DIVE_ROLL`) within `2.35m` (`BARREL BLAST!`).
3. **Cardboard Decoys (`targetDecoys`)**:
   - Active standees (`0.72m` width × `1.78m` height) intercept incoming rounds (`decoy.active = false`), consuming the bullet and triggering `DECOY BAITED!`.
4. **Stance-Adaptive Locational Hitboxes (`testFighterHitZone`)**:
   - **Dive-Roll Evasion**: The first `0.33s` of a `0.55s` `DIVE_ROLL` (`diveTimer > 0.22`) grants active dodge frames against direct gunfire.
   - **Hit Zones & Tactical Injuries**:
     - `HEAD`: `1.60x` damage → `HEADSHOT!`
     - `TORSO`: `1.00x` damage → `BODY SHOT!` (or `SCATTER HIT!`)
     - `ARM`: `0.85x` damage → `BROKEN ARM!` (`injuries.brokenArm = true`, increasing scope sway amplitude from `0.065m` to `0.26m` on the victim's next shooting turn)
     - `LEG`: `0.85x` damage → `BROKEN LEG!` (`injuries.brokenLeg = true`, reducing horizontal movement speed by `35%` for the remainder of the match)

---

## 5. Non-Cheating Blind-Guessing AI (`src/core/aiController.ts`)

`TacticalAiController` enforces strict information symmetry — **zero laser pointers** for the player and **zero hidden-coordinate wallhacks** for the AI:

- **Observation Memory Model**:
  - Every frame during `PLAYER_HIDING`, the AI evaluates `playerHidden = isFighterCompletelyHiddenBehindCover(player, playerBlocks)`.
  - **Only when `!playerHidden`** (the player runs across the center gap, outer beach, or passes behind a destroyed wall hole) does the AI record `lastSeenExposedX = player.x`, `lastSeenWallSide = 0 | 1`, and reset `memoryAge = 0`.
  - **When `playerHidden === true`**, the AI is forbidden from reading `player.x` or `player.stance`.
- **Shot Selection Decision Tree**:
  1. **Decoy Baiting (`82%` attraction)**: Any visible `CardboardDecoy` outside intact cover strongly attracts AI gunfire, rewarding smart decoy placement.
  2. **Exposed Target Reaction**: If `!playerHidden`, fires toward `lastSeenExposedX` with arena-scaled dispersion (widened to `0.58m` if `enemy.injuries.brokenArm` is active).
  3. **Pure Blind Guessing**: When the player is concealed:
     - `24%` chance to snipe an unexploded `ExplosiveProp` to blow open flank cover.
     - Otherwise guesses `Left Wall (0)` vs `Right Wall (1)` (`68%` bias toward `lastSeenWallSide` if `memoryAge < 2.6s`, decaying to a pure `50/50` coin flip), targeting either penetrable `WOOD` / cracked `BRICK` blocks or random interior columns.

---

## 6. Procedural Cel-Shaded 3D Anime Character Pipeline (`src/scene/characterRig.ts`)

Characters (**NOVA** and **KAI**, plus 9 distinct Arena rivals) are generated procedurally in Three.js with zero external `.glb` dependencies:

1. **4-Band Cel-Shading & Manga Ink Outlines**:
   - Uses `THREE.MeshToonMaterial` bound to a shared `4×1` `THREE.DataTexture` ramp with `THREE.NearestFilter` for hard anime shadow bands.
   - `addInkOutline()` attaches a `1.045x–1.08x` scaled `THREE.BackSide` dark ink hull (`#141724`) to head, hair locks, open-front jacket, sleeves, skirt/pelvis, boots, and rifle components.
2. **Vertex-Sculpted V-Chin Head & `512×512` Procedural Facial Texture**:
   - `createSculptedAnimeHeadGeometry()` tapers the lower hemisphere (`y < 0`) of a `28×22` sphere along width and depth to form a slender anime jawline.
   - `createAnimeFaceTexture()` renders multi-gradient irises, dual specular catchlights, winged upper/lower eyelashes, eyebrows, cheek blush, nose shadow, and gender-specific smiles onto an offscreen `<canvas>` mapped cleanly to `+Z` (`headMesh.rotation.y = -Math.PI / 2` aligns UV `u = 0.5` dead-ahead).
3. **2-Joint Articulated Limb Hierarchy**:
   - `hips → torso → leftShoulder / rightShoulder → leftElbow / rightElbow → rifleGroup`, plus `hips → leftLeg / rightLeg`.
   - True elbow articulation enables expressive silhouettes: bent-elbow hand-on-hip + shoulder-rested sniper rifle in `LOBBY`, compact across-chest low-ready carry in `COMBAT` (preventing gun barrels from poking past cover edges), belly-down army crawl in `PRONE`, `360°` tuck flip in `DIVE_ROLL`, and gravity-driven tumble physics in `RAGDOLL`.

---

## 7. Procedural Web Audio Engine (`src/audio/sfx.ts`)

`SoundEffects` synthesizes all game audio at runtime using Web Audio API oscillators, gain envelopes, and filtered white-noise buffers:

- **Weapon Profiles**: Filtered exponential-decay white-noise burst layered with pitch-swept `sawtooth` (`STANDARD` / `ARMOR_PIERCING`), sub-bass `240→48 Hz` thump (`BUNKER_BUSTER`), or punchy `square` burst (`SCATTER_SHOT`).
- **Material & Tactical Feedback**: Dual-inflection `950→2450→680 Hz` sine sweep for `STEEL` ricochets, low-pass noise + sub-boom for barrel explosions, rising chime arpeggios for pickups/packs, and 4-note triad fanfares for match results.

---

## 8. Persistence Schema & Economy (`src/core/progression.ts`)

Player progression is serialized under `localStorage['island_sniper_duel_save_v2']` (`PlayerProfile`):

- **Combat Power Formula**:
  $$\text{CombatPower} = \text{round}\left(1.35 \cdot \text{WeaponDmg} + 0.95 \cdot \sum \text{ArmorHP} + 22 \cdot (\text{WallTier} - 1) + 14 \cdot \sum \text{StartingSpecialAmmo}\right)$$
- **Wall Blueprint Progression (`wallTier: 1..5`)**: Upgrades funded by `Bricks` (`cost = 8 * wallTier`) progressively convert penetrable `WOOD` blocks into 2-hit `BRICK` and add inner-gap `STEEL` ricochet deflectors.
- **Gear Upgrades**: Funded by `Cash` (`120 + 80 * (level - 1)`) plus duplicate gear cards earned from **Common**, **Rare**, and **Epic** Foil Booster Packs.

---

## 9. Testing & Verification

Automated tests live in `src/core/__tests__/` and run via `npm test` (`vitest run`):

- **`ballistics.test.ts`**:
  - `WOOD` 1-hit splintering + penetration `BLIND SHOT!`
  - `BRICK` stopping `STANDARD` ammo vs `ARMOR_PIERCING` wall-bang penetration
  - `BUNKER_BUSTER` multi-block cratering + `applyWallPatch` restoration
  - Locational `ARM` (`brokenArm`) and `LEG` (`brokenLeg`) injury debuffs + `DIVE_ROLL` evasion frames
  - `STEEL` ricochet 2-segment trajectory reflection + `CardboardDecoy` shot interception (`DECOY BAITED!`)
  - `100%` concealment behind windowless cover (`isFighterCompletelyHiddenBehindCover`) + 3-pellet `SCATTER_SHOT` spread (`SCATTER HIT!`)
- **`progression.test.ts`**:
  - Gear & wall blueprint upgrades and Combat Power scaling
  - Foil Booster Pack loot generation and Tactical Quest progress/claiming
