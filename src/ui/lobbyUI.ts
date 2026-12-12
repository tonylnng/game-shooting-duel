import { SoundEffects } from '../audio/sfx';
import {
  ARENAS,
  calculatePlayerStats,
  claimQuestReward,
  equipGear,
  GEAR_CATALOG,
  getGearEffectiveStat,
  getGearUpgradeCost,
  getWallUpgradeBrickCost,
  openBoosterPack,
  saveProfile,
  toggleHeroGender,
  upgradeGear,
  upgradeWallBlueprint,
} from '../core/progression';
import {
  ArenaId,
  BoosterPackRewardItem,
  FighterState,
  GearRarity,
  PlayerProfile,
} from '../core/types';

export type LobbyTab = 'INVENTORY' | 'LOBBY' | 'WALLS' | 'SHOP' | 'QUESTS';

export interface LobbyCallbacks {
  onArenaChanged: (arena: ArenaId) => void;
  onAppearanceChanged: () => void;
  onStartMatch: () => void;
  onOpenPackScreen: (rarity: GearRarity) => void;
}

const ARENA_ORDER: ArenaId[] = ['SEA_ISLANDS', 'RED_CANYON', 'NEON_HARBOR'];

export class LobbyUI {
  private root: HTMLElement;
  private sfx: SoundEffects;
  private callbacks: LobbyCallbacks;
  private activeTab: LobbyTab = 'LOBBY';

  constructor(root: HTMLElement, sfx: SoundEffects, callbacks: LobbyCallbacks) {
    this.root = root;
    this.sfx = sfx;
    this.callbacks = callbacks;
  }

  public renderPackOpening(
    profile: PlayerProfile,
    rarity: GearRarity,
    onDone: () => void
  ): void {
    let openedRewards: BoosterPackRewardItem[] | null = null;

    const draw = () => {
      if (!openedRewards) {
        this.root.innerHTML = `
          <div class="pack-screen">
            <div class="arcade-text-shadow" style="font-size: 16px; font-weight: 900; letter-spacing: 1px;">
              ${rarity} TACTICAL BOOSTER
            </div>
            <button id="open-foil-btn" class="foil-pack-btn rarity-${rarity}">
              <div class="pack-emblem"><span>🎯</span></div>
              <div style="color:#0f172a; font-weight:900; font-size:12px;">ISLAND DUEL</div>
            </button>
            <div class="arcade-text-shadow" style="font-size: 20px; font-weight: 900; margin-top: 12px;">
              TAP TO OPEN
            </div>
          </div>
        `;
        this.root.querySelector('#open-foil-btn')?.addEventListener('click', () => {
          this.sfx.playPackRip();
          openedRewards = openBoosterPack(profile, rarity);
          saveProfile(profile);
          draw();
        });
      } else {
        const cardsHtml = openedRewards
          .map(
            (r) => `
              <div class="reward-item-card">
                <div style="font-size: 10px; opacity: 0.75;">${r.rarity}</div>
                <div style="font-size: 13px; margin-top: 4px;">${r.label}</div>
              </div>
            `
          )
          .join('');

        this.root.innerHTML = `
          <div class="pack-screen">
            <div class="arcade-text-shadow" style="font-size: 24px; font-weight: 900;">
              REWARD SUMMARY
            </div>
            <div class="reward-cards-list">${cardsHtml}</div>
            <button id="pack-continue-btn" class="find-match-btn" style="width: 62%; font-size: 17px; margin-top: 10px;">
              COLLECT
            </button>
          </div>
        `;
        this.root.querySelector('#pack-continue-btn')?.addEventListener('click', () => {
          this.sfx.playUiClick();
          onDone();
        });
      }
    };

    draw();
  }

  public renderVsScreen(player: FighterState, enemy: FighterState): void {
    this.root.innerHTML = `
      <div class="vs-screen">
        <div class="vs-half-enemy">
          <div class="arcade-text-shadow" style="font-size: 20px; font-weight: 900;">${enemy.name}</div>
          <div style="font-size: 12px; font-weight: 800; opacity: 0.9;">${enemy.title}</div>
          <div class="arcade-text-shadow" style="font-size: 32px; font-weight: 900; color:#fde047; margin-top:8px;">
            ⚡ ${enemy.combatPower}
          </div>
          <div style="display:flex; gap:12px; font-size:13px; font-weight:900; margin-top:6px;">
            <span>💥 ${enemy.baseDamage}</span>
            <span>❤️ ${enemy.maxHp}</span>
          </div>
        </div>

        <div class="vs-badge-center">VS</div>

        <div class="vs-half-player">
          <div class="arcade-text-shadow" style="font-size: 32px; font-weight: 900; color:#fde047;">
            ⚡ ${player.combatPower}
          </div>
          <div style="display:flex; gap:12px; font-size:13px; font-weight:900; margin:6px 0;">
            <span>💥 ${player.baseDamage}</span>
            <span>❤️ ${player.maxHp}</span>
            <span>🎭 x${player.decoyCharges}</span>
          </div>
          <div class="arcade-text-shadow" style="font-size: 19px; font-weight: 900;">${player.name}</div>
          <div style="font-size: 12px; font-weight: 800; opacity: 0.9;">${player.title}</div>
        </div>
      </div>
    `;
  }

