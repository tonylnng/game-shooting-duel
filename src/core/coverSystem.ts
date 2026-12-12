import { ArenaId, CoverBlock, CoverMaterial, ExplosiveProp, FighterState } from './types';

export const PLAYER_WALL_Z = 13.8;
export const PLAYER_FIGHTER_Z = 14.7;
export const ENEMY_WALL_Z = -13.8;
export const ENEMY_FIGHTER_Z = -14.7;

export const BEACH_MIN_X = -4.8;
export const BEACH_MAX_X = 4.8;

export const WALL_CENTERS_X = [-2.45, 2.45] as const;
export const WALL_COLS = 5;
export const WALL_ROWS = 4;
export const BLOCK_WIDTH = 0.68;
export const BLOCK_HEIGHT = 0.58; // 4 rows = 2.32m solid wall, strictly taller than standing character + hair + gun!
export const BLOCK_DEPTH = 0.48;

export function getMaterialMaxHp(material: CoverMaterial): number {
  switch (material) {
    case 'WOOD':
      return 1;
    case 'BRICK':
      return 2;
    case 'STEEL':
      return 4;
  }
}

function pickBlockMaterial(
  wallIndex: 0 | 1,
  col: number,
  row: number,
  arena: ArenaId,
  wallTier: number
): { material: CoverMaterial; angleY: number } {
  const isOuterEdge = (wallIndex === 0 && col === 0) || (wallIndex === 1 && col === WALL_COLS - 1);
  const isInnerGapEdge = (wallIndex === 0 && col === WALL_COLS - 1) || (wallIndex === 1 && col === 0);

  // Flush steel ricochet plates on upper outer edges (angled internally for ricochet bank math while keeping wall flush!)
  if (isOuterEdge && row >= 2) {
    const inwardSign = wallIndex === 0 ? 1 : -1;
    return { material: 'STEEL', angleY: inwardSign * 0.58 };
  }

  if ((arena === 'NEON_HARBOR' || wallTier >= 4) && isInnerGapEdge && row === 3) {
    const outwardSign = wallIndex === 0 ? -1 : 1;
    return { material: 'STEEL', angleY: outwardSign * 0.52 };
  }

  // Penetrable Wood planks in upper-middle sections on lower wall tiers
  const isWoodZone = row >= 2 && (col === 1 || col === 2 || col === 3);

  if (arena === 'RED_CANYON' && row >= 2 && wallTier < 3) {
    return { material: 'WOOD', angleY: 0 };
  }

  if (isWoodZone && col === 2 && wallTier < 3) {
    return { material: 'WOOD', angleY: 0 };
  }

  if (row === 3 && (col === 1 || col === 3) && wallTier === 1) {
    return { material: 'WOOD', angleY: 0 };
  }

  return { material: 'BRICK', angleY: 0 };
}

/**
 * Builds 100% solid, seam-free, windowless starting cover walls so any fighter behind intact blocks is completely invisible to the opposing sniper.
 */
