export type GamePhase =
  | 'PACK_OPENING'
  | 'LOBBY'
  | 'VS_INTRO'
  | 'ENEMY_HIDING_COUNTDOWN'
  | 'PLAYER_SHOOTING'
  | 'IMPACT_CAM'
  | 'TIME_TO_HIDE_COUNTDOWN'
  | 'PLAYER_HIDING'
  | 'MATCH_RESULT';

export type AmmoType = 'STANDARD' | 'ARMOR_PIERCING' | 'BUNKER_BUSTER' | 'SCATTER_SHOT';

export type CoverMaterial = 'WOOD' | 'BRICK' | 'STEEL';

export type HitZone = 'HEAD' | 'TORSO' | 'ARM' | 'LEG';

export type Stance = 'STAND' | 'CROUCH' | 'PRONE' | 'DIVE_ROLL';

export type ArenaId = 'SEA_ISLANDS' | 'RED_CANYON' | 'NEON_HARBOR';

export type HeroGender = 'FEMALE' | 'MALE';

export type PickupKind =
  | 'BULLET'
  | 'CASH'
  | 'MEDKIT'
  | 'AMMO_AP'
  | 'AMMO_BUSTER'
  | 'AMMO_SCATTER'
  | 'DECOY'
  | 'WALL_PATCH';

export type CalloutBadge =
  | 'HEADSHOT!'
  | 'BODY SHOT!'
  | 'BLIND SHOT!'
  | 'BROKEN ARM!'
  | 'BROKEN LEG!'
  | 'RICOCHET!'
  | 'BARREL BLAST!'
  | 'DECOY BAITED!'
  | 'SCATTER HIT!';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface InjuryState {
  brokenArm: boolean; // +85% sniper scope sway amplitude on next shooting turn
  brokenLeg: boolean; // -35% movement speed during hiding
}

export interface AmmoInventory {
  STANDARD: number;
  ARMOR_PIERCING: number;
  BUNKER_BUSTER: number;
  SCATTER_SHOT: number;
}

export interface CoverBlock {
  id: string;
  side: 'PLAYER' | 'ENEMY';
  wallIndex: 0 | 1;
  col: number;
  row: number;
  material: CoverMaterial;
  hp: number;
  maxHp: number;
  /** Tilt angle (radians around Y) for angled ricochet steel plates */
  angleY: number;
  width: number;
  height: number;
  depth: number;
  worldPos: Vec3;
}

export interface ExplosiveProp {
  id: string;
  side: 'PLAYER' | 'ENEMY';
  kind: 'FUEL_BARREL' | 'TNT_CRATE' | 'PLASMA_CELL';
  worldPos: Vec3;
  radius: number;
  height: number;
  exploded: boolean;
}

export interface CardboardDecoy {
  id: string;
  side: 'PLAYER' | 'ENEMY';
  x: number;
  z: number;
  active: boolean;
  hp: number;
  spawnTime: number;
}

export interface BeachPickup {
  id: string;
  kind: PickupKind;
  x: number;
  z: number;
  amount: number;
  collected: boolean;
  spawnTime: number;
  ttl: number;
}

export interface FighterState {
  side: 'PLAYER' | 'ENEMY';
  gender: HeroGender;
  name: string;
  title: string;
  combatPower: number;
  hp: number;
  maxHp: number;
  baseDamage: number;
  moveSpeed: number;
  x: number;
  z: number;
  facingDir: -1 | 1;
  stance: Stance;
  diveTimer: number;
  diveDir: -1 | 1;
  injuries: InjuryState;
  ammo: AmmoInventory;
  selectedAmmo: AmmoType;
  decoyCharges: number;
  outfitColors: {
    top: string;
    pants: string;
    shoes: string;
    hair: string;
    eyeColor: string;
    accent: string;
    hat?: 'NONE' | 'SAFARI' | 'VISOR';
  };
}

export interface ShotTraceSegment {
  from: Vec3;
  to: Vec3;
  isRicochet?: boolean;
  penetrated?: boolean;
}

export interface ShotResolution {
  ammoUsed: AmmoType;
  segments: ShotTraceSegment[];
  impactPoint: Vec3;
  hitFighter: boolean;
  hitZone?: HitZone;
  damageDealt: number;
  blindShot: boolean;
  ricocheted: boolean;
  barrelTriggered?: string;
  decoyHit?: string;
  destroyedBlockIds: string[];
  damagedBlockIds: string[];
  wallDamagePercentDelta: number;
  primaryCallout?: CalloutBadge;
  secondaryCallout?: CalloutBadge;
  inflictedInjury?: 'BROKEN_ARM' | 'BROKEN_LEG';
}

export type GearSlot = 'WEAPON' | 'TOP' | 'PANTS' | 'SHOES';

export type GearRarity = 'COMMON' | 'RARE' | 'EPIC';

export interface GearDefinition {
  id: string;
  name: string;
  slot: GearSlot;
  rarity: GearRarity;
  flavor: string;
  baseStat: number;
  statPerLevel: number;
  perkLabel: string;
  colorHex: string;
  specialBonus?: {
    startingAp?: number;
    startingBuster?: number;
    startingScatter?: number;
    startingDecoy?: number;
    speedBonus?: number;
    swayReduction?: number;
  };
}

export interface OwnedGearState {
  level: number;
  cards: number;
}

export interface TacticalQuest {
  id: string;
  title: string;
  kind: 'BLIND_SHOTS' | 'DECOY_BAITS' | 'LIMB_INJURIES' | 'BARREL_BLASTS' | 'WIN_MATCHES';
  progress: number;
  target: number;
  rewardCash: number;
  rewardGems: number;
  claimed: boolean;
}

export interface BoosterPackRewardItem {
  type: 'GEAR_CARDS' | 'CASH' | 'BRICKS' | 'GEMS';
  gearId?: string;
  amount: number;
  label: string;
  rarity: GearRarity;
}

export interface PlayerProfile {
  version: number;
  playerName: string;
  heroGender: HeroGender;
  level: number;
  xp: number;
  trophies: number;
  cash: number;
  bricks: number;
  gems: number;
  selectedArena: ArenaId;
  wallTier: number;
  equipped: Record<GearSlot, string>;
  ownedGear: Record<string, OwnedGearState>;
  quests: TacticalQuest[];
  pendingPacks: GearRarity[];
  freeGemsClaimsLeft: number;
  stats: {
    wins: number;
    matches: number;
    blindShots: number;
    limbHits: number;
    barrelsPopped: number;
    decoysBaited: number;
  };
}
