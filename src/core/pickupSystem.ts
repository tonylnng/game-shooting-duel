import {
  applyWallPatch,
  ENEMY_FIGHTER_Z,
  PLAYER_FIGHTER_Z,
} from './coverSystem';
import {
  BeachPickup,
  CoverBlock,
  FighterState,
  PickupKind,
} from './types';

let pickupSeq = 1;

export interface CollectedPickupEvent {
  pickup: BeachPickup;
  label: string;
  healedHp?: number;
  patchedBlockIds?: string[];
  cashEarned?: number;
}

const EXPOSED_LANES_X = [-4.45, -4.15, -0.55, 0.0, 0.55, 4.15, 4.45];
const SEMI_COVER_LANES_X = [-3.55, -2.85, -1.65, -1.15, 1.15, 1.65, 2.85, 3.55];

function pickRandom<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

export function createPickup(
  side: 'PLAYER' | 'ENEMY',
  kind: PickupKind,
  x: number,
  nowSec: number,
  amount = 1
): BeachPickup {
  const baseZ = side === 'PLAYER' ? PLAYER_FIGHTER_Z : ENEMY_FIGHTER_Z;
  const zJitter = ((pickupSeq % 3) - 1) * 0.18;
  return {
    id: `PK_${side}_${pickupSeq++}`,
    kind,
    x: Number(x.toFixed(2)),
    z: Number((baseZ + zJitter).toFixed(2)),
    amount,
    collected: false,
    spawnTime: nowSec,
    ttl: 16,
  };
}

export function spawnTurnPickups(
  side: 'PLAYER' | 'ENEMY',
  nowSec: number,
  fighterHpRatio: number,
  coverIntegrityPercent: number,
  rng: () => number = Math.random
): BeachPickup[] {
  const usedX: number[] = [];
  const chooseLane = (exposed: boolean): number => {
    const pool = exposed ? EXPOSED_LANES_X : SEMI_COVER_LANES_X;
    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate = pickRandom(pool, rng) + (rng() - 0.5) * 0.24;
      if (usedX.every((ux) => Math.abs(ux - candidate) > 0.62)) {
        usedX.push(candidate);
        return candidate;
      }
    }
    const fallback = (rng() - 0.5) * 8.4;
    usedX.push(fallback);
    return fallback;
  };

  const items: BeachPickup[] = [];

  items.push(createPickup(side, 'BULLET', chooseLane(false), nowSec, 1));
  items.push(createPickup(side, 'BULLET', chooseLane(true), nowSec, 1));
  if (rng() < 0.65) {
    items.push(createPickup(side, 'BULLET', chooseLane(false), nowSec, 1));
  }

  items.push(createPickup(side, 'CASH', chooseLane(false), nowSec, 1 + Math.floor(rng() * 2)));
  items.push(createPickup(side, 'CASH', chooseLane(true), nowSec, 2 + Math.floor(rng() * 3)));

  const specialPool: PickupKind[] = ['AMMO_AP', 'AMMO_BUSTER', 'AMMO_SCATTER'];
  items.push(createPickup(side, pickRandom(specialPool, rng), chooseLane(true), nowSec, 1));

  if (fighterHpRatio < 0.78 && rng() < 0.75) {
    items.push(createPickup(side, 'MEDKIT', chooseLane(true), nowSec, 1));
  } else if (coverIntegrityPercent < 78 && rng() < 0.75) {
    items.push(createPickup(side, 'WALL_PATCH', chooseLane(true), nowSec, 1));
  } else {
    items.push(createPickup(side, 'DECOY', chooseLane(false), nowSec, 1));
  }

  return items;
}

export function spawnBonusMidTurnPickup(
  existing: BeachPickup[],
  side: 'PLAYER' | 'ENEMY',
  nowSec: number,
  fighterHpRatio: number,
  coverIntegrityPercent: number,
  rng: () => number = Math.random
): BeachPickup | null {
  const active = existing.filter((p) => !p.collected);
  if (active.length >= 8) return null;

  let x = (rng() - 0.5) * 8.8;
  for (let i = 0; i < 8; i++) {
    const pool = rng() < 0.65 ? EXPOSED_LANES_X : SEMI_COVER_LANES_X;
    const candidate = pickRandom(pool, rng);
    if (active.every((p) => Math.abs(p.x - candidate) > 0.65)) {
      x = candidate;
      break;
    }
  }

  let kind: PickupKind = 'BULLET';
  const roll = rng();
  if (fighterHpRatio < 0.55 && roll < 0.35) {
    kind = 'MEDKIT';
  } else if (coverIntegrityPercent < 65 && roll < 0.35) {
    kind = 'WALL_PATCH';
  } else if (roll < 0.45) {
    kind = 'BULLET';
  } else if (roll < 0.65) {
    kind = 'CASH';
  } else if (roll < 0.82) {
    kind = pickRandom(['AMMO_AP', 'AMMO_BUSTER', 'AMMO_SCATTER'] as const, rng);
  } else {
    kind = 'DECOY';
  }

  const amount = kind === 'CASH' ? 2 + Math.floor(rng() * 3) : 1;
  return createPickup(side, kind, x, nowSec, amount);
}

export function collectNearbyPickups(
  fighter: FighterState,
  blocks: CoverBlock[],
  pickups: BeachPickup[]
): CollectedPickupEvent[] {
  const events: CollectedPickupEvent[] = [];
  const reach = fighter.stance === 'DIVE_ROLL' ? 0.92 : 0.72;

  for (const p of pickups) {
    if (p.collected) continue;
    if (Math.abs(p.x - fighter.x) > reach) continue;

    p.collected = true;

    switch (p.kind) {
      case 'BULLET':
        fighter.ammo.STANDARD += p.amount;
        events.push({ pickup: p, label: `+${p.amount} BULLET` });
        break;
      case 'AMMO_AP':
        fighter.ammo.ARMOR_PIERCING += p.amount;
        events.push({ pickup: p, label: '+1 PIERCE' });
        break;
      case 'AMMO_BUSTER':
        fighter.ammo.BUNKER_BUSTER += p.amount;
        events.push({ pickup: p, label: '+1 BUSTER' });
        break;
      case 'AMMO_SCATTER':
        fighter.ammo.SCATTER_SHOT += p.amount;
        events.push({ pickup: p, label: '+1 SCATTER' });
        break;
      case 'DECOY':
        fighter.decoyCharges += p.amount;
        events.push({ pickup: p, label: '+1 DECOY' });
        break;
      case 'MEDKIT': {
        const heal = Math.max(18, Math.round(fighter.maxHp * 0.18));
        const prev = fighter.hp;
        fighter.hp = Math.min(fighter.maxHp, fighter.hp + heal);
        const actual = fighter.hp - prev;
        events.push({
          pickup: p,
          label: `+${actual || heal} HP`,
          healedHp: actual,
        });
        break;
      }
      case 'WALL_PATCH': {
        const patched = applyWallPatch(blocks, fighter.x, 4);
        events.push({
          pickup: p,
          label: patched.length > 0 ? `WALL +${patched.length}` : 'WALL MAX',
          patchedBlockIds: patched,
        });
        break;
      }
      case 'CASH':
        events.push({
          pickup: p,
          label: `+${p.amount}`,
          cashEarned: p.amount,
        });
        break;
    }
  }

  return events;
}