  public renderLobby(profile: PlayerProfile): void {
    const stats = calculatePlayerStats(profile);
    const arena = ARENAS[profile.selectedArena];
    const claimableQuests = profile.quests.filter((q) => !q.claimed && q.progress >= q.target).length;

    const topBarHtml = `
      <div class="lobby-top-bar">
        <div class="currency-pill">
          <span class="level-badge">${profile.level}</span>
          <span>XP ${profile.xp}/${profile.level * 35}</span>
        </div>
        <div class="currency-pill">🧱 ${profile.bricks}</div>
        <div class="currency-pill">💵 ${profile.cash}</div>
        <div class="currency-pill">💎 ${profile.gems}</div>
        <button id="mute-toggle-btn" class="mute-btn" title="Toggle Sound">
          ${this.sfx.muted ? '🔇' : '🔊'}
        </button>
      </div>
    `;

    let bodyHtml = '';

    if (this.activeTab === 'LOBBY') {
      const idx = ARENA_ORDER.indexOf(profile.selectedArena);
      const lockedReason =
        profile.trophies < arena.requiredTrophies
          ? `🔒 Need ${arena.requiredTrophies} 🏆`
          : `Rec. Power: ⚡ ${arena.recommendedPower}`;

      bodyHtml = `
        <div class="arena-banner">
          <button id="arena-prev-btn" class="arena-nav-btn" ${idx === 0 ? 'disabled' : ''}>◀</button>
          <div class="arena-banner-center">
            <div class="arena-title">${arena.title}</div>
            <div class="arena-subtitle arcade-text-shadow">${arena.subtitle}</div>
            <div class="arena-power-line">${lockedReason}</div>
          </div>
          <button id="arena-next-btn" class="arena-nav-btn" ${idx === ARENA_ORDER.length - 1 ? 'disabled' : ''}>▶</button>
        </div>

        <div class="lobby-side-stack">
          <div class="side-card-btn">
            <div style="font-size:15px;">🏆 ${profile.trophies}</div>
            <div style="opacity:0.8; font-size:10px;">⚡ ${stats.combatPower}</div>
          </div>
          <button id="toggle-hero-btn" class="side-card-btn" style="border-color:#facc15;">
            <div style="font-size:16px;">${profile.heroGender === 'FEMALE' ? '👩' : '🧑'} ⇄</div>
            <div>${profile.heroGender === 'FEMALE' ? 'NOVA' : 'KAI'}</div>
          </button>
          <button id="open-quests-btn" class="side-card-btn">
            ${claimableQuests > 0 ? `<span class="badge-dot">${claimableQuests}</span>` : ''}
            <div style="font-size:17px;">📋</div>
            <div>TASKS</div>
          </button>
          ${
            profile.pendingPacks.length > 0
              ? `<button id="claim-pending-pack-btn" class="side-card-btn" style="border-color:#fde047;">
                  <span class="badge-dot">${profile.pendingPacks.length}</span>
                  <div style="font-size:17px;">🎁</div>
                  <div>PACK</div>
                </button>`
              : ''
          }
        </div>

        <div class="lobby-cta-zone">
          <div class="loadout-mini-chips">
            <span class="mini-chip">💥 DMG ${stats.damage}</span>
            <span class="mini-chip">❤️ HP ${stats.maxHp}</span>
            <span class="mini-chip">🧱 WALL Lv.${profile.wallTier}</span>
            <span class="mini-chip">🎭 DECOY x${stats.startingDecoy}</span>
          </div>
          <button
            id="find-match-btn"
            class="find-match-btn arcade-text-shadow"
            ${profile.trophies < arena.requiredTrophies ? 'disabled style="opacity:0.5"' : ''}
          >
            ${profile.trophies < arena.requiredTrophies ? `LOCKED (${arena.requiredTrophies} 🏆)` : 'FIND MATCH'}
          </button>
        </div>
      `;
    } else if (this.activeTab === 'INVENTORY') {
      const cards = Object.values(GEAR_CATALOG)
        .map((g) => {
          const owned = profile.ownedGear[g.id];
          const isEquipped = profile.equipped[g.slot] === g.id;
          const lvl = owned?.level ?? 1;
          const curStat = getGearEffectiveStat(g.id, lvl);
          const statIcon = g.slot === 'WEAPON' ? '💥' : '❤️';

          if (!owned) {
            return `
              <div class="gear-card rarity-${g.rarity}" style="opacity: 0.58;">
                <div class="gear-card-top"><span>${g.slot}</span><span>${g.rarity}</span></div>
                <div class="gear-name">${g.name}</div>
                <div style="font-size:11px; font-weight:800;">${statIcon} ${g.baseStat}</div>
                <div class="gear-perk">${g.perkLabel}</div>
                <div style="font-size:10px; color:#fca5a5;">🔒 Unlock in Booster Packs</div>
              </div>
            `;
          }

          const cost = getGearUpgradeCost(lvl);
          const canUpgrade = profile.cash >= cost.cash && owned.cards >= cost.cards;

          return `
            <div class="gear-card rarity-${g.rarity} ${isEquipped ? 'equipped' : ''}">
              <div class="gear-card-top">
                <span>${g.slot} • Lv.${lvl}</span>
                <span>Cards ${owned.cards}/${cost.cards}</span>
              </div>
              <div class="gear-name">${g.name}</div>
              <div style="font-size:12px; font-weight:900; color:#fde047;">
                ${statIcon} ${curStat} <span style="color:#4ade80; font-size:10px;">(+${g.statPerLevel})</span>
              </div>
              <div class="gear-perk">${g.perkLabel}</div>
              <div class="gear-actions">
                <button
                  class="small-btn green"
                  data-upgrade-gear="${g.id}"
                  ${canUpgrade ? '' : 'disabled'}
                >
                  ⬆ 💵${cost.cash}
                </button>
                <button
                  class="small-btn blue"
                  data-equip-gear="${g.id}"
                  ${isEquipped ? 'disabled' : ''}
                >
                  ${isEquipped ? 'EQUIPPED' : 'EQUIP'}
                </button>
              </div>
            </div>
          `;
        })
        .join('');

      bodyHtml = `
        <div class="subpanel-overlay">
          <div class="panel-header">
            <div class="panel-title">LOADOUT & UPGRADES</div>
            <div style="font-size:12px; font-weight:900;">⚡ ${stats.combatPower}</div>
          </div>
          <div class="gear-grid">${cards}</div>
        </div>
      `;
    } else if (this.activeTab === 'WALLS') {
      const brickCost = getWallUpgradeBrickCost(profile.wallTier);
      const isMax = profile.wallTier >= 5;
      const tierNames = [
        '',
        'Tier 1: Driftwood & Brick Frame',
        'Tier 2: Reinforced Island Masonry',
        'Tier 3: Full Brick + Angled Steel Flanks',
        'Tier 4: Dual Steel Ricochet Deflectors',
        'Tier 5: Aegis Tactical Bastion',
      ];

      bodyHtml = `
        <div class="subpanel-overlay">
          <div class="panel-header">
            <div class="panel-title">COVER WALL WORKSHOP</div>
            <div style="font-size:12px; font-weight:900;">🧱 ${profile.bricks} Bricks</div>
          </div>
          <div style="background:rgba(30,41,59,0.9); border-radius:12px; padding:12px; border:2px solid #f59e0b;">
            <div style="font-size:15px; font-weight:900; color:#fde047;">
              ${tierNames[profile.wallTier]}
            </div>
            <p style="font-size:12px; line-height:1.45; color:#e2e8f0; margin:8px 0;">
              Upgrading your Wall Blueprint replaces fragile penetrable <b>Wood Planks</b> with multi-hit <b>Masonry Brick</b> and angled <b>Ricochet Steel Plates</b> that deflect enemy shots!
            </p>
            <div style="display:flex; gap:8px; flex-wrap:wrap; margin:10px 0; font-size:11px; font-weight:800;">
              <span class="mini-chip">🪵 Wood: Splinters & Pierces</span>
              <span class="mini-chip">🧱 Brick: Blocks Standard Ammo</span>
              <span class="mini-chip">🛡️ Steel: Ricochets Shots!</span>
            </div>
            <button
              id="upgrade-wall-btn"
              class="small-btn gold"
              style="width:100%; padding:11px; font-size:14px;"
              ${isMax || profile.bricks < brickCost ? 'disabled' : ''}
            >
              ${isMax ? 'MAX TIER REACHED (Lv.5)' : `REINFORCE COVER • 🧱 ${brickCost} BRICKS`}
            </button>
          </div>
        </div>
      `;
    } else if (this.activeTab === 'SHOP') {
      bodyHtml = `
        <div class="subpanel-overlay">
          <div class="panel-header">
            <div class="panel-title">TACTICAL SUPPLY SHOP</div>
            <div style="font-size:12px; font-weight:900;">💎 ${profile.gems}</div>
          </div>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
            <div class="gear-card rarity-RARE" style="text-align:center; align-items:center;">
              <div style="font-size:28px;">📦</div>
              <div class="gear-name">RARE BOOSTER</div>
              <div class="gear-perk">Rare Weapons, Armor Cards, Cash & Bricks</div>
              <button id="buy-rare-pack" class="small-btn blue" style="width:100%; padding:8px;" ${profile.gems < 40 ? 'disabled' : ''}>
                💎 40 GEMS
              </button>
            </div>

            <div class="gear-card rarity-EPIC" style="text-align:center; align-items:center;">
              <div style="font-size:28px;">👑</div>
              <div class="gear-name">EPIC BOOSTER</div>
              <div class="gear-perk">Epic Rail-Sniper / Exo-Coat Drops + Big Loot</div>
              <button id="buy-epic-pack" class="small-btn gold" style="width:100%; padding:8px;" ${profile.gems < 95 ? 'disabled' : ''}>
                💎 95 GEMS
              </button>
            </div>
          </div>

          <div class="gear-card" style="margin-top:4px; flex-direction:row; align-items:center; justify-content:space-between;">
            <div>
              <div class="gear-name">FREE DAILY GEMS (${profile.freeGemsClaimsLeft}/3)</div>
              <div style="font-size:11px; color:#93c5fd;">Instant +25 Gems tactical grant</div>
            </div>
            <button id="claim-free-gems" class="small-btn green" style="max-width:110px; padding:9px;" ${profile.freeGemsClaimsLeft <= 0 ? 'disabled' : ''}>
              ${profile.freeGemsClaimsLeft > 0 ? 'CLAIM +25 💎' : 'CLAIMED'}
            </button>
          </div>
        </div>
      `;
    } else if (this.activeTab === 'QUESTS') {
      const questsHtml = profile.quests
        .map((q) => {
          const pct = Math.round((q.progress / q.target) * 100);
          const ready = !q.claimed && q.progress >= q.target;
          return `
            <div class="gear-card">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <div class="gear-name">${q.title}</div>
                <div style="font-size:11px; font-weight:900; color:#fde047;">
                  💵${q.rewardCash} + 💎${q.rewardGems}
                </div>
              </div>
              <div class="hp-bar-track" style="height:13px;">
                <div class="hp-bar-fill player" style="width:${pct}%"></div>
                <div class="hp-bar-label">${q.progress} / ${q.target}</div>
              </div>
              <button
                class="small-btn ${ready ? 'green' : ''}"
                data-claim-quest="${q.id}"
                ${ready ? '' : 'disabled'}
              >
                ${q.claimed ? 'COMPLETED ✔' : ready ? 'CLAIM REWARD!' : 'IN PROGRESS'}
              </button>
            </div>
          `;
        })
        .join('');

      bodyHtml = `
        <div class="subpanel-overlay">
          <div class="panel-header">
            <div class="panel-title">TACTICAL TASKS</div>
            <button id="close-quests-btn" class="small-btn" style="max-width:72px;">BACK</button>
          </div>
          ${questsHtml}
        </div>
      `;
    }

    const navHtml = `
      <div class="lobby-bottom-nav">
        <button class="nav-tab-btn ${this.activeTab === 'INVENTORY' ? 'active' : ''}" data-tab="INVENTORY">
          <span class="nav-icon">🎒</span>
          <span>INVENTORY</span>
        </button>
        <button class="nav-tab-btn ${this.activeTab === 'LOBBY' || this.activeTab === 'QUESTS' ? 'active' : ''}" data-tab="LOBBY">
          <span class="nav-icon">🎯</span>
          <span>LOBBY</span>
        </button>
        <button class="nav-tab-btn ${this.activeTab === 'WALLS' ? 'active' : ''}" data-tab="WALLS">
          <span class="nav-icon">🧱</span>
          <span>WALLS</span>
        </button>
        <button class="nav-tab-btn ${this.activeTab === 'SHOP' ? 'active' : ''}" data-tab="SHOP">
          <span class="nav-icon">🛒</span>
          <span>SHOP</span>
        </button>
      </div>
    `;

    this.root.innerHTML = topBarHtml + bodyHtml + navHtml;
    this.bindLobbyEvents(profile);
  }

