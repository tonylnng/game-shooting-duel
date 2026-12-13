import { ENEMY_FIGHTER_Z, PLAYER_FIGHTER_Z } from './coverSystem';
import {
  ArenaId,
  BoosterPackRewardItem,
  FighterState,
  GearDefinition,
  GearRarity,
  HeroGender,
  PlayerProfile,
  TacticalQuest,
} from './types';

export const SAVE_STORAGE_KEY = 'island_sniper_duel_save_v2';

export interface ArenaDefinition {
  id: ArenaId;
  index: number;
  title: string;
  subtitle: string;
  requiredTrophies: number;
  recommendedPower: number;
  winTrophies: number;
  lossTrophies: number;
  rewardCash: number;
  rewardBricks: number;
  packDropChance: number;
  rivals: Array<{
    name: string;
    title: string;
    gender: HeroGender;
    topColor: string;
    pantsColor: string;
    hairColor: string;
    eyeColor: string;
    hat: 'NONE' | 'SAFARI' | 'VISOR';
  }>;
}

export const ARENAS: Record<ArenaId, ArenaDefinition> = {
  SEA_ISLANDS: {
    id: 'SEA_ISLANDS',
    index: 1,
    title: 'ARENA 1',
    subtitle: 'SEA ISLANDS',
    requiredTrophies: 0,
    recommendedPower: 200,
    winTrophies: 20,
    lossTrophies: 6,
    rewardCash: 135,
    rewardBricks: 5,
    packDropChance: 0.75,
    rivals: [
      {
        name: 'DESTROYER',
        title: 'Beach Raider',
        gender: 'MALE',
        topColor: '#f8fafc',
        pantsColor: '#854d0e',
        hairColor: '#4a2e1b',
        eyeColor: '#d97706',
        hat: 'SAFARI',
      },
      {
        name: 'CORAL VIPER',
        title: 'Lagoon Scout',
        gender: 'FEMALE',
        topColor: '#ef4444',
        pantsColor: '#1e293b',
        hairColor: '#1e1b4b',
        eyeColor: '#ec4899',
        hat: 'NONE',
      },
      {
        name: 'REEF HAWK',
        title: 'Tide Sniper',
        gender: 'MALE',
        topColor: '#0284c7',
        pantsColor: '#1e293b',
        hairColor: '#e2e8f0',
        eyeColor: '#0ea5e9',
        hat: 'NONE',
      },
    ],
  },
  RED_CANYON: {
    id: 'RED_CANYON',
    index: 2,
    title: 'ARENA 2',
    subtitle: 'RED CANYON GORGE',
    requiredTrophies: 45,
    recommendedPower: 330,
    winTrophies: 26,
    lossTrophies: 10,
    rewardCash: 220,
    rewardBricks: 9,
    packDropChance: 0.85,
    rivals: [
      {
        name: 'DYNAMITE VAL',
        title: 'Canyon Sapper',
        gender: 'FEMALE',
        topColor: '#dc2626',
        pantsColor: '#292524',
        hairColor: '#f97316',
        eyeColor: '#f59e0b',
        hat: 'SAFARI',
      },
      {
        name: 'DEADEYE DUKE',
        title: 'Mesa Marksman',
        gender: 'MALE',
        topColor: '#78350f',
        pantsColor: '#1c1917',
        hairColor: '#d6d3d1',
        eyeColor: '#ef4444',
        hat: 'SAFARI',
      },
      {
        name: 'COPPER FANG',
        title: 'Buster Specialist',
        gender: 'FEMALE',
        topColor: '#ea580c',
        pantsColor: '#18181b',
        hairColor: '#27272a',
        eyeColor: '#22c55e',
        hat: 'NONE',
      },
    ],
  },
  NEON_HARBOR: {
    id: 'NEON_HARBOR',
    index: 3,
    title: 'ARENA 3',
    subtitle: 'NEON HARBOR ROOFTOPS',
    requiredTrophies: 110,
    recommendedPower: 480,
    winTrophies: 34,
    lossTrophies: 14,
    rewardCash: 360,
    rewardBricks: 14,
    packDropChance: 1.0,
    rivals: [
      {
        name: 'PHANTOM ZERO',
        title: 'Ricochet Ace',
        gender: 'MALE',
        topColor: '#06b6d4',
        pantsColor: '#0f172a',
        hairColor: '#f1f5f9',
        eyeColor: '#22d3ee',
        hat: 'VISOR',
      },
      {
        name: 'CHROME VALKYRIE',
        title: 'Scatter Queen',
        gender: 'FEMALE',
        topColor: '#ec4899',
        pantsColor: '#1e1b4b',
        hairColor: '#f472b6',
        eyeColor: '#a855f7',
        hat: 'VISOR',
      },
      {
        name: 'SPECTRE-9',
        title: 'Harbor Overlord',
        gender: 'MALE',
        topColor: '#8b5cf6',
        pantsColor: '#09090b',
        hairColor: '#38bdf8',
        eyeColor: '#f43f5e',
        hat: 'VISOR',
      },
    ],
  },
};

