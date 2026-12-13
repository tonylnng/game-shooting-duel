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
  GearSlot,
  PlayerProfile,
} from '../core/types';
import { StatsMode } from '../network/multiplayerClient';
import { renderGearSvg, SLOT_META } from './gearArtwork';

export type LobbyTab = 'INVENTORY' | 'LOBBY' | 'WALLS' | 'SHOP' | 'QUESTS';
type InventoryFilter = 'ALL' | GearSlot;

export interface OnlineUiState {
  modalOpen: boolean;
  connected: boolean;
  onlineCount: number;
  statusText: string;
  errorText: string;
  waitingQuickMatch: boolean;
  createdRoomCode: string | null;
  statsMode: StatsMode;
  copiedLinkToast: boolean;
}

export interface LobbyCallbacks {
  onArenaChanged: (arena: ArenaId) => void;
  onAppearanceChanged: () => void;
  onStartAiMatch: () => void;
  onOpenPackScreen: (rarity: GearRarity) => void;
  onOpenOnlineModal: () => void;
  onCloseOnlineModal: () => void;
  onToggleOnlineStatsMode: (mode: StatsMode) => void;
  onQuickMatchOnline: () => void;
  onCreateOnlineRoom: () => void;
  onJoinOnlineRoom: (code: string) => void;
  onCancelOnlineWait: () => void;
}

const ARENA_ORDER: ArenaId[] = ['SEA_ISLANDS', 'RED_CANYON', 'NEON_HARBOR'];
const SLOT_ORDER: GearSlot[] = ['WEAPON', 'TOP', 'PANTS', 'SHOES'];

export class LobbyUI {
  private root: HTMLElement;
  private sfx: SoundEffects;
  private callbacks: LobbyCallbacks;
  private activeTab: LobbyTab = 'LOBBY';
  private invFilter: InventoryFilter = 'ALL';
  private inspectedGearId: string | null = null;
  private joinCodeDraft = '';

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
                ${r.gearId ? `<div style="margin:4px auto;">${renderGearSvg(r.gearId, 44)}</div>` : ''}
                <div style="font-size: 12px; margin-top: 2px;">${r.label}</div>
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

  public renderVsScreen(
    player: FighterState,
    enemy: FighterState,
    modeBadge = 'VS AI'
  ): void {
    this.root.innerHTML = `
      <div class="vs-screen">
        <div class="vs-half-enemy">
          <div style="background:rgba(0,0,0,0.35); padding:3px 10px; border-radius:999px; font-size:11px; font-weight:900; margin-bottom:6px;">
            ${modeBadge}
          </div>
          <div class="arcade-text-shadow" style="font-size: 21px; font-weight: 900;">${enemy.name}</div>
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
          <div class="arcade-text-shadow" style="font-size: 20px; font-weight: 900;">${player.name}</div>
          <div style="font-size: 12px; font-weight: 800; opacity: 0.9;">${player.title}</div>
        </div>
      </div>
    `;
  }

