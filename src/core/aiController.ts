import {
  BEACH_MAX_X,
  BEACH_MIN_X,
  isFighterCompletelyHiddenBehindCover,
  isPositionCoveredAtHeight,
  PLAYER_WALL_Z,
  WALL_CENTERS_X,
} from './coverSystem';
import {
  AmmoType,
  ArenaId,
  BeachPickup,
  CardboardDecoy,
  CoverBlock,
  ExplosiveProp,
  FighterState,
  Vec3,
} from './types';

export interface AiShootingFireEvent {
  aimPoint: Vec3;
  ammo: AmmoType;
}

export class TacticalAiController {
  private arena: ArenaId;

  // Hiding state
  private targetX = 2.45;
  private retargetTimer = 0;
  private desiredStance: 'STAND' | 'CROUCH' | 'PRONE' = 'STAND';
  private decoyCooldown = 2.5;

  // Blind-Guessing Shooting state (NO wallhack, NO laser pointer!)
  private shotTimer = 1.2;
  private lastSeenExposedX: number | null = null;
  private lastSeenWallSide: 0 | 1 | null = null;
  private memoryAge = 99;

  constructor(arena: ArenaId) {
    this.arena = arena;
  }

  public setArena(arena: ArenaId): void {
    this.arena = arena;
  }

  public resetForHiding(enemy: FighterState, enemyBlocks: CoverBlock[]): void {
    // Start strictly tucked behind an intact interior cover column so 0% of enemy peeks out!
    const safeBlocks = enemyBlocks.filter((b) => b.hp > 0 && b.col >= 1 && b.col <= 3);
    if (safeBlocks.length > 0) {
      const picked = safeBlocks[Math.floor(Math.random() * safeBlocks.length)];
      enemy.x = picked.worldPos.x;
    } else {
      enemy.x = enemy.x >= 0 ? WALL_CENTERS_X[1] : WALL_CENTERS_X[0];
    }
    this.targetX = enemy.x;
    this.retargetTimer = 0.8 + Math.random() * 0.7;
    this.desiredStance = 'CROUCH';
    enemy.stance = 'CROUCH';
    this.decoyCooldown = 1.8;
  }

  public resetForShooting(): void {
    this.shotTimer =
      this.arena === 'NEON_HARBOR'
        ? 1.15 + Math.random() * 0.45
        : this.arena === 'RED_CANYON'
          ? 1.35 + Math.random() * 0.5
          : 1.55 + Math.random() * 0.55;
    this.lastSeenExposedX = null;
    this.lastSeenWallSide = null;
    this.memoryAge = 99;
  }

  public hasAnyAmmo(enemy: FighterState): boolean {
    return (
      enemy.ammo.STANDARD +
        enemy.ammo.ARMOR_PIERCING +
        enemy.ammo.BUNKER_BUSTER +
        enemy.ammo.SCATTER_SHOT >
      0
    );
  }

