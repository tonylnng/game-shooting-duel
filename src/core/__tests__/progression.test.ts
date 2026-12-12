import { describe, expect, it } from 'vitest';
import {
  calculatePlayerStats,
  claimQuestReward,
  createDefaultProfile,
  openBoosterPack,
  recordQuestProgress,
  upgradeGear,
  upgradeWallBlueprint,
} from '../progression';

describe('Arcade Meta-Progression & Economy', () => {
  it('upgrades gear and wall blueprints, increasing Combat Power', () => {
    const profile = createDefaultProfile();
    const before = calculatePlayerStats(profile);

    profile.cash = 500;
    profile.ownedGear.sho_boots.cards = 20;
    const upgradedGear = upgradeGear(profile, 'sho_boots');
    expect(upgradedGear).toBe(true);

    profile.bricks = 25;
    const upgradedWall = upgradeWallBlueprint(profile);
    expect(upgradedWall).toBe(true);
    expect(profile.wallTier).toBe(2);

    const after = calculatePlayerStats(profile);
    expect(after.maxHp).toBeGreaterThan(before.maxHp);
    expect(after.combatPower).toBeGreaterThan(before.combatPower);
  });

  it('opens foil booster packs and tracks tactical quests through reward claim', () => {
    const profile = createDefaultProfile();
    const cashBefore = profile.cash;

    const rewards = openBoosterPack(profile, 'RARE', () => 0.42);
    expect(rewards.length).toBeGreaterThanOrEqual(4);
    expect(profile.cash).toBeGreaterThan(cashBefore);

    for (let i = 0; i < 5; i++) {
      recordQuestProgress(profile, 'BLIND_SHOTS', 1);
    }
    const quest = profile.quests.find((q) => q.kind === 'BLIND_SHOTS')!;
    expect(quest.progress).toBe(quest.target);

    const claimed = claimQuestReward(profile, quest.id);
    expect(claimed).toBe(true);
    expect(quest.claimed).toBe(true);
  });
});
