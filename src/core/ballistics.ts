import {
  getCoverIntegrityPercent,
  isPositionCoveredAtHeight,
} from './coverSystem';
import {
  AmmoType,
  CalloutBadge,
  CardboardDecoy,
  CoverBlock,
  ExplosiveProp,
  FighterState,
  HitZone,
  ShotResolution,
  ShotTraceSegment,
  Vec3,
} from './types';

function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function scale(v: Vec3, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export function pointAtZPlane(
  origin: Vec3,
  dir: Vec3,
  zPlane: number
): { point: Vec3; t: number } | null {
  if (Math.abs(dir.z) < 1e-6) return null;
  const t = (zPlane - origin.z) / dir.z;
  if (t <= 0) return null;
  return {
    t,
    point: add(origin, scale(dir, t)),
  };
}

export function testFighterHitZone(target: FighterState, pointAtFighterZ: Vec3): HitZone | null {
  if (target.stance === 'DIVE_ROLL' && target.diveTimer > 0.22) {
    return null;
  }

  const dx = Math.abs(pointAtFighterZ.x - target.x);
  const y = pointAtFighterZ.y;
  if (y < 0) return null;

  if (target.stance === 'STAND') {
    if (y >= 1.50 && y <= 1.92 && dx <= 0.25) return 'HEAD';
    if (y >= 0.94 && y < 1.50 && dx > 0.22 && dx <= 0.48) return 'ARM';
    if (y >= 0.92 && y < 1.50 && dx <= 0.22) return 'TORSO';
    if (y >= 0.0 && y < 0.92 && dx <= 0.36) return 'LEG';
    return null;
  }

  if (target.stance === 'CROUCH') {
    if (y >= 0.94 && y <= 1.28 && dx <= 0.25) return 'HEAD';
    if (y >= 0.52 && y < 0.94 && dx > 0.23 && dx <= 0.50) return 'ARM';
    if (y >= 0.48 && y < 0.94 && dx <= 0.23) return 'TORSO';
    if (y >= 0.0 && y < 0.48 && dx <= 0.40) return 'LEG';
    return null;
  }

  // PRONE or late DIVE_ROLL
  if (y >= 0.24 && y <= 0.56 && dx <= 0.25) return 'HEAD';
  if (y >= 0.04 && y <= 0.48 && dx > 0.25 && dx <= 0.54) return 'TORSO';
  if (y >= 0.0 && y <= 0.38 && dx > 0.54 && dx <= 0.80) return 'LEG';
  return null;
}

function detonateBarrel(
  barrel: ExplosiveProp,
  shooterBaseDamage: number,
  target: FighterState,
  blocks: CoverBlock[],
  destroyedIds: Set<string>,
  damagedIds: Set<string>
): number {
  barrel.exploded = true;

  for (const b of blocks) {
    if (b.hp <= 0) continue;
    const dist = Math.hypot(
      b.worldPos.x - barrel.worldPos.x,
      b.worldPos.y - barrel.worldPos.y
    );
    if (dist <= 1.95) {
      b.hp = Math.max(0, b.hp - 3);
      if (b.hp === 0) destroyedIds.add(b.id);
      else damagedIds.add(b.id);
    }
  }

  const distToFighter = Math.abs(target.x - barrel.worldPos.x);
  if (distToFighter <= 2.35) {
    const falloff = 1 - (distToFighter / 2.6) * 0.45;
    const diveMitigation = target.stance === 'DIVE_ROLL' ? 0.5 : 1.0;
    return Math.max(12, Math.round(shooterBaseDamage * 1.2 * falloff * diveMitigation));
  }
  return 0;
}

export interface ResolveShotParams {
  shooter: FighterState;
  target: FighterState;
  aimPoint: Vec3;
  ammo: AmmoType;
  targetBlocks: CoverBlock[];
  targetBarrels: ExplosiveProp[];
  targetDecoys: CardboardDecoy[];
}

interface SingleRayOutcome {
  segments: ShotTraceSegment[];
  impactPoint: Vec3;
  hitFighter: boolean;
  hitZone?: HitZone;
  damageDealt: number;
  penetrated: boolean;
  ricocheted: boolean;
  barrelTriggered?: string;
  decoyHit?: string;
  inflictedInjury?: 'BROKEN_ARM' | 'BROKEN_LEG';
}

function resolveSingleRay(
  shooter: FighterState,
  target: FighterState,
  aimPoint: Vec3,
  ammo: AmmoType,
  pelletPowerScale: number,
  targetBlocks: CoverBlock[],
  targetBarrels: ExplosiveProp[],
  targetDecoys: CardboardDecoy[],
  destroyedSet: Set<string>,
  damagedSet: Set<string>
): SingleRayOutcome {
  const muzzle: Vec3 = {
    x: shooter.x,
    y: 1.48,
    z: shooter.z,
  };
  let rayOrigin: Vec3 = muzzle;
  let rayDir: Vec3 = normalize(sub(aimPoint, muzzle));

  const segments: ShotTraceSegment[] = [];
  let penetrated = false;
  let ricocheted = false;
  let damageMultiplier = pelletPowerScale;
  let stoppedAtPoint: Vec3 | null = null;
  let barrelTriggered: string | undefined;
  let decoyHit: string | undefined;
  let hitFighter = false;
  let hitZone: HitZone | undefined;
  let damageDealt = 0;
  let inflictedInjury: 'BROKEN_ARM' | 'BROKEN_LEG' | undefined;

  const wallZ = targetBlocks[0]?.worldPos.z ?? (target.side === 'ENEMY' ? -13.8 : 13.8);
  const wallHit = pointAtZPlane(rayOrigin, rayDir, wallZ);

  if (wallHit) {
    const p = wallHit.point;
    const hitBlock = targetBlocks.find(
      (b) =>
        b.hp > 0 &&
        Math.abs(p.x - b.worldPos.x) <= b.width * 0.51 &&
        Math.abs(p.y - b.worldPos.y) <= b.height * 0.51
    );

    if (hitBlock) {
      if (ammo === 'BUNKER_BUSTER') {
        for (const b of targetBlocks) {
          if (b.hp <= 0) continue;
          const dist = Math.hypot(
            b.worldPos.x - hitBlock.worldPos.x,
            b.worldPos.y - hitBlock.worldPos.y
          );
          if (dist <= 1.12) {
            const dmg = b.material === 'STEEL' ? 2 : 3;
            b.hp = Math.max(0, b.hp - dmg);
            if (b.hp === 0) destroyedSet.add(b.id);
            else damagedSet.add(b.id);
          }
        }

        for (const barrel of targetBarrels) {
          if (!barrel.exploded && Math.abs(barrel.worldPos.x - p.x) <= 1.55) {
            barrelTriggered = barrel.id;
            damageDealt += detonateBarrel(
              barrel,
              shooter.baseDamage,
              target,
              targetBlocks,
              destroyedSet,
              damagedSet
            );
          }
        }

        if (
          Math.abs(target.x - p.x) <= 0.95 &&
          !(target.stance === 'DIVE_ROLL' && target.diveTimer > 0.22)
        ) {
          hitFighter = true;
          hitZone = 'TORSO';
          damageDealt += Math.round(shooter.baseDamage * 0.55);
          penetrated = true;
        }

        segments.push({ from: rayOrigin, to: p });
        stoppedAtPoint = p;
      } else if (hitBlock.material === 'WOOD') {
        hitBlock.hp = 0;
        destroyedSet.add(hitBlock.id);
        penetrated = true;
        damageMultiplier *= 0.85;
        segments.push({ from: rayOrigin, to: p });
        rayOrigin = p;
      } else if (hitBlock.material === 'BRICK') {
        hitBlock.hp = Math.max(0, hitBlock.hp - 1);
        if (hitBlock.hp === 0) destroyedSet.add(hitBlock.id);
        else damagedSet.add(hitBlock.id);

        if (ammo === 'ARMOR_PIERCING') {
          penetrated = true;
          damageMultiplier *= 0.95;
          segments.push({ from: rayOrigin, to: p });
          rayOrigin = p;
        } else {
          segments.push({ from: rayOrigin, to: p });
          stoppedAtPoint = p;
        }
      } else if (hitBlock.material === 'STEEL') {
        if (ammo === 'ARMOR_PIERCING') {
          hitBlock.hp = Math.max(0, hitBlock.hp - 1);
          if (hitBlock.hp === 0) destroyedSet.add(hitBlock.id);
          else damagedSet.add(hitBlock.id);
        }

        ricocheted = true;
        segments.push({ from: rayOrigin, to: p });

        const zSign = target.z > wallZ ? 1 : -1;
        const inwardBankX = Math.sin(hitBlock.angleY) * 1.35 + rayDir.x * 0.35;
        const reflectedDir = normalize({
          x: inwardBankX,
          y: rayDir.y * 0.45 - 0.08,
          z: zSign * Math.max(0.55, Math.abs(rayDir.z) * 0.72),
        });
        rayOrigin = p;
        rayDir = reflectedDir;
        damageMultiplier *= 1.15;
      }
    }
  }

  if (!stoppedAtPoint) {
    for (const barrel of targetBarrels) {
      if (barrel.exploded) continue;
      const bPlane = pointAtZPlane(rayOrigin, rayDir, barrel.worldPos.z);
      if (!bPlane) continue;
      const bp = bPlane.point;
      if (
        Math.abs(bp.x - barrel.worldPos.x) <= barrel.radius + 0.16 &&
        bp.y >= 0 &&
        bp.y <= barrel.height + 0.12
      ) {
        barrelTriggered = barrel.id;
        const splash = detonateBarrel(
          barrel,
          shooter.baseDamage,
          target,
          targetBlocks,
          destroyedSet,
          damagedSet
        );
        if (splash > 0) {
          hitFighter = true;
          hitZone = 'TORSO';
          damageDealt += splash;
        }
        segments.push({ from: rayOrigin, to: bp, isRicochet: ricocheted, penetrated });
        stoppedAtPoint = bp;
        break;
      }
    }
  }

  if (!stoppedAtPoint) {
    for (const decoy of targetDecoys) {
      if (!decoy.active) continue;
      const dPlane = pointAtZPlane(rayOrigin, rayDir, decoy.z);
      if (!dPlane) continue;
      const dp = dPlane.point;
      if (Math.abs(dp.x - decoy.x) <= 0.36 && dp.y >= 0 && dp.y <= 1.78) {
        decoy.active = false;
        decoy.hp = 0;
        decoyHit = decoy.id;
        segments.push({ from: rayOrigin, to: dp, isRicochet: ricocheted, penetrated });
        stoppedAtPoint = dp;
        break;
      }
    }
  }

  if (!stoppedAtPoint) {
    const fPlane = pointAtZPlane(rayOrigin, rayDir, target.z);
    if (fPlane) {
      const fp = fPlane.point;
      const zone = testFighterHitZone(target, fp);
      if (zone) {
        hitFighter = true;
        hitZone = zone;

        let zoneMult = 1.0;
        if (zone === 'HEAD') zoneMult = 1.6;
        else if (zone === 'ARM') {
          zoneMult = 0.85;
          target.injuries.brokenArm = true;
          inflictedInjury = 'BROKEN_ARM';
        } else if (zone === 'LEG') {
          zoneMult = 0.85;
          target.injuries.brokenLeg = true;
          inflictedInjury = 'BROKEN_LEG';
        }

        if (ammo === 'BUNKER_BUSTER') {
          zoneMult *= 1.2;
          for (const b of targetBlocks) {
            if (b.hp > 0 && Math.abs(b.worldPos.x - fp.x) <= 1.0) {
              b.hp = Math.max(0, b.hp - 2);
              if (b.hp === 0) destroyedSet.add(b.id);
              else damagedSet.add(b.id);
            }
          }
        }

        damageDealt += Math.max(6, Math.round(shooter.baseDamage * damageMultiplier * zoneMult));
        segments.push({ from: rayOrigin, to: fp, isRicochet: ricocheted, penetrated });
        stoppedAtPoint = fp;
      } else {
        const farZ = target.z + (target.z < 0 ? -6 : 6);
        const farHit = pointAtZPlane(rayOrigin, rayDir, farZ);
        const endPt = farHit ? farHit.point : add(rayOrigin, scale(rayDir, 38));
        segments.push({ from: rayOrigin, to: endPt, isRicochet: ricocheted, penetrated });
        stoppedAtPoint = endPt;
      }
    }
  }

  const fallbackImpact = segments[segments.length - 1]?.to ?? aimPoint;

  return {
    segments,
    impactPoint: stoppedAtPoint ?? fallbackImpact,
    hitFighter,
    hitZone,
    damageDealt,
    penetrated,
    ricocheted,
    barrelTriggered,
    decoyHit,
    inflictedInjury,
  };
}

export function resolveShot(params: ResolveShotParams): ShotResolution {
  const {
    shooter,
    target,
    aimPoint,
    ammo,
    targetBlocks,
    targetBarrels,
    targetDecoys,
  } = params;

  const beforeIntegrity = getCoverIntegrityPercent(targetBlocks);
  const wasChestCoveredBefore = isPositionCoveredAtHeight(targetBlocks, target.x, 1.15);

  const destroyedSet = new Set<string>();
  const damagedSet = new Set<string>();

  // SCATTER_SHOT fires 3 tactical horizontal pellets (-0.62, 0, +0.62) ideal for blind-guessing wide lanes!
  const pelletOffsets =
    ammo === 'SCATTER_SHOT'
      ? [
          { dx: -0.62, dy: 0.04 },
          { dx: 0, dy: 0 },
          { dx: 0.62, dy: -0.04 },
        ]
      : [{ dx: 0, dy: 0 }];
  const pelletPowerScale = ammo === 'SCATTER_SHOT' ? 0.56 : 1.0;

  const allSegments: ShotTraceSegment[] = [];
  let hitFighter = false;
  let bestHitZone: HitZone | undefined;
  let totalDamageDealt = 0;
  let anyPenetrated = false;
  let anyRicocheted = false;
  let barrelTriggered: string | undefined;
  let decoyHit: string | undefined;
  let inflictedInjury: 'BROKEN_ARM' | 'BROKEN_LEG' | undefined;
  let bestImpactPoint: Vec3 = aimPoint;

  for (const offset of pelletOffsets) {
    const pelletAim: Vec3 = {
      x: aimPoint.x + offset.dx,
      y: Math.max(0.08, aimPoint.y + offset.dy),
      z: aimPoint.z,
    };
    const out = resolveSingleRay(
      shooter,
      target,
      pelletAim,
      ammo,
      pelletPowerScale,
      targetBlocks,
      targetBarrels,
      targetDecoys,
      destroyedSet,
      damagedSet
    );
    allSegments.push(...out.segments);
    if (out.penetrated) anyPenetrated = true;
    if (out.ricocheted) anyRicocheted = true;
    if (out.barrelTriggered) barrelTriggered = out.barrelTriggered;
    if (out.decoyHit) decoyHit = out.decoyHit;
    if (out.inflictedInjury) inflictedInjury = out.inflictedInjury;
    if (out.hitFighter) {
      hitFighter = true;
      totalDamageDealt += out.damageDealt;
      bestImpactPoint = out.impactPoint;
      if (!bestHitZone || out.hitZone === 'HEAD') {
        bestHitZone = out.hitZone;
      }
    } else if (!hitFighter && offset.dx === 0) {
      bestImpactPoint = out.impactPoint;
    }
  }

  if (hitFighter && totalDamageDealt > 0) {
    target.hp = Math.max(0, target.hp - totalDamageDealt);
  }

  const afterIntegrity = getCoverIntegrityPercent(targetBlocks);
  const wallDamagePercentDelta = Math.max(0, beforeIntegrity - afterIntegrity);
  const blindShot =
    hitFighter && (anyPenetrated || (wasChestCoveredBefore && !barrelTriggered));

  let primaryCallout: CalloutBadge | undefined;
  let secondaryCallout: CalloutBadge | undefined;

  if (decoyHit && !hitFighter) {
    primaryCallout = 'DECOY BAITED!';
  } else if (barrelTriggered) {
    primaryCallout = 'BARREL BLAST!';
    if (bestHitZone === 'HEAD') secondaryCallout = 'HEADSHOT!';
  } else if (hitFighter) {
    const zoneCallout: CalloutBadge =
      bestHitZone === 'HEAD'
        ? 'HEADSHOT!'
        : bestHitZone === 'ARM'
          ? 'BROKEN ARM!'
          : bestHitZone === 'LEG'
            ? 'BROKEN LEG!'
            : ammo === 'SCATTER_SHOT'
              ? 'SCATTER HIT!'
              : 'BODY SHOT!';

    if (anyRicocheted) {
      primaryCallout = 'RICOCHET!';
      secondaryCallout = zoneCallout;
    } else if (blindShot) {
      primaryCallout = 'BLIND SHOT!';
      if (zoneCallout !== 'BODY SHOT!') secondaryCallout = zoneCallout;
    } else {
      primaryCallout = zoneCallout;
    }
  }

  return {
    ammoUsed: ammo,
    segments: allSegments,
    impactPoint: bestImpactPoint,
    hitFighter,
    hitZone: bestHitZone,
    damageDealt: totalDamageDealt,
    blindShot,
    ricocheted: anyRicocheted,
    barrelTriggered,
    decoyHit,
    destroyedBlockIds: Array.from(destroyedSet),
    damagedBlockIds: Array.from(damagedSet),
    wallDamagePercentDelta,
    primaryCallout,
    secondaryCallout,
    inflictedInjury,
  };
}