  /**
   * AI Hiding: stays completely concealed behind interior intact wall columns,
   * making quick opportunistic dashes for pickups before tucking back behind cover!
   */
  public updateHiding(
    dt: number,
    enemy: FighterState,
    enemyBlocks: CoverBlock[],
    enemyPickups: BeachPickup[],
    enemyDecoys: CardboardDecoy[],
    nowSec: number
  ): CardboardDecoy | null {
    let spawnedDecoy: CardboardDecoy | null = null;
    this.decoyCooldown = Math.max(0, this.decoyCooldown - dt);

    if (enemy.stance === 'DIVE_ROLL') {
      enemy.diveTimer -= dt;
      const rollSpeed = 4.8 * (enemy.injuries.brokenLeg ? 0.65 : 1.0);
      enemy.x = Math.max(
        BEACH_MIN_X,
        Math.min(BEACH_MAX_X, enemy.x + enemy.diveDir * rollSpeed * dt)
      );
      if (enemy.diveTimer <= 0) {
        enemy.stance = 'CROUCH';
      }
      return null;
    }

    this.retargetTimer -= dt;
    if (this.retargetTimer <= 0) {
      const currentlyHidden = isFighterCompletelyHiddenBehindCover(enemy, enemyBlocks);
      const activePickups = enemyPickups.filter((p) => !p.collected);
      // If currently exposed out in the open, immediately prioritize retreating behind intact cover!
      const greedChance = !currentlyHidden
        ? 0.15
        : this.arena === 'SEA_ISLANDS'
          ? 0.36
          : 0.44;

      if (activePickups.length > 0 && Math.random() < greedChance) {
        const sorted = [...activePickups].sort(
          (a, b) => Math.abs(a.x - enemy.x) - Math.abs(b.x - enemy.x)
        );
        this.targetX = sorted[0].x;
        this.desiredStance = 'CROUCH';
        this.retargetTimer = 0.75 + Math.random() * 0.45;
      } else {
        // Pick a strict interior covered X column (col 1..3) so shoulders/hair never peek around edges!
        const interiorAlive = enemyBlocks.filter(
          (b) => b.hp > 0 && b.col >= 1 && b.col <= 3
        );
        const pool = interiorAlive.length > 0 ? interiorAlive : enemyBlocks.filter((b) => b.hp > 0);

        if (pool.length > 0) {
          const picked = pool[Math.floor(Math.random() * pool.length)];
          this.targetX = picked.worldPos.x + (Math.random() - 0.5) * 0.18;

          const highCover = isPositionCoveredAtHeight(enemyBlocks, this.targetX, 1.55);
          const midCover = isPositionCoveredAtHeight(enemyBlocks, this.targetX, 0.95);
          if (!highCover && midCover) {
            this.desiredStance = 'CROUCH';
          } else if (!midCover) {
            this.desiredStance = 'PRONE';
          } else {
            this.desiredStance = Math.random() < 0.55 ? 'CROUCH' : 'STAND';
          }
        } else {
          this.targetX = (Math.random() - 0.5) * 6.5;
          this.desiredStance = 'PRONE';
        }
        this.retargetTimer = 1.15 + Math.random() * 1.05;
      }

      if (
        enemy.decoyCharges > 0 &&
        this.decoyCooldown <= 0 &&
        enemyDecoys.filter((d) => d.active).length === 0 &&
        Math.random() < 0.42
      ) {
        enemy.decoyCharges -= 1;
        this.decoyCooldown = 5.0;
        spawnedDecoy = {
          id: `DECOY_ENEMY_${Math.round(nowSec * 100)}`,
          side: 'ENEMY',
          x: enemy.x,
          z: enemy.z + 0.25,
          active: true,
          hp: 1,
          spawnTime: nowSec,
        };
        this.targetX = enemy.x > 0 ? WALL_CENTERS_X[0] : WALL_CENTERS_X[1];
      }
    }

    const dx = this.targetX - enemy.x;
    const legMult = enemy.injuries.brokenLeg ? 0.65 : 1.0;
    const stanceMult =
      this.desiredStance === 'PRONE' ? 0.55 : this.desiredStance === 'CROUCH' ? 0.82 : 1.0;
    const speed = enemy.moveSpeed * legMult * stanceMult;

    if (Math.abs(dx) > 0.1) {
      const step = Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
      enemy.x = Math.max(BEACH_MIN_X, Math.min(BEACH_MAX_X, enemy.x + step));
      enemy.facingDir = dx >= 0 ? 1 : -1;
      enemy.stance = Math.abs(dx) > 1.8 && this.desiredStance === 'PRONE' ? 'CROUCH' : this.desiredStance;
    } else {
      enemy.stance = this.desiredStance;
    }

    return spawnedDecoy;
  }

  /**
   * AI Blind-Guessing Shooting:
   * - ZERO laser pointer / telegraph! Hider never knows where AI is aiming.
   * - ZERO wallhack! AI only sees `player` when `player` is NOT completely hidden behind intact cover blocks.
   *   When `player` is hidden behind intact cover, AI must genuinely GUESS which wall/column to shoot!
   */
  public updateShooting(
    dt: number,
    enemy: FighterState,
    player: FighterState,
    playerBlocks: CoverBlock[],
    playerBarrels: ExplosiveProp[],
    playerDecoys: CardboardDecoy[]
  ): AiShootingFireEvent | null {
    if (!this.hasAnyAmmo(enemy)) return null;

    // Visual line-of-sight observation check (NO cheating when player is behind intact cover!)
    const playerHidden = isFighterCompletelyHiddenBehindCover(player, playerBlocks);
    if (!playerHidden) {
      this.lastSeenExposedX = player.x;
      this.lastSeenWallSide = player.x < 0 ? 0 : 1;
      this.memoryAge = 0;
    } else {
      this.memoryAge += dt;
    }

    this.shotTimer -= dt;
    if (this.shotTimer > 0) {
      return null;
    }

    // Time to pull trigger! Pick ammo first.
    const ammo = this.chooseChamberAmmo(enemy);
    enemy.ammo[ammo] = Math.max(0, enemy.ammo[ammo] - 1);

    const aim = this.computeBlindOrVisibleAimPoint(
      enemy,
      player,
      playerHidden,
      playerBlocks,
      playerBarrels,
      playerDecoys
    );

    // Schedule next silent shot (completely unpredictable cadence to keep hider tense!)
    this.shotTimer =
      this.arena === 'NEON_HARBOR'
        ? 1.2 + Math.random() * 0.75
        : this.arena === 'RED_CANYON'
          ? 1.45 + Math.random() * 0.85
          : 1.65 + Math.random() * 0.95;

    return {
      aimPoint: aim,
      ammo,
    };
  }