  public renderLobby(profile: PlayerProfile, onlineState: OnlineUiState): void {
    const stats = calculatePlayerStats(profile);
    const arena = ARENAS[profile.selectedArena];
    const claimableQuests = profile.quests.filter((q) => !q.claimed && q.progress >= q.target).length;
    const anyGearUpgradable = Object.keys(profile.ownedGear).some((id) => {
      const ow = profile.ownedGear[id];
      const c = getGearUpgradeCost(ow.level);
      return profile.cash >= c.cash && ow.cards >= c.cards;
    });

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
      const arenaLocked = profile.trophies < arena.requiredTrophies;
      const lockedReason = arenaLocked
        ? `🔒 需達 ${arena.requiredTrophies} 🏆 解鎖`
        : `建議戰力: ⚡ ${arena.recommendedPower}`;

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
            <span class="mini-chip">💥 傷害 ${stats.damage}</span>
            <span class="mini-chip">❤️ 血量 ${stats.maxHp}</span>
            <span class="mini-chip">🧱 掩體 Lv.${profile.wallTier}</span>
            <span class="mini-chip">🎭 假人 x${stats.startingDecoy}</span>
          </div>
          <div class="lobby-dual-mode-row">
            <button
              id="find-ai-match-btn"
              class="mode-cta-btn solo arcade-text-shadow"
              ${arenaLocked ? 'disabled style="opacity:0.5"' : ''}
            >
              <span class="mode-cta-main">🤖 單人 VS AI</span>
              <span class="mode-cta-sub">${arenaLocked ? `需 ${arena.requiredTrophies} 🏆` : '電腦盲猜對戰'}</span>
            </button>

            <button
              id="open-online-pvp-btn"
              class="mode-cta-btn online arcade-text-shadow"
            >
              <span class="mode-cta-main">⚔️ 雙人連線</span>
              <span class="mode-cta-sub">隨機配對 • 好友開房</span>
            </button>
          </div>
        </div>
      `;
    } else if (this.activeTab === 'INVENTORY') {
      bodyHtml = this.renderVisualInventoryPanel(profile, stats);
    } else if (this.activeTab === 'WALLS') {
      const brickCost = getWallUpgradeBrickCost(profile.wallTier);
      const isMax = profile.wallTier >= 5;
      const tierNames = [
        '',
        'Lv.1 漂流木與紅磚掩體',
        'Lv.2 加固海島紅磚牆',
        'Lv.3 全紅磚 + 兩側反彈鋼板',
        'Lv.4 雙向斜角反彈鋼鐵堡壘',
        'Lv.5 神盾級戰術防禦掩體',
      ];

      bodyHtml = `
        <div class="subpanel-overlay">
          <div class="panel-header">
            <div class="panel-title">🧱 掩體牆工坊 (WALL WORKSHOP)</div>
            <div style="font-size:12px; font-weight:900;">🧱 ${profile.bricks}</div>
          </div>
          <div style="background:rgba(30,41,59,0.9); border-radius:12px; padding:12px; border:2px solid #f59e0b;">
            <div style="font-size:15px; font-weight:900; color:#fde047;">
              ${tierNames[profile.wallTier]}
            </div>
            <p style="font-size:12px; line-height:1.45; color:#e2e8f0; margin:8px 0;">
              升級掩體藍圖可將易被打穿的<b>木板</b>替換為雙層耐打<b>紅磚</b>與斜角<b>反彈鋼板</b>！
            </p>
            <div style="display:flex; gap:8px; flex-wrap:wrap; margin:10px 0; font-size:11px; font-weight:800;">
              <span class="mini-chip">🪵 木板: 一槍貫穿</span>
              <span class="mini-chip">🧱 紅磚: 阻擋普通彈</span>
              <span class="mini-chip">🛡️ 鋼板: 折射反彈子彈!</span>
            </div>
            <button
              id="upgrade-wall-btn"
              class="small-btn gold"
              style="width:100%; padding:11px; font-size:14px;"
              ${isMax || profile.bricks < brickCost ? 'disabled' : ''}
            >
              ${isMax ? '已達最高等級 (Lv.5)' : `加固掩體牆 • 🧱 ${brickCost} 磚塊`}
            </button>
          </div>
        </div>
      `;
    } else if (this.activeTab === 'SHOP') {
      bodyHtml = `
        <div class="subpanel-overlay">
          <div class="panel-header">
            <div class="panel-title">🛒 補給商店 (SUPPLY SHOP)</div>
            <div style="font-size:12px; font-weight:900;">💎 ${profile.gems}</div>
          </div>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
            <div class="gear-card rarity-RARE" style="text-align:center; align-items:center;">
              <div style="font-size:28px;">📦</div>
              <div class="gear-name">稀有補給包 (RARE)</div>
              <div class="gear-perk">稀有武器與服裝圖紙、鈔票與磚塊</div>
              <button id="buy-rare-pack" class="small-btn blue" style="width:100%; padding:8px;" ${profile.gems < 40 ? 'disabled' : ''}>
                💎 40 寶石
              </button>
            </div>

            <div class="gear-card rarity-EPIC" style="text-align:center; align-items:center;">
              <div style="font-size:28px;">👑</div>
              <div class="gear-name">史詩補給包 (EPIC)</div>
              <div class="gear-perk">高機率獲得電磁狙擊槍 / 外骨骼戰衣</div>
              <button id="buy-epic-pack" class="small-btn gold" style="width:100%; padding:8px;" ${profile.gems < 95 ? 'disabled' : ''}>
                💎 95 寶石
              </button>
            </div>
          </div>

          <div class="gear-card" style="margin-top:4px; flex-direction:row; align-items:center; justify-content:space-between;">
            <div>
              <div class="gear-name">免費寶石補給 (${profile.freeGemsClaimsLeft}/3)</div>
              <div style="font-size:11px; color:#93c5fd;">立即領取 +25 寶石</div>
            </div>
            <button id="claim-free-gems" class="small-btn green" style="max-width:110px; padding:9px;" ${profile.freeGemsClaimsLeft <= 0 ? 'disabled' : ''}>
              ${profile.freeGemsClaimsLeft > 0 ? '領取 +25 💎' : '已領完'}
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
                ${q.claimed ? '已完成 ✔' : ready ? '領取獎勵!' : '進行中'}
              </button>
            </div>
          `;
        })
        .join('');

      bodyHtml = `
        <div class="subpanel-overlay">
          <div class="panel-header">
            <div class="panel-title">📋 戰術任務 (TASKS)</div>
            <button id="close-quests-btn" class="small-btn" style="max-width:72px;">返回</button>
          </div>
          ${questsHtml}
        </div>
      `;
    }

    const gearModalHtml = this.inspectedGearId
      ? this.renderInspectedGearModal(profile, this.inspectedGearId)
      : '';

    const onlineModalHtml = onlineState.modalOpen
      ? this.renderOnlinePvpModal(onlineState)
      : '';

    const navHtml = `
      <div class="lobby-bottom-nav">
        <button class="nav-tab-btn ${this.activeTab === 'INVENTORY' ? 'active' : ''}" data-tab="INVENTORY" style="position:relative;">
          ${anyGearUpgradable ? '<span class="badge-dot" style="top:4px; right:14px; background:#22c55e; width:16px; height:16px;">⬆</span>' : ''}
          <span class="nav-icon">🎒</span>
          <span>裝備庫</span>
        </button>
        <button class="nav-tab-btn ${this.activeTab === 'LOBBY' || this.activeTab === 'QUESTS' ? 'active' : ''}" data-tab="LOBBY">
          <span class="nav-icon">🎯</span>
          <span>大廳</span>
        </button>
        <button class="nav-tab-btn ${this.activeTab === 'WALLS' ? 'active' : ''}" data-tab="WALLS">
          <span class="nav-icon">🧱</span>
          <span>掩體牆</span>
        </button>
        <button class="nav-tab-btn ${this.activeTab === 'SHOP' ? 'active' : ''}" data-tab="SHOP">
          <span class="nav-icon">🛒</span>
          <span>商店</span>
        </button>
      </div>
    `;

    this.root.innerHTML = topBarHtml + bodyHtml + gearModalHtml + onlineModalHtml + navHtml;
    this.bindLobbyEvents(profile, onlineState);
  }

  private renderVisualInventoryPanel(
    profile: PlayerProfile,
    stats: ReturnType<typeof calculatePlayerStats>
  ): string {
    // 1. Top 4-Slot Equipped Loadout Strip with custom SVG illustrations
    const equippedTiles = SLOT_ORDER.map((slot) => {
      const eqId = profile.equipped[slot];
      const owned = profile.ownedGear[eqId];
      const lvl = owned?.level ?? 1;
      const cost = getGearUpgradeCost(lvl);
      const canUp = owned && profile.cash >= cost.cash && owned.cards >= cost.cards;
      const meta = SLOT_META[slot];
      return `
        <button class="inv-slot-tile" data-inspect-gear="${eqId}">
          ${canUp ? '<span class="inv-up-dot">⬆</span>' : ''}
          <span class="inv-slot-tag">${meta.icon} ${meta.shortLabel}</span>
          <div>${renderGearSvg(eqId, 42)}</div>
          <span class="inv-slot-lvl">Lv.${lvl}</span>
        </button>
      `;
    }).join('');

    // 2. Icon Category Filter Tabs
    const filterTabs: Array<{ id: InventoryFilter; icon: string; label: string }> = [
      { id: 'ALL', icon: '⊞', label: '全部' },
      { id: 'WEAPON', icon: '🎯', label: '武器' },
      { id: 'TOP', icon: '🧥', label: '上衣' },
      { id: 'PANTS', icon: '👖', label: '下裝' },
      { id: 'SHOES', icon: '👟', label: '戰靴' },
    ];
    const filterHtml = filterTabs
      .map(
        (t) => `
          <button class="inv-filter-btn ${this.invFilter === t.id ? 'active' : ''}" data-inv-filter="${t.id}">
            <span style="font-size:15px;">${t.icon}</span>
            <span>${t.label}</span>
          </button>
        `
      )
      .join('');

    // 3. Clearly Grouped Visual Sections with SVG Artwork Cards
    const visibleSlots =
      this.invFilter === 'ALL' ? SLOT_ORDER : [this.invFilter];

    const sectionsHtml = visibleSlots
      .map((slot) => {
        const meta = SLOT_META[slot];
        const items = Object.values(GEAR_CATALOG).filter((g) => g.slot === slot);

        const cardsHtml = items
          .map((g) => {
            const owned = profile.ownedGear[g.id];
            const isEquipped = profile.equipped[slot] === g.id;
            const lvl = owned?.level ?? 1;
            const statVal = getGearEffectiveStat(g.id, lvl);
            const statIcon = slot === 'WEAPON' ? '💥' : '❤️';

            if (!owned) {
              return `
                <button class="inv-visual-card rarity-${g.rarity} locked" data-inspect-gear="${g.id}">
                  <div class="inv-art-box">${renderGearSvg(g.id, 52)}</div>
                  <div style="font-size:10px; font-weight:900;">${g.name}</div>
                  <div style="font-size:10.5px; color:#fde047; font-weight:900;">${statIcon} ${g.baseStat}</div>
                  <div style="font-size:9px; color:#fca5a5; font-weight:800;">🔒 補給包解鎖</div>
                </button>
              `;
            }

            const cost = getGearUpgradeCost(lvl);
            const canUp = profile.cash >= cost.cash && owned.cards >= cost.cards;
            const cardPct = Math.min(100, Math.round((owned.cards / cost.cards) * 100));

            return `
              <div class="inv-visual-card rarity-${g.rarity} ${isEquipped ? 'equipped' : ''}">
                ${isEquipped ? '<span class="inv-equipped-ribbon">✔ 穿戴中</span>' : ''}
                ${canUp ? '<span class="inv-up-dot">⬆</span>' : ''}
                <button
                  style="background:transparent; color:inherit; padding:0; width:100%; display:flex; flex-direction:column; align-items:center; gap:3px;"
                  data-inspect-gear="${g.id}"
                >
                  <div class="inv-art-box">${renderGearSvg(g.id, 54)}</div>
                  <div style="font-size:9.5px; font-weight:900; line-height:1.15;">${g.name}</div>
                  <div style="font-size:11px; font-weight:900; color:#fde047;">
                    ${statIcon} ${statVal} <span style="font-size:9px; color:#93c5fd;">Lv.${lvl}</span>
                  </div>
                  <div class="inv-card-progress">
                    <div class="inv-card-progress-fill" style="width:${cardPct}%"></div>
                    <div class="inv-card-progress-text">🃏 ${owned.cards}/${cost.cards}</div>
                  </div>
                </button>
                ${
                  canUp
                    ? `<button class="small-btn green" style="width:100%; padding:4px; font-size:9.5px;" data-quick-upgrade="${g.id}">
                        ⬆ 升級 💵${cost.cash}
                      </button>`
                    : isEquipped
                      ? `<button class="small-btn" style="width:100%; padding:4px; font-size:9.5px;" data-inspect-gear="${g.id}">
                          詳情
                        </button>`
                      : `<button class="small-btn blue" style="width:100%; padding:4px; font-size:9.5px;" data-quick-equip="${g.id}">
                          穿戴
                        </button>`
                }
              </div>
            `;
          })
          .join('');

        return `
          <div class="inv-category-section">
            <div class="inv-category-header">
              <span>${meta.icon}</span>
              <span>${meta.sectionTitle}</span>
            </div>
            <div class="inv-visual-grid">${cardsHtml}</div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="subpanel-overlay">
        <div class="inv-equipped-strip">
          <div style="display:flex; justify-content:space-between; align-items:center; font-size:11px; font-weight:900;">
            <span style="color:#4ade80;">✔ 目前穿戴裝備 (點圖查看/升級)</span>
            <span>⚡${stats.combatPower} • 💥${stats.damage} • ❤️${stats.maxHp}</span>
          </div>
          <div class="inv-equipped-slots">${equippedTiles}</div>
        </div>

        <div class="inv-filter-tabs">${filterHtml}</div>

        ${sectionsHtml}
      </div>
    `;
  }

  private renderInspectedGearModal(profile: PlayerProfile, gearId: string): string {
    const g = GEAR_CATALOG[gearId];
    if (!g) return '';
    const owned = profile.ownedGear[gearId];
    const isEquipped = profile.equipped[g.slot] === gearId;
    const lvl = owned?.level ?? 1;
    const curStat = getGearEffectiveStat(gearId, lvl);
    const statLabel = g.slot === 'WEAPON' ? '💥 攻擊傷害' : '❤️ 護甲血量';
    const meta = SLOT_META[g.slot];

    if (!owned) {
      return `
        <div class="arcade-modal-backdrop" id="gear-modal-backdrop">
          <div class="arcade-modal-card" style="text-align:center; align-items:center;">
            <div style="font-size:11px; font-weight:900; color:#93c5fd;">${meta.icon} ${meta.shortLabel} • ${g.rarity}</div>
            <div style="font-size:18px; font-weight:900;">${g.name}</div>
            <div style="margin:6px 0;">${renderGearSvg(gearId, 88)}</div>
            <div style="font-size:14px; font-weight:900; color:#fde047;">${statLabel}: ${g.baseStat}</div>
            <div style="font-size:12px; color:#38bdf8; font-weight:800;">✨ ${g.perkLabel}</div>
            <div style="font-size:11.5px; color:#cbd5e1;">${g.flavor}</div>
            <div style="font-size:12px; color:#fca5a5; font-weight:900; margin-top:4px;">🔒 開啟補給包即可解鎖此裝備</div>
            <button id="close-gear-modal-btn" class="small-btn" style="width:100%; padding:10px; font-size:13px;">關閉</button>
          </div>
        </div>
      `;
    }

    const cost = getGearUpgradeCost(lvl);
    const canUp = profile.cash >= cost.cash && owned.cards >= cost.cards;
    const pct = Math.min(100, Math.round((owned.cards / cost.cards) * 100));

    return `
      <div class="arcade-modal-backdrop" id="gear-modal-backdrop">
        <div class="arcade-modal-card" style="text-align:center; align-items:center;">
          <div style="font-size:11px; font-weight:900; color:#93c5fd;">
            ${meta.icon} ${meta.shortLabel} • ${g.rarity} • Lv.${lvl}
          </div>
          <div style="font-size:19px; font-weight:900;">${g.name}</div>
          <div style="background:rgba(255,255,255,0.08); border-radius:16px; padding:10px 18px;">
            ${renderGearSvg(gearId, 92)}
          </div>
          <div class="inv-card-progress" style="height:15px; width:75%;">
            <div class="inv-card-progress-fill" style="width:${pct}%"></div>
            <div class="inv-card-progress-text" style="font-size:10px;">圖紙 ${owned.cards} / ${cost.cards}</div>
          </div>
          <div style="font-size:15px; font-weight:900; color:#fde047;">
            ${statLabel}: ${curStat} <span style="color:#4ade80;">(+${g.statPerLevel})</span>
          </div>
          <div style="font-size:12px; color:#38bdf8; font-weight:800;">✨ 特性: ${g.perkLabel}</div>
          <div style="font-size:11px; color:#cbd5e1;">${g.flavor}</div>

          <div style="display:flex; gap:8px; width:100%; margin-top:4px;">
            <button
              id="modal-upgrade-btn"
              class="small-btn green"
              style="padding:11px; font-size:13px;"
              ${canUp ? '' : 'disabled'}
            >
              ⬆ 升級 (💵${cost.cash})
            </button>
            <button
              id="modal-equip-btn"
              class="small-btn blue"
              style="padding:11px; font-size:13px;"
              ${isEquipped ? 'disabled' : ''}
            >
              ${isEquipped ? '✔ 已穿戴' : '穿戴裝備'}
            </button>
          </div>
          <button id="close-gear-modal-btn" class="small-btn" style="width:100%; padding:8px;">返回裝備庫</button>
        </div>
      </div>
    `;
  }

  private renderOnlinePvpModal(online: OnlineUiState): string {
    const connBadge = online.connected
      ? `<span style="color:#4ade80; font-size:11px; font-weight:900;">🟢 線上伺服器已連線 (${online.onlineCount} 人在線)</span>`
      : `<span style="color:#fde047; font-size:11px; font-weight:900;">🔄 ${online.statusText || '連線伺服器中...'}</span>`;

    if (online.waitingQuickMatch) {
      return `
        <div class="arcade-modal-backdrop">
          <div class="arcade-modal-card" style="text-align:center; align-items:center;">
            <div class="panel-title">⚡ 隨機真人配對中...</div>
            ${connBadge}
            <div style="font-size:36px; margin:10px 0;">🎯</div>
            <div style="font-size:13px; color:#e2e8f0; font-weight:800;">
              正在尋找同時按配對的真人玩家（公平競技平衡模式）...
            </div>
            <div style="display:flex; gap:8px; width:100%; margin-top:8px;">
              <button id="online-switch-ai-btn" class="small-btn gold" style="padding:11px; font-size:12.5px;">
                🤖 立即改打 AI
              </button>
              <button id="online-cancel-wait-btn" class="small-btn" style="padding:11px; font-size:12.5px;">
                取消等候
              </button>
            </div>
          </div>
        </div>
      `;
    }

    if (online.createdRoomCode) {
      const shareUrl = `${window.location.origin}${window.location.pathname}?room=${online.createdRoomCode}`;
      return `
        <div class="arcade-modal-backdrop">
          <div class="arcade-modal-card" style="text-align:center; align-items:center;">
            <div class="panel-title">🏠 好友對戰房已開啟</div>
            <div style="font-size:11.5px; color:#93c5fd; font-weight:800;">
              模式: ${online.statsMode === 'FAIR' ? '⚖️ 公平競技數值' : '🔥 完整裝備養成數值'}
            </div>
            <div class="room-code-display">${online.createdRoomCode}</div>
            <div style="font-size:12px; color:#e2e8f0;">
              請朋友輸入上方 <b>4 位數房號</b>，或複製下方邀請連結直接點開即刻開戰！
            </div>
            <button id="copy-room-link-btn" class="small-btn green" style="width:100%; padding:11px; font-size:13px;" data-share-url="${shareUrl}">
              ${online.copiedLinkToast ? '✔ 已複製邀請連結！' : '📋 一鍵複製邀請連結'}
            </button>
            <button id="online-cancel-wait-btn" class="small-btn" style="width:100%; padding:9px;">
              關閉房間
            </button>
          </div>
        </div>
      `;
    }

    return `
      <div class="arcade-modal-backdrop" id="online-modal-backdrop">
        <div class="arcade-modal-card">
          <div class="panel-header">
            <div class="panel-title">⚔️ 雙人即時連線對戰 (1v1 PvP)</div>
            <button id="close-online-modal-btn" class="small-btn" style="max-width:64px;">關閉</button>
          </div>
          <div>${connBadge}</div>
          ${
            online.errorText
              ? `<div style="background:rgba(220,38,38,0.28); border:1.5px solid #f87171; color:#fecaca; padding:6px 10px; border-radius:8px; font-size:11.5px; font-weight:800;">
                  ⚠ ${online.errorText}
                </div>`
              : ''
          }

          <!-- Quick Match -->
          <div style="background:rgba(30,41,59,0.9); border:2px solid #38bdf8; border-radius:12px; padding:10px; display:flex; align-items:center; justify-content:space-between; gap:8px;">
            <div>
              <div style="font-size:13.5px; font-weight:900; color:#38bdf8;">⚡ 快速隨機配對</div>
              <div style="font-size:10.5px; color:#cbd5e1;">自動配對在線玩家（公平競技數值）</div>
            </div>
            <button id="start-quick-online-btn" class="small-btn blue" style="max-width:108px; padding:10px; font-size:12.5px;">
              開始配對
            </button>
          </div>

          <!-- Create Friend Room -->
          <div style="background:rgba(30,41,59,0.9); border:2px solid #facc15; border-radius:12px; padding:10px; display:flex; flex-direction:column; gap:8px;">
            <div style="font-size:13.5px; font-weight:900; color:#fde047;">🏠 開設好友房間 (4 位數房號 / 連結)</div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
              <button
                class="small-btn ${online.statsMode === 'FAIR' ? 'green' : ''}"
                data-stats-mode="FAIR"
                style="padding:7px;"
              >
                ⚖️ 公平競技數值
              </button>
              <button
                class="small-btn ${online.statsMode === 'GEAR' ? 'gold' : ''}"
                data-stats-mode="GEAR"
                style="padding:7px;"
              >
                🔥 完整裝備數值
              </button>
            </div>
            <button id="create-online-room-btn" class="small-btn gold" style="padding:10px; font-size:13px;">
              建立房間並取得邀請連結
            </button>
          </div>

          <!-- Join Friend Room -->
          <div style="background:rgba(30,41,59,0.9); border:2px solid #94a3b8; border-radius:12px; padding:10px; display:flex; align-items:center; justify-content:space-between; gap:8px;">
            <input
              id="join-room-code-input"
              class="room-code-input"
              type="text"
              inputmode="numeric"
              maxlength="4"
              placeholder="房號"
              value="${this.joinCodeDraft}"
            />
            <button id="join-online-room-btn" class="small-btn green" style="padding:11px; font-size:13px;">
              🔑 輸入房號加入
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private bindLobbyEvents(profile: PlayerProfile, onlineState: OnlineUiState): void {
    this.root.querySelector('#mute-toggle-btn')?.addEventListener('click', () => {
      this.sfx.toggleMute();
      this.renderLobby(profile, onlineState);
    });

    this.root.querySelectorAll<HTMLElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sfx.playUiClick();
        this.activeTab = btn.dataset.tab as LobbyTab;
        this.inspectedGearId = null;
        this.renderLobby(profile, onlineState);
      });
    });

    this.root.querySelector('#arena-prev-btn')?.addEventListener('click', () => {
      const idx = ARENA_ORDER.indexOf(profile.selectedArena);
      if (idx > 0) {
        this.sfx.playUiClick();
        profile.selectedArena = ARENA_ORDER[idx - 1];
        saveProfile(profile);
        this.callbacks.onArenaChanged(profile.selectedArena);
        this.renderLobby(profile, onlineState);
      }
    });

    this.root.querySelector('#arena-next-btn')?.addEventListener('click', () => {
      const idx = ARENA_ORDER.indexOf(profile.selectedArena);
      if (idx < ARENA_ORDER.length - 1) {
        this.sfx.playUiClick();
        profile.selectedArena = ARENA_ORDER[idx + 1];
        saveProfile(profile);
        this.callbacks.onArenaChanged(profile.selectedArena);
        this.renderLobby(profile, onlineState);
      }
    });

    this.root.querySelector('#open-quests-btn')?.addEventListener('click', () => {
      this.sfx.playUiClick();
      this.activeTab = 'QUESTS';
      this.renderLobby(profile, onlineState);
    });

    this.root.querySelector('#toggle-hero-btn')?.addEventListener('click', () => {
      this.sfx.playUiClick();
      toggleHeroGender(profile);
      saveProfile(profile);
      this.callbacks.onAppearanceChanged();
      this.renderLobby(profile, onlineState);
    });

    this.root.querySelector('#close-quests-btn')?.addEventListener('click', () => {
      this.sfx.playUiClick();
      this.activeTab = 'LOBBY';
      this.renderLobby(profile, onlineState);
    });

    this.root.querySelector('#claim-pending-pack-btn')?.addEventListener('click', () => {
      const next = profile.pendingPacks.shift();
      if (next) {
        saveProfile(profile);
        this.callbacks.onOpenPackScreen(next);
      }
    });

    this.root.querySelector('#find-ai-match-btn')?.addEventListener('click', () => {
      this.sfx.playUiClick();
      this.callbacks.onStartAiMatch();
    });

    this.root.querySelector('#open-online-pvp-btn')?.addEventListener('click', () => {
      this.sfx.playUiClick();
      this.callbacks.onOpenOnlineModal();
    });

    // Visual Inventory Events
    this.root.querySelectorAll<HTMLElement>('[data-inv-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sfx.playUiClick();
        this.invFilter = btn.dataset.invFilter as InventoryFilter;
        this.renderLobby(profile, onlineState);
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-inspect-gear]').forEach((el) => {
      el.addEventListener('click', () => {
        this.sfx.playUiClick();
        this.inspectedGearId = el.dataset.inspectGear!;
        this.renderLobby(profile, onlineState);
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-quick-equip]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.quickEquip!;
        if (equipGear(profile, id)) {
          this.sfx.playUiClick();
          saveProfile(profile);
          this.callbacks.onAppearanceChanged();
          this.renderLobby(profile, onlineState);
        }
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-quick-upgrade]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.quickUpgrade!;
        if (upgradeGear(profile, id)) {
          this.sfx.playPickup('AMMO_AP');
          saveProfile(profile);
          this.callbacks.onAppearanceChanged();
          this.renderLobby(profile, onlineState);
        }
      });
    });

    this.root.querySelector('#close-gear-modal-btn')?.addEventListener('click', () => {
      this.sfx.playUiClick();
      this.inspectedGearId = null;
      this.renderLobby(profile, onlineState);
    });

    this.root.querySelector('#modal-upgrade-btn')?.addEventListener('click', () => {
      if (this.inspectedGearId && upgradeGear(profile, this.inspectedGearId)) {
        this.sfx.playPickup('AMMO_AP');
        saveProfile(profile);
        this.callbacks.onAppearanceChanged();
        this.renderLobby(profile, onlineState);
      }
    });

    this.root.querySelector('#modal-equip-btn')?.addEventListener('click', () => {
      if (this.inspectedGearId && equipGear(profile, this.inspectedGearId)) {
        this.sfx.playUiClick();
        saveProfile(profile);
        this.callbacks.onAppearanceChanged();
        this.renderLobby(profile, onlineState);
      }
    });

    // Online PvP Modal Events
    this.root.querySelector('#close-online-modal-btn')?.addEventListener('click', () => {
      this.sfx.playUiClick();
      this.callbacks.onCloseOnlineModal();
    });

    this.root.querySelectorAll<HTMLElement>('[data-stats-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sfx.playUiClick();
        this.callbacks.onToggleOnlineStatsMode(btn.dataset.statsMode as StatsMode);
      });
    });

    this.root.querySelector('#start-quick-online-btn')?.addEventListener('click', () => {
      this.sfx.playUiClick();
      this.callbacks.onQuickMatchOnline();
    });

    this.root.querySelector('#create-online-room-btn')?.addEventListener('click', () => {
      this.sfx.playUiClick();
      this.callbacks.onCreateOnlineRoom();
    });

    const codeInput = this.root.querySelector<HTMLInputElement>('#join-room-code-input');
    codeInput?.addEventListener('input', () => {
      this.joinCodeDraft = codeInput.value.replace(/[^0-9]/g, '').slice(0, 4);
      codeInput.value = this.joinCodeDraft;
    });

    this.root.querySelector('#join-online-room-btn')?.addEventListener('click', () => {
      const code = (codeInput?.value || this.joinCodeDraft).trim();
      this.sfx.playUiClick();
      this.callbacks.onJoinOnlineRoom(code);
    });

    this.root.querySelector('#online-cancel-wait-btn')?.addEventListener('click', () => {
      this.sfx.playUiClick();
      this.callbacks.onCancelOnlineWait();
    });

    this.root.querySelector('#online-switch-ai-btn')?.addEventListener('click', () => {
      this.sfx.playUiClick();
      this.callbacks.onCancelOnlineWait();
      this.callbacks.onCloseOnlineModal();
      this.callbacks.onStartAiMatch();
    });

    this.root.querySelector('#copy-room-link-btn')?.addEventListener('click', (e) => {
      const url = (e.currentTarget as HTMLElement).dataset.shareUrl || window.location.href;
      navigator.clipboard?.writeText(url).catch(() => {});
      this.sfx.playPickup('CASH');
      onlineState.copiedLinkToast = true;
      this.renderLobby(profile, onlineState);
    });

    // Wall Workshop, Shop & Quests Events
    this.root.querySelector('#upgrade-wall-btn')?.addEventListener('click', () => {
      if (upgradeWallBlueprint(profile)) {
        this.sfx.playPickup('WALL_PATCH');
        saveProfile(profile);
        this.callbacks.onArenaChanged(profile.selectedArena);
        this.renderLobby(profile, onlineState);
      }
    });

    this.root.querySelector('#claim-free-gems')?.addEventListener('click', () => {
      if (profile.freeGemsClaimsLeft > 0) {
        profile.freeGemsClaimsLeft -= 1;
        profile.gems += 25;
        this.sfx.playPickup('CASH');
        saveProfile(profile);
        this.renderLobby(profile, onlineState);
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
          this.renderLobby(profile, onlineState);
        }
      });
    });
  }
}