  private bindLobbyEvents(profile: PlayerProfile): void {
    this.root.querySelector('#mute-toggle-btn')?.addEventListener('click', () => {
      this.sfx.toggleMute();
      this.renderLobby(profile);
    });

    this.root.querySelectorAll<HTMLElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sfx.playUiClick();
        this.activeTab = btn.dataset.tab as LobbyTab;
        this.renderLobby(profile);
      });
    });

    this.root.querySelector('#arena-prev-btn')?.addEventListener('click', () => {
      const idx = ARENA_ORDER.indexOf(profile.selectedArena);
      if (idx > 0) {
        this.sfx.playUiClick();
        profile.selectedArena = ARENA_ORDER[idx - 1];
        saveProfile(profile);
        this.callbacks.onArenaChanged(profile.selectedArena);
        this.renderLobby(profile);
      }
    });

    this.root.querySelector('#arena-next-btn')?.addEventListener('click', () => {
      const idx = ARENA_ORDER.indexOf(profile.selectedArena);
      if (idx < ARENA_ORDER.length - 1) {
        this.sfx.playUiClick();
        profile.selectedArena = ARENA_ORDER[idx + 1];
        saveProfile(profile);
        this.callbacks.onArenaChanged(profile.selectedArena);
        this.renderLobby(profile);
      }
    });

    this.root.querySelector('#open-quests-btn')?.addEventListener('click', () => {
      this.sfx.playUiClick();
      this.activeTab = 'QUESTS';
      this.renderLobby(profile);
    });

    this.root.querySelector('#toggle-hero-btn')?.addEventListener('click', () => {
      this.sfx.playUiClick();
      toggleHeroGender(profile);
      saveProfile(profile);
      this.callbacks.onAppearanceChanged();
      this.renderLobby(profile);
    });

    this.root.querySelector('#close-quests-btn')?.addEventListener('click', () => {
      this.sfx.playUiClick();
      this.activeTab = 'LOBBY';
      this.renderLobby(profile);
    });

    this.root.querySelector('#claim-pending-pack-btn')?.addEventListener('click', () => {
      const next = profile.pendingPacks.shift();
      if (next) {
        saveProfile(profile);
        this.callbacks.onOpenPackScreen(next);
      }
    });

    this.root.querySelector('#find-match-btn')?.addEventListener('click', () => {
      this.sfx.playUiClick();
      this.callbacks.onStartMatch();
    });

    this.root.querySelectorAll<HTMLElement>('[data-upgrade-gear]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.upgradeGear!;
        if (upgradeGear(profile, id)) {
          this.sfx.playPickup('AMMO_AP');
          saveProfile(profile);
          this.callbacks.onAppearanceChanged();
          this.renderLobby(profile);
        }
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-equip-gear]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.equipGear!;
        if (equipGear(profile, id)) {
          this.sfx.playUiClick();
          saveProfile(profile);
          this.callbacks.onAppearanceChanged();
          this.renderLobby(profile);
        }
      });
    });

    this.root.querySelector('#upgrade-wall-btn')?.addEventListener('click', () => {
      if (upgradeWallBlueprint(profile)) {
        this.sfx.playPickup('WALL_PATCH');
        saveProfile(profile);
        this.callbacks.onArenaChanged(profile.selectedArena);
        this.renderLobby(profile);
      }
    });

    this.root.querySelector('#claim-free-gems')?.addEventListener('click', () => {
      if (profile.freeGemsClaimsLeft > 0) {
        profile.freeGemsClaimsLeft -= 1;
        profile.gems += 25;
        this.sfx.playPickup('CASH');
        saveProfile(profile);
        this.renderLobby(profile);
      }
    });

    this.root.querySelector('#buy-rare-pack')?.addEventListener('click', () => {
      if (profile.gems >= 40) {
        profile.gems -= 40;
        saveProfile(profile);
        this.callbacks.onOpenPackScreen('RARE');
      }
    });

    this.root.querySelector('#buy-epic-pack')?.addEventListener('click', () => {
      if (profile.gems >= 95) {
        profile.gems -= 95;
        saveProfile(profile);
        this.callbacks.onOpenPackScreen('EPIC');
      }
    });

    this.root.querySelectorAll<HTMLElement>('[data-claim-quest]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.claimQuest!;
        if (claimQuestReward(profile, id)) {
          this.sfx.playVictory();
          saveProfile(profile);
          this.renderLobby(profile);
        }
      });
    });
  }
}