  private chooseChamberAmmo(enemy: FighterState): AmmoType {
    if (enemy.ammo.BUNKER_BUSTER > 0) return 'BUNKER_BUSTER';
    if (enemy.ammo.SCATTER_SHOT > 0) return 'SCATTER_SHOT';
    if (enemy.ammo.ARMOR_PIERCING > 0) return 'ARMOR_PIERCING';
    return 'STANDARD';
  }

  private computeBlindOrVisibleAimPoint(
    enemy: FighterState,
    player: FighterState,
    playerHidden: boolean,
    playerBlocks: CoverBlock[],
    playerBarrels: ExplosiveProp[],
    playerDecoys: CardboardDecoy[]
  ): Vec3 {
    const baseSpread = enemy.injuries.brokenArm
      ? 0.58
      : this.arena === 'SEA_ISLANDS'
        ? 0.32
        : this.arena === 'RED_CANYON'
          ? 0.24
          : 0.18;

    // 1. Visible Cardboard Decoys strongly bait AI guesses!
    const visibleDecoy = playerDecoys.find(
      (d) =>
        d.active &&
        !isPositionCoveredAtHeight(playerBlocks, d.x, 1.15)
    );
    if (visibleDecoy && Math.random() < 0.82) {
      return {
        x: visibleDecoy.x + (Math.random() - 0.5) * baseSpread,
        y: 1.15 + (Math.random() - 0.5) * 0.2,
        z: PLAYER_WALL_Z,
      };
    }

    // 2. If player is currently EXPOSED in an open gap / broken hole, take a direct human-reaction shot!
    if (!playerHidden && this.lastSeenExposedX !== null) {
      const visibleY =
        player.stance === 'PRONE' || player.stance === 'DIVE_ROLL'
          ? 0.34
          : player.stance === 'CROUCH'
            ? 0.84
            : 1.26;
      return {
        x: this.lastSeenExposedX + (Math.random() - 0.5) * (baseSpread * 1.15),
        y: Math.max(0.18, visibleY + (Math.random() - 0.5) * 0.25),
        z: PLAYER_WALL_Z,
      };
    }

    // 3. Player is 100% HIDDEN behind cover -> AI MUST GUESS without reading `player.x`!
    // Sometimes shoot an unexploded barrel to blow open a flank!
    const aliveBarrels = playerBarrels.filter((b) => !b.exploded);
    if (aliveBarrels.length > 0 && Math.random() < 0.24) {
      const b = aliveBarrels[Math.floor(Math.random() * aliveBarrels.length)];
      return {
        x: b.worldPos.x + (Math.random() - 0.5) * 0.2,
        y: 0.5,
        z: PLAYER_WALL_Z,
      };
    }

    // Guess which of the two walls the player is hiding behind:
    // If AI saw the player duck toward one side recently (< 2.6s ago), 68% chance it guesses that wall; otherwise pure 50/50 coin flip!
    let guessedWall: 0 | 1 = Math.random() < 0.5 ? 0 : 1;
    if (this.lastSeenWallSide !== null && this.memoryAge < 2.6 && Math.random() < 0.68) {
      guessedWall = this.lastSeenWallSide;
    }

    // Pick a block on the guessed wall (preferring penetrable WOOD or cracked BRICK, or random column)
    const wallBlocks = playerBlocks.filter((b) => b.hp > 0 && b.wallIndex === guessedWall);
    if (wallBlocks.length > 0) {
      const weakBlocks = wallBlocks.filter((b) => b.material === 'WOOD' || b.hp < b.maxHp);
      const candidatePool =
        weakBlocks.length > 0 && Math.random() < 0.55 ? weakBlocks : wallBlocks;
      const chosen = candidatePool[Math.floor(Math.random() * candidatePool.length)];
      return {
        x: chosen.worldPos.x + (Math.random() - 0.5) * (baseSpread + 0.18),
        y: Math.max(0.25, Math.min(1.65, chosen.worldPos.y + (Math.random() - 0.5) * 0.22)),
        z: PLAYER_WALL_Z,
      };
    }

    // Fallback random guess along the guessed wall center
    return {
      x: WALL_CENTERS_X[guessedWall] + (Math.random() - 0.5) * 2.2,
      y: 0.55 + Math.random() * 0.85,
      z: PLAYER_WALL_Z,
    };
  }
}