export const GEAR_CATALOG: Record<string, GearDefinition> = {
  wpn_carbine: {
    id: 'wpn_carbine',
    name: 'ISLAND CARBINE',
    slot: 'WEAPON',
    rarity: 'COMMON',
    flavor: 'Sleek tactical bolt-action rifle tuned for coastal duels.',
    baseStat: 46,
    statPerLevel: 8,
    perkLabel: 'Precision Bolt Action',
    colorHex: '#334155',
  },
  wpn_piercer: {
    id: 'wpn_piercer',
    name: 'CANYON PIERCER',
    slot: 'WEAPON',
    rarity: 'RARE',
    flavor: 'Heavy tungsten barrel built to wall-bang through brick.',
    baseStat: 58,
    statPerLevel: 10,
    perkLabel: '+1 Pierce Round every match',
    colorHex: '#b45309',
    specialBonus: { startingAp: 1 },
  },
  wpn_railgun: {
    id: 'wpn_railgun',
    name: 'NEON RAIL-SNIPER',
    slot: 'WEAPON',
    rarity: 'EPIC',
    flavor: 'Magnetic accelerator loaded with triple-spread scatter shells.',
    baseStat: 72,
    statPerLevel: 12,
    perkLabel: '+1 Pierce & +1 Scatter Round',
    colorHex: '#06b6d4',
    specialBonus: { startingAp: 1, startingScatter: 1 },
  },

  top_tracksuit: {
    id: 'top_tracksuit',
    name: 'STRIKER JACKET',
    slot: 'TOP',
    rarity: 'COMMON',
    flavor: 'Iconic gold-black anime tactical jacket built for bold duels.',
    baseStat: 74,
    statPerLevel: 12,
    perkLabel: 'Lightweight Mobility',
    colorHex: '#facc15',
  },
  top_flak: {
    id: 'top_flak',
    name: 'CRIMSON TRENCH',
    slot: 'TOP',
    rarity: 'RARE',
    flavor: 'Armored crimson agent coat with folded decoy rig.',
    baseStat: 94,
    statPerLevel: 15,
    perkLabel: '+1 Cardboard Decoy at match start',
    colorHex: '#ef4444',
    specialBonus: { startingDecoy: 1 },
  },
  top_cyber: {
    id: 'top_cyber',
    name: 'PHANTOM EXO-COAT',
    slot: 'TOP',
    rarity: 'EPIC',
    flavor: 'Gyro-stabilized sleeves steady even injured arms.',
    baseStat: 120,
    statPerLevel: 18,
    perkLabel: '-35% Scope Sway & +1 Buster Round',
    colorHex: '#06b6d4',
    specialBonus: { swayReduction: 0.35, startingBuster: 1 },
  },

  pnt_track: {
    id: 'pnt_track',
    name: 'STRIKER TROUSERS',
    slot: 'PANTS',
    rarity: 'COMMON',
    flavor: 'Tailored dark-stripe combat trousers with ammo loops.',
    baseStat: 64,
    statPerLevel: 10,
    perkLabel: 'Agile Crouch & Crawl',
    colorHex: '#1e293b',
  },
  pnt_cargo: {
    id: 'pnt_cargo',
    name: 'SAPPER CARGO PANTS',
    slot: 'PANTS',
    rarity: 'RARE',
    flavor: 'Demolition pouches loaded with bunker-buster shells.',
    baseStat: 82,
    statPerLevel: 13,
    perkLabel: '+1 Bunker-Buster Round',
    colorHex: '#451a03',
    specialBonus: { startingBuster: 1 },
  },
  pnt_stealth: {
    id: 'pnt_stealth',
    name: 'NEON WEAVE GREAVES',
    slot: 'PANTS',
    rarity: 'EPIC',
    flavor: 'Carbon-mesh leg plates with extra scatter & decoy charges.',
    baseStat: 104,
    statPerLevel: 16,
    perkLabel: '+1 Scatter Round & +1 Decoy',
    colorHex: '#0f172a',
    specialBonus: { startingScatter: 1, startingDecoy: 1 },
  },

  sho_boots: {
    id: 'sho_boots',
    name: 'STRIKER BOOTS',
    slot: 'SHOES',
    rarity: 'COMMON',
    flavor: 'High-top tactical sneakers with reinforced ankle guards.',
    baseStat: 48,
    statPerLevel: 8,
    perkLabel: 'Firm Sand Grip',
    colorHex: '#18181b',
  },
  sho_runners: {
    id: 'sho_runners',
    name: 'DUNE STRIDERS',
    slot: 'SHOES',
    rarity: 'RARE',
    flavor: 'Spring-soled runners made for lightning beach dashes.',
    baseStat: 62,
    statPerLevel: 10,
    perkLabel: '+14% Beach Dodge Speed',
    colorHex: '#dc2626',
    specialBonus: { speedBonus: 0.14 },
  },
  sho_jetboots: {
    id: 'sho_jetboots',
    name: 'MAG-LEV STOMPERS',
    slot: 'SHOES',
    rarity: 'EPIC',
    flavor: 'Micro-thruster heels propel acrobatic dive-rolls.',
    baseStat: 82,
    statPerLevel: 13,
    perkLabel: '+24% Beach Dodge Speed',
    colorHex: '#7c3aed',
    specialBonus: { speedBonus: 0.24 },
  },
};