export function createIslandCover(
  side: 'PLAYER' | 'ENEMY',
  arena: ArenaId,
  wallTier = 1
): { blocks: CoverBlock[]; barrels: ExplosiveProp[] } {
  const wallZ = side === 'PLAYER' ? PLAYER_WALL_Z : ENEMY_WALL_Z;
  const blocks: CoverBlock[] = [];

  for (const wallIndex of [0, 1] as const) {
    const centerX = WALL_CENTERS_X[wallIndex];
    const startX = centerX - ((WALL_COLS - 1) * BLOCK_WIDTH) / 2;

    for (let row = 0; row < WALL_ROWS; row++) {
      for (let col = 0; col < WALL_COLS; col++) {
        const { material, angleY } = pickBlockMaterial(wallIndex, col, row, arena, wallTier);
        const sideSign = side === 'ENEMY' ? 1 : -1;
        const maxHp = getMaterialMaxHp(material);

        blocks.push({
          id: `${side}_W${wallIndex}_R${row}_C${col}`,
          side,
          wallIndex,
          col,
          row,
          material,
          hp: maxHp,
          maxHp,
          angleY: angleY * sideSign,
          width: BLOCK_WIDTH,
          height: BLOCK_HEIGHT,
          depth: BLOCK_DEPTH,
          worldPos: {
            x: Number((startX + col * BLOCK_WIDTH).toFixed(3)),
            y: Number((row * BLOCK_HEIGHT + BLOCK_HEIGHT / 2).toFixed(3)),
            z: wallZ,
          },
        });
      }
    }
  }

  const barrelKind =
    arena === 'SEA_ISLANDS'
      ? 'FUEL_BARREL'
      : arena === 'RED_CANYON'
        ? 'TNT_CRATE'
        : 'PLASMA_CELL';

  const behindOffset = side === 'PLAYER' ? 0.52 : -0.52;
  const barrels: ExplosiveProp[] = [
    {
      id: `${side}_BARREL_0`,
      side,
      kind: barrelKind,
      worldPos: {
        x: -0.42,
        y: 0.48,
        z: Number((wallZ + behindOffset).toFixed(2)),
      },
      radius: 0.36,
      height: 0.96,
      exploded: false,
    },
    {
      id: `${side}_BARREL_1`,
      side,
      kind: barrelKind,
      worldPos: {
        x: 4.38,
        y: 0.48,
        z: Number((wallZ + behindOffset).toFixed(2)),
      },
      radius: 0.36,
      height: 0.96,
      exploded: false,
    },
  ];

  return { blocks, barrels };
}

export function getCoverIntegrityPercent(blocks: CoverBlock[]): number {
  if (blocks.length === 0) return 0;
  let totalMax = 0;
  let totalCur = 0;
  for (const b of blocks) {
    totalMax += b.maxHp;
    totalCur += Math.max(0, b.hp);
  }
  return totalMax > 0 ? Math.round((totalCur / totalMax) * 100) : 0;
}

export function applyWallPatch(
  blocks: CoverBlock[],
  nearX: number,
  maxBlocks = 4
): string[] {
  const candidates = blocks
    .filter((b) => b.hp < b.maxHp && b.material !== 'STEEL')
    .sort((a, b) => {
      const distA = Math.abs(a.worldPos.x - nearX) + a.row * 0.15;
      const distB = Math.abs(b.worldPos.x - nearX) + b.row * 0.15;
      return distA - distB;
    });

  const patchedIds: string[] = [];
  for (let i = 0; i < Math.min(maxBlocks, candidates.length); i++) {
    candidates[i].hp = candidates[i].maxHp;
    patchedIds.push(candidates[i].id);
  }
  return patchedIds;
}

export function isPositionCoveredAtHeight(
  blocks: CoverBlock[],
  x: number,
  y: number
): boolean {
  return blocks.some(
    (b) =>
      b.hp > 0 &&
      Math.abs(x - b.worldPos.x) <= b.width * 0.52 &&
      Math.abs(y - b.worldPos.y) <= b.height * 0.52
  );
}

/**
 * Determines whether `fighter` is completely hidden behind intact cover blocks
 * from the opposing island's sniper vantage point (so neither human eyes nor AI can see them!).
 */
export function isFighterCompletelyHiddenBehindCover(
  fighter: FighterState,
  blocks: CoverBlock[]
): boolean {
  const maxBodyY =
    fighter.stance === 'PRONE' || fighter.stance === 'DIVE_ROLL'
      ? 0.52
      : fighter.stance === 'CROUCH'
        ? 1.18
        : 1.78;

  const sampleHeights =
    maxBodyY <= 0.6 ? [0.28] : maxBodyY <= 1.25 ? [0.35, 0.92] : [0.35, 0.95, 1.55];
  const sampleOffsetsX = [-0.22, 0, 0.22];

  for (const dx of sampleOffsetsX) {
    for (const sy of sampleHeights) {
      if (!isPositionCoveredAtHeight(blocks, fighter.x + dx, sy)) {
        return false;
      }
    }
  }
  return true;
}
