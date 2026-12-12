import { describe, expect, it } from 'vitest';
import { resolveShot } from '../ballistics';
import {
  applyWallPatch,
  createIslandCover,
  ENEMY_WALL_Z,
  isFighterCompletelyHiddenBehindCover,
  WALL_CENTERS_X,
} from '../coverSystem';
import { buildEnemyFighter, buildPlayerFighter, createDefaultProfile } from '../progression';
import { CardboardDecoy, CoverBlock } from '../types';

describe('Tactical Ballistics & Multi-Material Cover', () => {
  it('splinters WOOD blocks in 1 shot and penetrates for a BLIND SHOT!', () => {
    const profile = createDefaultProfile();
    const shooter = buildPlayerFighter(profile);
    const target = buildEnemyFighter('SEA_ISLANDS', shooter.combatPower, () => 0.2);

    shooter.x = 0;
    target.x = 0;
    target.stance = 'STAND';

    const woodBlock: CoverBlock = {
      id: 'TEST_WOOD',
      side: 'ENEMY',
      wallIndex: 0,
      col: 2,
      row: 2,
      material: 'WOOD',
      hp: 1,
      maxHp: 1,
      angleY: 0,
      width: 0.8,
      height: 0.8,
      depth: 0.45,
      worldPos: { x: 0, y: 1.25, z: ENEMY_WALL_Z },
    };

    const res = resolveShot({
      shooter,
      target,
      aimPoint: { x: 0, y: 1.25, z: ENEMY_WALL_Z },
      ammo: 'STANDARD',
      targetBlocks: [woodBlock],
      targetBarrels: [],
      targetDecoys: [],
    });

    expect(woodBlock.hp).toBe(0);
    expect(res.hitFighter).toBe(true);
    expect(res.blindShot).toBe(true);
    expect(res.primaryCallout).toBe('BLIND SHOT!');
  });

  it('stops STANDARD rounds on intact BRICK while ARMOR_PIERCING wall-bangs through', () => {
    const profile = createDefaultProfile();
    const shooter = buildPlayerFighter(profile);
    const target = buildEnemyFighter('SEA_ISLANDS', shooter.combatPower, () => 0.2);
    shooter.x = 0;
    target.x = 0;
    target.stance = 'STAND';

    const brickBlock: CoverBlock = {
      id: 'TEST_BRICK',
      side: 'ENEMY',
      wallIndex: 0,
      col: 2,
      row: 2,
      material: 'BRICK',
      hp: 2,
      maxHp: 2,
      angleY: 0,
      width: 0.8,
      height: 0.8,
      depth: 0.45,
      worldPos: { x: 0, y: 1.25, z: ENEMY_WALL_Z },
    };

    const standardRes = resolveShot({
      shooter,
      target,
      aimPoint: { x: 0, y: 1.25, z: ENEMY_WALL_Z },
      ammo: 'STANDARD',
      targetBlocks: [brickBlock],
      targetBarrels: [],
      targetDecoys: [],
    });

    expect(brickBlock.hp).toBe(1);
    expect(standardRes.hitFighter).toBe(false);

    // Second shot with ARMOR_PIERCING on a fresh brick punches straight through!
    brickBlock.hp = 2;
    const apRes = resolveShot({
      shooter,
      target,
      aimPoint: { x: 0, y: 1.25, z: ENEMY_WALL_Z },
      ammo: 'ARMOR_PIERCING',
      targetBlocks: [brickBlock],
      targetBarrels: [],
      targetDecoys: [],
    });

    expect(apRes.hitFighter).toBe(true);
    expect(apRes.blindShot).toBe(true);
    expect(apRes.primaryCallout).toBe('BLIND SHOT!');
  });

  it('blasts a multi-block crater with BUNKER_BUSTER and repairs with Wall-Patch', () => {
    const profile = createDefaultProfile();
    const shooter = buildPlayerFighter(profile);
    const target = buildEnemyFighter('SEA_ISLANDS', shooter.combatPower, () => 0.5);
    const { blocks } = createIslandCover('ENEMY', 'SEA_ISLANDS', 2);

    const centerBlock = blocks.find((b) => b.wallIndex === 0 && b.col === 2 && b.row === 1)!;
    target.x = 4.2; // far away on other side

    const res = resolveShot({
      shooter,
      target,
      aimPoint: { ...centerBlock.worldPos },
      ammo: 'BUNKER_BUSTER',
      targetBlocks: blocks,
      targetBarrels: [],
      targetDecoys: [],
    });

    expect(res.destroyedBlockIds.length).toBeGreaterThanOrEqual(4);
    expect(res.wallDamagePercentDelta).toBeGreaterThan(10);

    const patched = applyWallPatch(blocks, centerBlock.worldPos.x, 4);
    expect(patched.length).toBe(4);
  });

  it('applies BROKEN ARM and BROKEN LEG tactical injuries on limb hits and evades during DIVE_ROLL', () => {
    const profile = createDefaultProfile();
    const shooter = buildPlayerFighter(profile);
    const target = buildEnemyFighter('SEA_ISLANDS', shooter.combatPower, () => 0.1);
    shooter.x = 0;
    target.x = 0;
    target.stance = 'STAND';

    // Hit outer arm zone (dx = 0.34, y = 1.22 at target.z)
    const armRes = resolveShot({
      shooter,
      target,
      aimPoint: { x: 0.34, y: 1.22, z: target.z },
      ammo: 'STANDARD',
      targetBlocks: [],
      targetBarrels: [],
      targetDecoys: [],
    });

    expect(armRes.hitZone).toBe('ARM');
    expect(target.injuries.brokenArm).toBe(true);
    expect(armRes.primaryCallout).toBe('BROKEN ARM!');

    // Hit leg zone (dx = 0.1, y = 0.45 at target.z)
    const legRes = resolveShot({
      shooter,
      target,
      aimPoint: { x: 0.1, y: 0.45, z: target.z },
      ammo: 'STANDARD',
      targetBlocks: [],
      targetBarrels: [],
      targetDecoys: [],
    });

    expect(legRes.hitZone).toBe('LEG');
    expect(target.injuries.brokenLeg).toBe(true);
    expect(legRes.primaryCallout).toBe('BROKEN LEG!');

    // Peak Dive-Roll evades direct shot!
    target.stance = 'DIVE_ROLL';
    target.diveTimer = 0.45;
    const dodgeRes = resolveShot({
      shooter,
      target,
      aimPoint: { x: 0, y: 0.8, z: target.z },
      ammo: 'STANDARD',
      targetBlocks: [],
      targetBarrels: [],
      targetDecoys: [],
    });
    expect(dodgeRes.hitFighter).toBe(false);
  });

  it('ricochets off angled STEEL blocks and intercepts shots with Cardboard Decoy', () => {
    const profile = createDefaultProfile();
    const shooter = buildPlayerFighter(profile);
    const target = buildEnemyFighter('NEON_HARBOR', shooter.combatPower, () => 0.3);
    shooter.x = -3.6;

    const steelBlock: CoverBlock = {
      id: 'TEST_STEEL',
      side: 'ENEMY',
      wallIndex: 0,
      col: 0,
      row: 2,
      material: 'STEEL',
      hp: 4,
      maxHp: 4,
      angleY: 0.58,
      width: 0.8,
      height: 0.8,
      depth: 0.45,
      worldPos: { x: -3.6, y: 1.25, z: ENEMY_WALL_Z },
    };

    const ricochetRes = resolveShot({
      shooter,
      target,
      aimPoint: { x: -3.6, y: 1.25, z: ENEMY_WALL_Z },
      ammo: 'STANDARD',
      targetBlocks: [steelBlock],
      targetBarrels: [],
      targetDecoys: [],
    });

    expect(ricochetRes.ricocheted).toBe(true);
    expect(ricochetRes.segments.length).toBe(2);

    // Cardboard Decoy intercepts direct shot
    const decoy: CardboardDecoy = {
      id: 'DEC_1',
      side: 'ENEMY',
      x: 0,
      z: target.z + 0.3,
      active: true,
      hp: 1,
      spawnTime: 0,
    };
    shooter.x = 0;
    const decoyRes = resolveShot({
      shooter,
      target,
      aimPoint: { x: 0, y: 1.1, z: decoy.z },
      ammo: 'STANDARD',
      targetBlocks: [],
      targetBarrels: [],
      targetDecoys: [decoy],
    });
    expect(decoy.active).toBe(false);
    expect(decoyRes.decoyHit).toBe('DEC_1');
    expect(decoyRes.primaryCallout).toBe('DECOY BAITED!');
  });

  it('conceals fighters 100% behind intact windowless cover and fires 3-pellet SCATTER_SHOT', () => {
    const profile = createDefaultProfile();
    const shooter = buildPlayerFighter(profile);
    const target = buildEnemyFighter('SEA_ISLANDS', shooter.combatPower, () => 0.2);
    const { blocks } = createIslandCover('ENEMY', 'SEA_ISLANDS', 2);

    // Standing behind center of Right Wall is 100% concealed at match start (no windows/seams!)
    target.x = WALL_CENTERS_X[1];
    target.stance = 'STAND';
    expect(isFighterCompletelyHiddenBehindCover(target, blocks)).toBe(true);

    // Stepping into center open gap (x = 0) exposes the fighter!
    target.x = 0;
    expect(isFighterCompletelyHiddenBehindCover(target, blocks)).toBe(false);

    // SCATTER_SHOT fires 3 horizontal spread segments
    shooter.x = 0;
    const scatterRes = resolveShot({
      shooter,
      target,
      aimPoint: { x: 0, y: 1.15, z: target.z },
      ammo: 'SCATTER_SHOT',
      targetBlocks: [],
      targetBarrels: [],
      targetDecoys: [],
    });

    expect(scatterRes.segments.length).toBe(3);
    expect(scatterRes.hitFighter).toBe(true);
    expect(scatterRes.primaryCallout).toBe('SCATTER HIT!');
  });
});