export function createInitialQuests(): TacticalQuest[] {
  return [
    {
      id: 'q_blind',
      title: 'SCORE 5 BLIND SHOTS',
      kind: 'BLIND_SHOTS',
      progress: 0,
      target: 5,
      rewardCash: 250,
      rewardGems: 15,
      claimed: false,
    },
    {
      id: 'q_limb',
      title: 'INFLICT 4 LIMB INJURIES',
      kind: 'LIMB_INJURIES',
      progress: 0,
      target: 4,
      rewardCash: 220,
      rewardGems: 12,
      claimed: false,
    },
    {
      id: 'q_decoy',
      title: 'BAIT 3 SHOTS WITH DECOYS',
      kind: 'DECOY_BAITS',
      progress: 0,
      target: 3,
      rewardCash: 240,
      rewardGems: 15,
      claimed: false,
    },
    {
      id: 'q_barrel',
      title: 'DETONATE 3 EXPLOSIVE BARRELS',
      kind: 'BARREL_BLASTS',
      progress: 0,
      target: 3,
      rewardCash: 260,
      rewardGems: 18,
      claimed: false,
    },
  ];
}

export function createDefaultProfile(): PlayerProfile {
  return {
    version: 2,
    playerName: 'NOVA',
    heroGender: 'FEMALE',
    level: 2,
    xp: 40,
    trophies: 8,
    cash: 270,
    bricks: 11,
    gems: 24,
    selectedArena: 'SEA_ISLANDS',
    wallTier: 1,
    equipped: {
      WEAPON: 'wpn_carbine',
      TOP: 'top_tracksuit',
      PANTS: 'pnt_track',
      SHOES: 'sho_boots',
    },
    ownedGear: {
      wpn_carbine: { level: 2, cards: 3 },
      top_tracksuit: { level: 2, cards: 4 },
      pnt_track: { level: 2, cards: 8 },
      sho_boots: { level: 2, cards: 13 },
    },
    quests: createInitialQuests(),
    pendingPacks: ['COMMON'],
    freeGemsClaimsLeft: 3,
    stats: {
      wins: 0,
      matches: 0,
      blindShots: 0,
      limbHits: 0,
      barrelsPopped: 0,
      decoysBaited: 0,
    },
  };
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return createDefaultProfile();
    const parsed = JSON.parse(raw) as PlayerProfile;
    if (!parsed || !parsed.equipped) {
      return createDefaultProfile();
    }
    if (!parsed.heroGender) {
      parsed.heroGender = 'FEMALE';
    }
    return parsed;
  } catch {
    return createDefaultProfile();
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function toggleHeroGender(profile: PlayerProfile): void {
  if (profile.heroGender === 'FEMALE') {
    profile.heroGender = 'MALE';
    if (profile.playerName === 'NOVA' || profile.playerName === 'Player#5294') {
      profile.playerName = 'KAI';
    }
  } else {
    profile.heroGender = 'FEMALE';
    if (profile.playerName === 'KAI' || profile.playerName === 'Player#5294') {
      profile.playerName = 'NOVA';
    }
  }
}

export function getGearEffectiveStat(gearId: string, level: number): number {
  const def = GEAR_CATALOG[gearId];
  if (!def) return 0;
  return def.baseStat + Math.max(0, level - 1) * def.statPerLevel;
}

export function getGearUpgradeCost(level: number): { cash: number; cards: number } {
  return {
    cash: 120 + (level - 1) * 80,
    cards: Math.max(2, level * 2),
  };
}

export function getWallUpgradeBrickCost(wallTier: number): number {
  return wallTier * 8;
}

export function calculatePlayerStats(profile: PlayerProfile): {
  damage: number;
  maxHp: number;
  combatPower: number;
  moveSpeed: number;
  swayReduction: number;
  startingAp: number;
  startingBuster: number;
  startingScatter: number;
  startingDecoy: number;
} {
  const wpnId = profile.equipped.WEAPON;
  const topId = profile.equipped.TOP;
  const pntId = profile.equipped.PANTS;
  const shoId = profile.equipped.SHOES;

  const wpnLvl = profile.ownedGear[wpnId]?.level ?? 1;
  const topLvl = profile.ownedGear[topId]?.level ?? 1;
  const pntLvl = profile.ownedGear[pntId]?.level ?? 1;
  const shoLvl = profile.ownedGear[shoId]?.level ?? 1;

  const damage = getGearEffectiveStat(wpnId, wpnLvl);
  const maxHp =
    getGearEffectiveStat(topId, topLvl) +
    getGearEffectiveStat(pntId, pntLvl) +
    getGearEffectiveStat(shoId, shoLvl);

  let speedBonus = 0;
  let swayReduction = 0;
  let startingAp = 0;
  let startingBuster = 0;
  let startingScatter = 0;
  let startingDecoy = 1;

  for (const id of [wpnId, topId, pntId, shoId]) {
    const bonus = GEAR_CATALOG[id]?.specialBonus;
    if (!bonus) continue;
    speedBonus += bonus.speedBonus ?? 0;
    swayReduction += bonus.swayReduction ?? 0;
    startingAp += bonus.startingAp ?? 0;
    startingBuster += bonus.startingBuster ?? 0;
    startingScatter += bonus.startingScatter ?? 0;
    startingDecoy += bonus.startingDecoy ?? 0;
  }

  const wallBonusPower = (profile.wallTier - 1) * 22;
  const perkPower = (startingAp + startingBuster + startingScatter) * 14;
  const combatPower = Math.round(damage * 1.35 + maxHp * 0.95 + wallBonusPower + perkPower);

  return {
    damage,
    maxHp,
    combatPower,
    moveSpeed: Number((4.95 * (1 + speedBonus)).toFixed(2)),
    swayReduction: Math.min(0.6, swayReduction),
    startingAp,
    startingBuster,
    startingScatter,
    startingDecoy,
  };
}

export function upgradeGear(profile: PlayerProfile, gearId: string): boolean {
  const owned = profile.ownedGear[gearId];
  if (!owned) return false;
  const cost = getGearUpgradeCost(owned.level);
  if (profile.cash < cost.cash || owned.cards < cost.cards) {
    return false;
  }
  profile.cash -= cost.cash;
  owned.cards -= cost.cards;
  owned.level += 1;
  addPlayerXp(profile, 18);
  return true;
}

export function equipGear(profile: PlayerProfile, gearId: string): boolean {
  const def = GEAR_CATALOG[gearId];
  if (!def || !profile.ownedGear[gearId]) return false;
  profile.equipped[def.slot] = gearId;
  return true;
}

export function upgradeWallBlueprint(profile: PlayerProfile): boolean {
  if (profile.wallTier >= 5) return false;
  const cost = getWallUpgradeBrickCost(profile.wallTier);
  if (profile.bricks < cost) return false;
  profile.bricks -= cost;
  profile.wallTier += 1;
  addPlayerXp(profile, 22);
  return true;
}

export function addPlayerXp(profile: PlayerProfile, amount: number): void {
  profile.xp += amount;
  while (profile.xp >= profile.level * 35) {
    profile.xp -= profile.level * 35;
    profile.level += 1;
    profile.gems += 5;
  }
}

export function openBoosterPack(
  profile: PlayerProfile,
  rarity: GearRarity,
  rng: () => number = Math.random
): BoosterPackRewardItem[] {
  const rewards: BoosterPackRewardItem[] = [];
  const allGear = Object.values(GEAR_CATALOG);

  const eligiblePool =
    rarity === 'EPIC'
      ? allGear.filter((g) => g.rarity === 'EPIC' || g.rarity === 'RARE')
      : rarity === 'RARE'
        ? allGear.filter((g) => g.rarity === 'RARE' || g.rarity === 'COMMON')
        : allGear;

  const cardDrops = rarity === 'EPIC' ? 3 : 2;
  for (let i = 0; i < cardDrops; i++) {
    const picked = eligiblePool[Math.floor(rng() * eligiblePool.length) % eligiblePool.length];
    const cardsCount = rarity === 'EPIC' ? 4 : rarity === 'RARE' ? 3 : 2;
    if (!profile.ownedGear[picked.id]) {
      profile.ownedGear[picked.id] = { level: 1, cards: cardsCount };
    } else {
      profile.ownedGear[picked.id].cards += cardsCount;
    }
    rewards.push({
      type: 'GEAR_CARDS',
      gearId: picked.id,
      amount: cardsCount,
      label: `${picked.name} x${cardsCount}`,
      rarity: picked.rarity,
    });
  }

  const cashBonus = rarity === 'EPIC' ? 320 : rarity === 'RARE' ? 160 : 85;
  profile.cash += cashBonus;
  rewards.push({
    type: 'CASH',
    amount: cashBonus,
    label: `CASH +${cashBonus}`,
    rarity: 'COMMON',
  });

  const brickBonus = rarity === 'EPIC' ? 12 : rarity === 'RARE' ? 7 : 4;
  profile.bricks += brickBonus;
  rewards.push({
    type: 'BRICKS',
    amount: brickBonus,
    label: `BRICKS +${brickBonus}`,
    rarity: rarity === 'COMMON' ? 'COMMON' : 'RARE',
  });

  addPlayerXp(profile, 15);
  return rewards;
}

export function recordQuestProgress(
  profile: PlayerProfile,
  kind: TacticalQuest['kind'],
  delta = 1
): TacticalQuest | null {
  let updated: TacticalQuest | null = null;
  for (const q of profile.quests) {
    if (q.kind === kind && !q.claimed && q.progress < q.target) {
      q.progress = Math.min(q.target, q.progress + delta);
      updated = q;
    }
  }
  return updated;
}

export function claimQuestReward(profile: PlayerProfile, questId: string): boolean {
  const q = profile.quests.find((item) => item.id === questId);
  if (!q || q.claimed || q.progress < q.target) return false;
  q.claimed = true;
  profile.cash += q.rewardCash;
  profile.gems += q.rewardGems;
  addPlayerXp(profile, 25);
  return true;
}

export function buildPlayerFighter(profile: PlayerProfile): FighterState {
  const stats = calculatePlayerStats(profile);
  const isFemale = profile.heroGender === 'FEMALE';

  const defaultTop = isFemale ? '#facc15' : '#2563eb';
  const equippedTopId = profile.equipped.TOP;
  const topColor =
    equippedTopId === 'top_tracksuit' && !isFemale
      ? '#1d4ed8'
      : GEAR_CATALOG[equippedTopId]?.colorHex ?? defaultTop;
  const pantsColor = GEAR_CATALOG[profile.equipped.PANTS]?.colorHex ?? '#1e293b';
  const shoesColor = GEAR_CATALOG[profile.equipped.SHOES]?.colorHex ?? '#18181b';

  return {
    side: 'PLAYER',
    gender: profile.heroGender,
    name: profile.playerName,
    title: isFemale ? `Lv.${profile.level} Phantom Agent` : `Lv.${profile.level} Tactical Ace`,
    combatPower: stats.combatPower,
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    baseDamage: stats.damage,
    moveSpeed: stats.moveSpeed,
    x: -2.45, // Start strictly centered behind Left Cover Wall!
    z: PLAYER_FIGHTER_Z,
    facingDir: 1,
    stance: 'STAND',
    diveTimer: 0,
    diveDir: 1,
    injuries: { brokenArm: false, brokenLeg: false },
    ammo: {
      STANDARD: 2,
      ARMOR_PIERCING: stats.startingAp,
      BUNKER_BUSTER: stats.startingBuster,
      SCATTER_SHOT: stats.startingScatter,
    },
    selectedAmmo: 'STANDARD',
    decoyCharges: stats.startingDecoy,
    outfitColors: {
      top: topColor,
      pants: pantsColor,
      shoes: shoesColor,
      hair: isFemale ? '#fcd34d' : '#e2e8f0',
      eyeColor: isFemale ? '#2563eb' : '#06b6d4',
      accent: '#18181b',
      hat: profile.equipped.TOP === 'top_cyber' ? 'VISOR' : 'NONE',
    },
  };
}

export function buildEnemyFighter(
  arenaId: ArenaId,
  playerCombatPower: number,
  rng: () => number = Math.random
): FighterState {
  const arena = ARENAS[arenaId];
  const rival = arena.rivals[Math.floor(rng() * arena.rivals.length) % arena.rivals.length];

  const targetPower = Math.round(
    arena.recommendedPower * 0.55 + playerCombatPower * 0.48 + (rng() - 0.45) * 26
  );
  const scaleFactor = Math.max(0.82, targetPower / 240);

  const maxHp = Math.round(176 * scaleFactor);
  const baseDamage = Math.round(42 * scaleFactor);

  return {
    side: 'ENEMY',
    gender: rival.gender,
    name: rival.name,
    title: rival.title,
    combatPower: Math.max(150, targetPower),
    hp: maxHp,
    maxHp,
    baseDamage,
    moveSpeed: arenaId === 'NEON_HARBOR' ? 4.4 : arenaId === 'RED_CANYON' ? 4.0 : 3.65,
    x: 2.45, // Start strictly centered behind Right Cover Wall!
    z: ENEMY_FIGHTER_Z,
    facingDir: -1,
    stance: 'CROUCH',
    diveTimer: 0,
    diveDir: -1,
    injuries: { brokenArm: false, brokenLeg: false },
    ammo: {
      STANDARD: 2,
      ARMOR_PIERCING: arenaId === 'NEON_HARBOR' ? 1 : 0,
      BUNKER_BUSTER: arenaId === 'RED_CANYON' ? 1 : 0,
      SCATTER_SHOT: arenaId === 'NEON_HARBOR' ? 1 : 0,
    },
    selectedAmmo: 'STANDARD',
    decoyCharges: arenaId === 'SEA_ISLANDS' ? 0 : 1,
    outfitColors: {
      top: rival.topColor,
      pants: rival.pantsColor,
      shoes: '#1e293b',
      hair: rival.hairColor,
      eyeColor: rival.eyeColor,
      accent: '#dc2626',
      hat: rival.hat,
    },
  };
}
