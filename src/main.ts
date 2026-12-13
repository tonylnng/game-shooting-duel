import * as THREE from 'three';
import { SoundEffects } from './audio/sfx';
import { TacticalAiController } from './core/aiController';
import { resolveShot } from './core/ballistics';
import {
  applyWallPatch,
  BEACH_MAX_X,
  BEACH_MIN_X,
  createIslandCover,
  ENEMY_FIGHTER_Z,
  getCoverIntegrityPercent,
  isFighterCompletelyHiddenBehindCover,
  PLAYER_FIGHTER_Z,
} from './core/coverSystem';
import {
  collectNearbyPickups,
  spawnBonusMidTurnPickup,
  spawnTurnPickups,
} from './core/pickupSystem';
import {
  addPlayerXp,
  ARENAS,
  buildEnemyFighter,
  buildPlayerFighter,
  calculatePlayerStats,
  GEAR_CATALOG,
  loadProfile,
  recordQuestProgress,
  saveProfile,
} from './core/progression';
import {
  AmmoType,
  BeachPickup,
  CardboardDecoy,
  CoverBlock,
  ExplosiveProp,
  FighterState,
  GamePhase,
  GearRarity,
  PlayerProfile,
} from './core/types';
import { InputController } from './input/controls';
import {
  applyFairModeNormalization,
  MultiplayerClient,
  OnlineMatchStartInfo,
  OnlineRole,
  RelayPacket,
} from './network/multiplayerClient';
import { CameraDirector } from './scene/cameraDirector';
import { CharacterAnimMode, CharacterRig } from './scene/characterRig';
import { CoverAndPropsRenderer } from './scene/coverMesh';
import { WorldBuilder } from './scene/worldBuilder';
import { CombatHudUI } from './ui/hudUI';
import { LobbyUI, OnlineUiState } from './ui/lobbyUI';

const EMOTES = ['GOOD LUCK!', 'GUESS WHERE I AM!', 'NICE SHOT!', 'GG!'];

class IslandSniperDuelGame {
  private profile: PlayerProfile;
  private phase: GamePhase = 'LOBBY';
  private phaseTimer = 0;
  private timeScale = 1.0;

  private matchMode: 'AI' | 'ONLINE' = 'AI';
  private onlineRole: OnlineRole = 'HOST';
  private mp: MultiplayerClient;
  private onlineUi: OnlineUiState = {
    modalOpen: false,
    connected: false,
    onlineCount: 1,
    statusText: '',
    errorText: '',
    waitingQuickMatch: false,
    createdRoomCode: null,
    statsMode: 'FAIR',
    copiedLinkToast: false,
  };
  private hiderSyncAccum = 0;
  private remoteTargetX = 2.45;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private world: WorldBuilder;
  private coverRenderer: CoverAndPropsRenderer;
  private playerRig: CharacterRig;
  private enemyRig: CharacterRig;
  private cameraDirector: CameraDirector;

  private sfx: SoundEffects;
  private input: InputController;
  private ai: TacticalAiController;
  private lobbyUI: LobbyUI;
  private hudUI: CombatHudUI;

  private frameEl: HTMLElement;
  private scopeOverlayEl: HTMLElement;

  // Match Runtime Entities
  private player!: FighterState;
  private enemy!: FighterState;
  private playerBlocks: CoverBlock[] = [];
  private enemyBlocks: CoverBlock[] = [];
  private playerBarrels: ExplosiveProp[] = [];
  private enemyBarrels: ExplosiveProp[] = [];
  private playerPickups: BeachPickup[] = [];
  private enemyPickups: BeachPickup[] = [];
  private playerDecoys: CardboardDecoy[] = [];
  private enemyDecoys: CardboardDecoy[] = [];

  private matchCashPickupBonus = 0;
  private periodicPickupTimer = 2.5;
  private playerDiveCooldown = 0;
  private playerVelX = 0;
  private outOfAmmoDelayTimer = -1;
  private impactNextPhase: GamePhase = 'TIME_TO_HIDE_COUNTDOWN';
  private playerLastDmgDisplay = 0;
  private enemyLastDmgDisplay = 0;
  private dmgClearTimer = 0;
  private emoteIdx = 0;

  private lastTimestamp = performance.now();

  constructor() {
    this.profile = loadProfile();

    this.frameEl = document.getElementById('arcade-frame')!;
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    const uiRoot = document.getElementById('ui-root')!;
    this.scopeOverlayEl = document.getElementById('scope-overlay')!;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.world = new WorldBuilder(this.scene);
    this.coverRenderer = new CoverAndPropsRenderer(this.scene);

    this.playerRig = new CharacterRig();
    this.enemyRig = new CharacterRig();
    this.scene.add(this.playerRig.root);
    this.scene.add(this.enemyRig.root);

    this.cameraDirector = new CameraDirector(9 / 16);
    this.sfx = new SoundEffects();
    this.input = new InputController(this.frameEl, this.cameraDirector, () => this.phase);
    this.ai = new TacticalAiController(this.profile.selectedArena);

    this.mp = new MultiplayerClient({
      onStatusChange: (connected, onlineCount) => {
        this.onlineUi.connected = connected;
        this.onlineUi.onlineCount = onlineCount;
        if (this.phase === 'LOBBY' && this.onlineUi.modalOpen) {
          this.lobbyUI.renderLobby(this.profile, this.onlineUi);
        }
      },
      onQueueWaiting: () => {
        this.onlineUi.waitingQuickMatch = true;
        this.onlineUi.errorText = '';
        if (this.phase === 'LOBBY') {
          this.lobbyUI.renderLobby(this.profile, this.onlineUi);
        }
      },
      onRoomCreated: (roomCode, statsMode) => {
        this.onlineUi.createdRoomCode = roomCode;
        this.onlineUi.statsMode = statsMode;
        this.onlineUi.copiedLinkToast = false;
        this.onlineUi.errorText = '';
        if (this.phase === 'LOBBY') {
          this.lobbyUI.renderLobby(this.profile, this.onlineUi);
        }
      },
      onRoomError: (message) => {
        this.onlineUi.errorText = message;
        this.onlineUi.waitingQuickMatch = false;
        if (this.phase === 'LOBBY') {
          this.lobbyUI.renderLobby(this.profile, this.onlineUi);
        }
      },
      onMatchStart: (info) => {
        this.startOnlineMatch(info);
      },
      onRelayPacket: (packet) => {
        this.handleOnlineRelayPacket(packet);
      },
      onOpponentLeft: () => {
        if (this.matchMode === 'ONLINE' && this.phase !== 'LOBBY' && this.phase !== 'MATCH_RESULT') {
          this.enemy.hp = 0;
          this.hudUI.showEmoteToast('對手已離開連線 — 你獲勝！');
          this.finishMatch();
        }
      },
    });

    this.lobbyUI = new LobbyUI(uiRoot, this.sfx, {
      onArenaChanged: (arena) => {
        this.world.buildArena(arena);
        this.rebuildLobbyScenePreview();
      },
      onAppearanceChanged: () => {
        this.rebuildLobbyScenePreview();
      },
      onStartAiMatch: () => this.startAiMatch(),
      onOpenPackScreen: (rarity) => this.openPackFlow(rarity),
      onOpenOnlineModal: () => {
        this.onlineUi.modalOpen = true;
        this.onlineUi.errorText = '';
        this.onlineUi.statusText = '正在連接對戰伺服器...';
        this.lobbyUI.renderLobby(this.profile, this.onlineUi);
        this.mp.ensureConnected().then((ok) => {
          if (!ok) {
            this.onlineUi.errorText = '無法連線至對戰伺服器，請稍後再試';
          }
          if (this.phase === 'LOBBY') {
            this.lobbyUI.renderLobby(this.profile, this.onlineUi);
          }
        });
      },
      onCloseOnlineModal: () => {
        this.mp.cancelQueue();
        this.onlineUi.modalOpen = false;
        this.onlineUi.waitingQuickMatch = false;
        this.onlineUi.createdRoomCode = null;
        this.onlineUi.errorText = '';
        this.lobbyUI.renderLobby(this.profile, this.onlineUi);
      },
      onToggleOnlineStatsMode: (mode) => {
        this.onlineUi.statsMode = mode;
        this.lobbyUI.renderLobby(this.profile, this.onlineUi);
      },
      onQuickMatchOnline: async () => {
        this.onlineUi.errorText = '';
        const fighter = buildPlayerFighter(this.profile);
        const ok = await this.mp.startQuickMatch(
          fighter,
          this.profile.selectedArena,
          this.profile.wallTier
        );
        if (!ok) {
          this.onlineUi.errorText = '連線失敗，請檢查網路狀態';
          this.lobbyUI.renderLobby(this.profile, this.onlineUi);
        }
      },
      onCreateOnlineRoom: async () => {
        this.onlineUi.errorText = '';
        const fighter = buildPlayerFighter(this.profile);
        const ok = await this.mp.createRoom(
          fighter,
          this.profile.selectedArena,
          this.profile.wallTier,
          this.onlineUi.statsMode
        );
        if (!ok) {
          this.onlineUi.errorText = '無法建立房間，請檢查連線';
          this.lobbyUI.renderLobby(this.profile, this.onlineUi);
        }
      },
      onJoinOnlineRoom: async (code) => {
        if (code.length !== 4) {
          this.onlineUi.errorText = '請輸入 4 位數字房號';
          this.lobbyUI.renderLobby(this.profile, this.onlineUi);
          return;
        }
        this.onlineUi.errorText = '';
        const fighter = buildPlayerFighter(this.profile);
        const ok = await this.mp.joinRoom(code, fighter, this.profile.wallTier);
        if (!ok) {
          this.onlineUi.errorText = '無法連接對戰伺服器';
          this.lobbyUI.renderLobby(this.profile, this.onlineUi);
        }
      },
      onCancelOnlineWait: () => {
        this.mp.cancelQueue();
        this.onlineUi.waitingQuickMatch = false;
        this.onlineUi.createdRoomCode = null;
        this.lobbyUI.renderLobby(this.profile, this.onlineUi);
      },
    });
    this.hudUI = new CombatHudUI(uiRoot, this.sfx);

    window.addEventListener('resize', () => this.handleResize());
    this.handleResize();

    this.world.buildArena(this.profile.selectedArena);
    this.rebuildLobbyScenePreview();

    // Check URL invite link `?room=1234` for 1-click friend duel join!
    const urlParams = new URLSearchParams(window.location.search);
    const inviteRoom = urlParams.get('room')?.trim();
    if (inviteRoom && /^\d{4}$/.test(inviteRoom)) {
      window.history.replaceState({}, '', window.location.pathname);
      this.enterLobby();
      this.onlineUi.modalOpen = true;
      this.onlineUi.statusText = `正在加入房間 ${inviteRoom}...`;
      this.lobbyUI.renderLobby(this.profile, this.onlineUi);
      const fighter = buildPlayerFighter(this.profile);
      this.mp.joinRoom(inviteRoom, fighter, this.profile.wallTier);
    } else if (this.profile.pendingPacks.length > 0) {
      const starterPack = this.profile.pendingPacks.shift()!;
      saveProfile(this.profile);
      this.openPackFlow(starterPack);
    } else {
      this.enterLobby();
    }

    requestAnimationFrame((ts) => this.loop(ts));
  }

  private handleResize(): void {
    const rect = this.frameEl.getBoundingClientRect();
    const w = Math.max(280, rect.width);
    const h = Math.max(480, rect.height);
    this.renderer.setSize(w, h, false);
    this.cameraDirector.setAspect(w / h);
  }

  private rebuildLobbyScenePreview(): void {
    this.player = buildPlayerFighter(this.profile);
    this.player.x = 0;
    this.enemy = buildEnemyFighter(this.profile.selectedArena, this.player.combatPower);
    this.enemyRig.root.visible = false;

    const wpnColor = GEAR_CATALOG[this.profile.equipped.WEAPON]?.colorHex ?? '#334155';
    this.playerRig.applyAppearance(this.player.outfitColors, wpnColor, this.player.gender);
    this.playerRig.resetPose();
    this.playerRig.root.visible = true;

    this.coverRenderer.rebuildMatchProps([], []);
  }

  private openPackFlow(rarity: GearRarity): void {
    this.phase = 'PACK_OPENING';
    this.scopeOverlayEl.classList.add('hidden');
    this.lobbyUI.renderPackOpening(this.profile, rarity, () => {
      this.rebuildLobbyScenePreview();
      this.enterLobby();
    });
  }

  private enterLobby(): void {
    if (this.matchMode === 'ONLINE') {
      this.mp.leaveMatch();
      this.matchMode = 'AI';
    }
    this.onlineUi.modalOpen = false;
    this.onlineUi.waitingQuickMatch = false;
    this.onlineUi.createdRoomCode = null;
    this.phase = 'LOBBY';
    this.timeScale = 1.0;
    this.scopeOverlayEl.classList.add('hidden');
    this.rebuildLobbyScenePreview();
    this.lobbyUI.renderLobby(this.profile, this.onlineUi);
  }

  private startAiMatch(): void {
    this.matchMode = 'AI';
    const arena = this.profile.selectedArena;
    this.ai.setArena(arena);
    this.world.buildArena(arena);

    this.player = buildPlayerFighter(this.profile);
    this.enemy = buildEnemyFighter(arena, this.player.combatPower);
    const enemyWallTier = arena === 'NEON_HARBOR' ? 4 : arena === 'RED_CANYON' ? 2 : 1;

    this.initializeMatchWorld(arena, this.profile.wallTier, enemyWallTier, '🤖 單人 VS AI');
  }

  private startOnlineMatch(info: OnlineMatchStartInfo): void {
    this.matchMode = 'ONLINE';
    this.onlineRole = info.role;
    this.onlineUi.modalOpen = false;
    this.onlineUi.waitingQuickMatch = false;
    this.onlineUi.createdRoomCode = null;

    const arena = info.arena;
    this.world.buildArena(arena);

    let localPlayer = buildPlayerFighter(this.profile);
    let remoteEnemy: FighterState = {
      ...info.opponentFighter,
      side: 'ENEMY',
      z: ENEMY_FIGHTER_Z,
      x: 2.45,
      injuries: { brokenArm: false, brokenLeg: false },
    };

    let pWallTier = this.profile.wallTier;
    let eWallTier = info.opponentWallTier;

    if (info.statsMode === 'FAIR') {
      localPlayer = applyFairModeNormalization(localPlayer);
      remoteEnemy = applyFairModeNormalization(remoteEnemy);
      localPlayer.side = 'PLAYER';
      localPlayer.z = PLAYER_FIGHTER_Z;
      remoteEnemy.side = 'ENEMY';
      remoteEnemy.z = ENEMY_FIGHTER_Z;
      pWallTier = 2;
      eWallTier = 2;
    }

    this.player = localPlayer;
    this.enemy = remoteEnemy;
    this.remoteTargetX = remoteEnemy.x;

    const badge =
      info.statsMode === 'FAIR'
        ? `⚔️ 真人 1v1 • 房號 ${info.roomCode} (公平模式)`
        : `⚔️ 真人 1v1 • 房號 ${info.roomCode} (裝備模式)`;
    this.initializeMatchWorld(arena, pWallTier, eWallTier, badge);
  }

  private initializeMatchWorld(
    arena: typeof this.profile.selectedArena,
    playerWallTier: number,
    enemyWallTier: number,
    vsModeBadge: string
  ): void {
    this.matchCashPickupBonus = 0;
    this.playerLastDmgDisplay = 0;
    this.enemyLastDmgDisplay = 0;

    const wpnColor = GEAR_CATALOG[this.profile.equipped.WEAPON]?.colorHex ?? '#334155';
    this.playerRig.applyAppearance(this.player.outfitColors, wpnColor, this.player.gender);
    this.playerRig.resetPose();
    this.playerRig.root.visible = true;

    this.enemyRig.applyAppearance(this.enemy.outfitColors, '#374151', this.enemy.gender);
    this.enemyRig.resetPose();
    this.enemyRig.root.visible = false;

    const pCover = createIslandCover('PLAYER', arena, playerWallTier);
    const eCover = createIslandCover('ENEMY', arena, enemyWallTier);

    this.playerBlocks = pCover.blocks;
    this.playerBarrels = pCover.barrels;
    this.enemyBlocks = eCover.blocks;
    this.enemyBarrels = eCover.barrels;

    this.playerPickups = [];
    this.enemyPickups = [];
    this.playerDecoys = [];
    this.enemyDecoys = [];

    this.coverRenderer.rebuildMatchProps(
      [...this.playerBlocks, ...this.enemyBlocks],
      [...this.playerBarrels, ...this.enemyBarrels]
    );

    this.phase = 'VS_INTRO';
    this.phaseTimer = 2.3;
    this.lobbyUI.renderVsScreen(this.player, this.enemy, vsModeBadge);
  }

  private mountCombatHudIfNeeded(): void {
    if (!this.hudMountedForMatch()) {
      this.hudUI.mount(this.player, this.enemy, this.input, () => {
        const msg = EMOTES[this.emoteIdx % EMOTES.length];
        this.emoteIdx++;
        this.hudUI.showEmoteToast(`💬 ${this.player.name}: ${msg}`);
        if (this.matchMode === 'ONLINE') {
          this.mp.sendRelay({ kind: 'EMOTE', text: `${this.player.name}: ${msg}` });
        }
      });
    }
  }

  private beginEnemyHidingCountdown(nowSec: number): void {
    this.phase = 'ENEMY_HIDING_COUNTDOWN';
    this.phaseTimer = 2.6;
    this.timeScale = 1.0;
    this.outOfAmmoDelayTimer = -1;
    this.scopeOverlayEl.classList.add('hidden');
    this.playerRig.resetPose();
    this.enemyRig.resetPose();
    this.playerRig.root.visible = true;

    const totalPlayerAmmo =
      this.player.ammo.STANDARD +
      this.player.ammo.ARMOR_PIERCING +
      this.player.ammo.BUNKER_BUSTER +
      this.player.ammo.SCATTER_SHOT;
    if (totalPlayerAmmo === 0) {
      this.player.ammo.STANDARD = 1;
    }
    this.ensureValidSelectedAmmo(this.player);

    if (this.matchMode === 'AI') {
      this.enemyPickups = spawnTurnPickups(
        'ENEMY',
        nowSec,
        this.enemy.hp / this.enemy.maxHp,
        getCoverIntegrityPercent(this.enemyBlocks)
      );
      this.ai.resetForHiding(this.enemy, this.enemyBlocks);
    } else {
      this.enemyPickups = [];
    }
    this.syncEnemyBlindCoverVisibility();

    this.mountCombatHudIfNeeded();
    this.hudUI.hideImpactCallout();
  }

  private hudMountedForMatch(): boolean {
    return document.getElementById('hud-p-hp-fill') !== null;
  }

  private syncEnemyBlindCoverVisibility(): void {
    const hidden = isFighterCompletelyHiddenBehindCover(this.enemy, this.enemyBlocks);
    this.enemyRig.root.visible = !hidden;
  }

  private beginPlayerShooting(): void {
    this.phase = 'PLAYER_SHOOTING';
    this.phaseTimer = 16.0;
    this.outOfAmmoDelayTimer = -1;
    this.input.resetPhasePointers();
    this.cameraDirector.resetScopeAim();
    this.ensureValidSelectedAmmo(this.player);

    this.scopeOverlayEl.classList.remove('hidden');
    this.syncEnemyBlindCoverVisibility();
    this.hudUI.showEmoteToast('🎯 按住瞄準 • 放手射擊!');
  }

  private beginTimeToHideCountdown(nowSec: number): void {
    this.player.injuries.brokenArm = false;

    this.phase = 'TIME_TO_HIDE_COUNTDOWN';
    this.phaseTimer = 2.6;
    this.timeScale = 1.0;
    this.outOfAmmoDelayTimer = -1;
    this.playerVelX = 0;
    this.hiderSyncAccum = 0;
    this.input.resetPhasePointers();
    this.scopeOverlayEl.classList.add('hidden');
    this.hudUI.hideImpactCallout();
    this.playerRig.resetPose();
    this.enemyRig.resetPose();
    this.playerRig.root.visible = true;
    this.enemy.x = 0;
    this.enemyRig.root.visible = true;

    this.player.stance = 'STAND';
    this.playerDiveCooldown = 0;

    this.playerPickups = spawnTurnPickups(
      'PLAYER',
      nowSec,
      this.player.hp / this.player.maxHp,
      getCoverIntegrityPercent(this.playerBlocks)
    );
    this.periodicPickupTimer = 2.6;

    this.mountCombatHudIfNeeded();
  }

  private beginPlayerHiding(): void {
    this.phase = 'PLAYER_HIDING';
    this.phaseTimer = this.matchMode === 'ONLINE' ? 19.0 : 11.5;
    this.outOfAmmoDelayTimer = -1;

    if (this.matchMode === 'AI') {
      if (!this.ai.hasAnyAmmo(this.enemy)) {
        this.enemy.ammo.STANDARD = 2;
      }
      this.ai.resetForShooting();
    }
  }

  private ensureValidSelectedAmmo(fighter: FighterState): void {
    if (fighter.ammo[fighter.selectedAmmo] > 0) return;
    const order: AmmoType[] = ['STANDARD', 'ARMOR_PIERCING', 'BUNKER_BUSTER', 'SCATTER_SHOT'];
    for (const a of order) {
      if (fighter.ammo[a] > 0) {
        fighter.selectedAmmo = a;
        return;
      }
    }
  }

  private firePlayerShot(): void {
    const ammo = this.player.selectedAmmo;
    if (this.player.ammo[ammo] <= 0) {
      this.ensureValidSelectedAmmo(this.player);
      return;
    }

    this.player.ammo[ammo] -= 1;
    const aimPoint = this.cameraDirector.getTrueScopeAimPoint();
    this.cameraDirector.triggerRecoil();
    this.sfx.playSniperShot(ammo);

    const res = resolveShot({
      shooter: this.player,
      target: this.enemy,
      aimPoint,
      ammo,
      targetBlocks: this.enemyBlocks,
      targetBarrels: this.enemyBarrels,
      targetDecoys: this.enemyDecoys,
    });

    if (this.matchMode === 'ONLINE') {
      this.mp.sendRelay({
        kind: 'SHOT_FIRED',
        aimPoint,
        ammo,
        shooterAmmoAfter: { ...this.player.ammo },
        resolution: res,
        targetHpAfter: this.enemy.hp,
        targetInjuriesAfter: { ...this.enemy.injuries },
      });
    }

    const isExplosion = Boolean(res.barrelTriggered || ammo === 'BUNKER_BUSTER');
    this.coverRenderer.spawnShotEffects(res.segments, res.impactPoint, {
      colorHex:
        ammo === 'ARMOR_PIERCING'
          ? 0x22d3ee
          : ammo === 'BUNKER_BUSTER'
            ? 0xf97316
            : ammo === 'SCATTER_SHOT'
              ? 0xfacc15
              : 0xfef08a,
      explosion: isExplosion,
      debrisColor: res.decoyHit ? '#d4a373' : undefined,
    });

    if (isExplosion) {
      this.sfx.playExplosion();
      this.cameraDirector.triggerShake(0.32, 0.4);
    } else if (res.ricocheted) {
      this.sfx.playRicochet();
    } else if (res.destroyedBlockIds.length > 0 || res.damagedBlockIds.length > 0) {
      this.sfx.playWallHit('BRICK');
    }

    if (res.barrelTriggered) {
      this.profile.stats.barrelsPopped += 1;
      const q = recordQuestProgress(this.profile, 'BARREL_BLASTS', 1);
      if (q) this.hudUI.showQuestToast(q);
    }

    if (res.decoyHit && !res.hitFighter) {
      this.sfx.playDecoyBaited();
      this.hudUI.spawnPopup('DECOY BAITED!', 50, 42, '#fb923c');
    }

    if (res.hitFighter) {
      this.sfx.playBodyImpact(res.hitZone === 'HEAD');
      this.enemyLastDmgDisplay = res.damageDealt;
      this.dmgClearTimer = 2.1;

      if (res.blindShot) {
        this.profile.stats.blindShots += 1;
        const q = recordQuestProgress(this.profile, 'BLIND_SHOTS', 1);
        if (q) this.hudUI.showQuestToast(q);
      }
      if (res.inflictedInjury) {
        this.profile.stats.limbHits += 1;
        const q = recordQuestProgress(this.profile, 'LIMB_INJURIES', 1);
        if (q) this.hudUI.showQuestToast(q);
      }
      saveProfile(this.profile);

      this.scopeOverlayEl.classList.add('hidden');
      this.enemyRig.root.visible = true;
      this.enemyRig.triggerRagdoll(res.hitZone, -1);
      this.cameraDirector.setImpactTarget(
        { x: this.enemy.x, y: 0.9, z: this.enemy.z },
        'ENEMY'
      );
      this.hudUI.showImpactCallout(res);

      this.phase = 'IMPACT_CAM';
      this.timeScale = 0.36;
      this.phaseTimer = 1.65;
      this.impactNextPhase =
        this.enemy.hp <= 0 ? 'MATCH_RESULT' : 'TIME_TO_HIDE_COUNTDOWN';
      return;
    }

    this.syncEnemyBlindCoverVisibility();
    this.ensureValidSelectedAmmo(this.player);

    const remaining =
      this.player.ammo.STANDARD +
      this.player.ammo.ARMOR_PIERCING +
      this.player.ammo.BUNKER_BUSTER +
      this.player.ammo.SCATTER_SHOT;
    if (remaining <= 0) {
      this.hudUI.showEmoteToast('OUT OF BULLETS!');
      this.outOfAmmoDelayTimer = 0.85;
      if (this.matchMode === 'ONLINE') {
        this.mp.sendRelay({ kind: 'SHOOTER_OUT_OF_AMMO' });
      }
    }
  }

  /**
   * Handles real-time WebSocket relay packets from our human opponent in 2P Online PvP!
   */
  private handleOnlineRelayPacket(packet: RelayPacket): void {
    if (this.matchMode !== 'ONLINE') return;

    switch (packet.kind) {
      case 'EMOTE':
        this.hudUI.showEmoteToast(`💬 ${packet.text}`);
        break;

      case 'HIDER_STATE':
        this.remoteTargetX = packet.x;
        this.enemy.stance = packet.stance;
        this.enemy.diveTimer = packet.diveTimer;
        this.enemy.diveDir = packet.diveDir;
        this.enemy.hp = packet.hp;
        this.enemy.ammo = packet.ammo;
        break;

      case 'DECOY_SPAWNED':
        this.enemyDecoys.push({
          ...packet.decoy,
          side: 'ENEMY',
          z: this.enemy.z + 0.25,
        });
        break;

      case 'WALL_PATCHED':
        applyWallPatch(this.enemyBlocks, packet.nearX, 4);
        break;

      case 'SHOOTER_OUT_OF_AMMO':
        if (this.phase === 'PLAYER_HIDING' || this.phase === 'TIME_TO_HIDE_COUNTDOWN') {
          this.enemy.injuries.brokenArm = false;
          this.hudUI.showEmoteToast(`${this.enemy.name}: 子彈用盡！輪到你反擊`);
          this.outOfAmmoDelayTimer = 0.85;
        }
        break;

      case 'SHOT_FIRED': {
        this.enemy.ammo = packet.shooterAmmoAfter;
        this.sfx.playSniperShot(packet.ammo);

        // Apply authoritative shot against local player's island!
        // Remap enemy-space block/barrel/decoy IDs to PLAYER side by running resolveShot on local island
        // and syncing authoritative HP & injury outcome!
        const localAim = {
          x: packet.aimPoint.x,
          y: packet.aimPoint.y,
          z: 13.8,
        };
        const localRes = resolveShot({
          shooter: this.enemy,
          target: this.player,
          aimPoint: localAim,
          ammo: packet.ammo,
          targetBlocks: this.playerBlocks,
          targetBarrels: this.playerBarrels,
          targetDecoys: this.playerDecoys,
        });

        this.player.hp = packet.targetHpAfter;
        this.player.injuries = { ...packet.targetInjuriesAfter };

        const isExplosion = Boolean(
          localRes.barrelTriggered || packet.ammo === 'BUNKER_BUSTER'
        );
        this.coverRenderer.spawnShotEffects(localRes.segments, localRes.impactPoint, {
          colorHex: 0xff6677,
          explosion: isExplosion,
          debrisColor: localRes.decoyHit ? '#d4a373' : undefined,
        });

        if (isExplosion) {
          this.sfx.playExplosion();
          this.cameraDirector.triggerShake(0.32, 0.38);
        } else if (localRes.ricocheted) {
          this.sfx.playRicochet();
        } else if (
          localRes.destroyedBlockIds.length > 0 ||
          localRes.damagedBlockIds.length > 0
        ) {
          this.sfx.playWallHit('BRICK');
        }

        if (packet.resolution.decoyHit && !packet.resolution.hitFighter) {
          this.sfx.playDecoyBaited();
          this.profile.stats.decoysBaited += 1;
          const q = recordQuestProgress(this.profile, 'DECOY_BAITS', 1);
          if (q) this.hudUI.showQuestToast(q);
          saveProfile(this.profile);
          this.hudUI.spawnPopup('🎭 成功誘騙對手子彈!', 50, 44, '#4ade80');
        }

        if (packet.resolution.hitFighter) {
          this.sfx.playBodyImpact(packet.resolution.hitZone === 'HEAD');
          this.playerLastDmgDisplay = packet.resolution.damageDealt;
          this.dmgClearTimer = 2.1;

          this.playerRig.triggerRagdoll(packet.resolution.hitZone, 1);
          this.cameraDirector.setImpactTarget(
            { x: this.player.x, y: 0.9, z: this.player.z },
            'PLAYER'
          );
          this.hudUI.showImpactCallout(packet.resolution);

          this.enemy.injuries.brokenArm = false;
          this.phase = 'IMPACT_CAM';
          this.timeScale = 0.36;
          this.phaseTimer = 1.65;
          this.impactNextPhase =
            this.player.hp <= 0 ? 'MATCH_RESULT' : 'ENEMY_HIDING_COUNTDOWN';
        }
        break;
      }
    }
  }

  private handleAiShot(aimPoint: { x: number; y: number; z: number }, ammo: AmmoType): void {
    this.sfx.playSniperShot(ammo);

    const res = resolveShot({
      shooter: this.enemy,
      target: this.player,
      aimPoint,
      ammo,
      targetBlocks: this.playerBlocks,
      targetBarrels: this.playerBarrels,
      targetDecoys: this.playerDecoys,
    });

    const isExplosion = Boolean(res.barrelTriggered || ammo === 'BUNKER_BUSTER');
    this.coverRenderer.spawnShotEffects(res.segments, res.impactPoint, {
      colorHex: 0xff6677,
      explosion: isExplosion,
      debrisColor: res.decoyHit ? '#d4a373' : undefined,
    });

    if (isExplosion) {
      this.sfx.playExplosion();
      this.cameraDirector.triggerShake(0.32, 0.38);
    } else if (res.ricocheted) {
      this.sfx.playRicochet();
    } else if (res.destroyedBlockIds.length > 0 || res.damagedBlockIds.length > 0) {
      this.sfx.playWallHit('BRICK');
    }

    if (res.decoyHit && !res.hitFighter) {
      this.sfx.playDecoyBaited();
      this.profile.stats.decoysBaited += 1;
      const q = recordQuestProgress(this.profile, 'DECOY_BAITS', 1);
      if (q) this.hudUI.showQuestToast(q);
      saveProfile(this.profile);
      this.hudUI.spawnPopup('🎭 DECOY BAITED!', 50, 44, '#4ade80');
    }

    if (res.hitFighter) {
      this.sfx.playBodyImpact(res.hitZone === 'HEAD');
      this.playerLastDmgDisplay = res.damageDealt;
      this.dmgClearTimer = 2.1;

      this.playerRig.triggerRagdoll(res.hitZone, 1);
      this.cameraDirector.setImpactTarget(
        { x: this.player.x, y: 0.9, z: this.player.z },
        'PLAYER'
      );
      this.hudUI.showImpactCallout(res);

      this.enemy.injuries.brokenArm = false;
      this.phase = 'IMPACT_CAM';
      this.timeScale = 0.36;
      this.phaseTimer = 1.65;
      this.impactNextPhase =
        this.player.hp <= 0 ? 'MATCH_RESULT' : 'ENEMY_HIDING_COUNTDOWN';
      return;
    }

    if (!this.ai.hasAnyAmmo(this.enemy)) {
      this.enemy.injuries.brokenArm = false;
      this.hudUI.showEmoteToast(`${this.enemy.name}: OUT OF BULLETS`);
      this.outOfAmmoDelayTimer = 1.05;
    }
  }

  private finishMatch(): void {
    if (this.matchMode === 'ONLINE') {
      this.mp.leaveMatch();
      this.matchMode = 'AI';
    }
    this.phase = 'MATCH_RESULT';
    this.timeScale = 1.0;
    this.scopeOverlayEl.classList.add('hidden');

    const won = this.enemy.hp <= 0 || this.player.hp > this.enemy.hp;
    const arenaDef = ARENAS[this.profile.selectedArena];

    this.profile.stats.matches += 1;
    if (won) this.profile.stats.wins += 1;

    const cashEarned =
      (won ? arenaDef.rewardCash : Math.round(arenaDef.rewardCash * 0.35)) +
      this.matchCashPickupBonus * 8;
    const bricksEarned = won ? arenaDef.rewardBricks : Math.max(1, Math.floor(arenaDef.rewardBricks * 0.35));
    const trophiesDelta = won ? arenaDef.winTrophies : -arenaDef.lossTrophies;

    this.profile.cash += cashEarned;
    this.profile.bricks += bricksEarned;
    this.profile.trophies = Math.max(0, this.profile.trophies + trophiesDelta);
    addPlayerXp(this.profile, won ? 28 : 10);

    let droppedPack = false;
    if (won && Math.random() <= arenaDef.packDropChance) {
      droppedPack = true;
      const packRarity: GearRarity =
        this.profile.selectedArena === 'NEON_HARBOR'
          ? 'EPIC'
          : this.profile.selectedArena === 'RED_CANYON'
            ? 'RARE'
            : 'COMMON';
      this.profile.pendingPacks.push(packRarity);
    }
    saveProfile(this.profile);

    this.player.x = 0;
    this.playerRig.resetPose();
    this.playerRig.root.visible = true;
    this.enemyRig.root.visible = false;
    this.coverRenderer.rebuildMatchProps([], []);

    if (won) this.sfx.playVictory();
    else this.sfx.playDefeat();

    this.hudUI.renderMatchResult(
      {
        won,
        cashEarned,
        bricksEarned,
        trophiesDelta,
        droppedPack,
      },
      () => {
        this.profile.cash += Math.round(cashEarned * 0.5);
        this.profile.bricks += Math.round(bricksEarned * 0.5);
        saveProfile(this.profile);
      },
      () => {
        if (this.profile.pendingPacks.length > 0) {
          const next = this.profile.pendingPacks.shift()!;
          saveProfile(this.profile);
          this.openPackFlow(next);
        } else {
          this.enterLobby();
        }
      }
    );
  }

  private loop(timestamp: number): void {
    const rawDt = Math.min(0.05, Math.max(0.001, (timestamp - this.lastTimestamp) / 1000));
    this.lastTimestamp = timestamp;
    const nowSec = timestamp / 1000;
    const simDt = rawDt * this.timeScale;

    this.updateSimulation(rawDt, simDt, nowSec);

    this.world.update(nowSec);
    this.coverRenderer.updateEffects(simDt);

    const playerStats = calculatePlayerStats(this.profile);
    this.cameraDirector.update(
      rawDt,
      nowSec,
      this.phase,
      this.player.x,
      this.player.injuries.brokenArm,
      playerStats.swayReduction
    );

    this.renderer.render(this.scene, this.cameraDirector.camera);
    requestAnimationFrame((ts) => this.loop(ts));
  }

  private updateSimulation(rawDt: number, simDt: number, nowSec: number): void {
    if (this.dmgClearTimer > 0) {
      this.dmgClearTimer -= rawDt;
      if (this.dmgClearTimer <= 0) {
        this.playerLastDmgDisplay = 0;
        this.enemyLastDmgDisplay = 0;
      }
    }

    let bannerTitle = '';
    let bannerNumber = '';

    if (this.phase === 'LOBBY' || this.phase === 'PACK_OPENING') {
      this.playerRig.update(rawDt, nowSec, 'LOBBY', this.player);
      return;
    }

    if (this.phase === 'VS_INTRO') {
      this.phaseTimer -= rawDt;
      this.playerRig.update(rawDt, nowSec, 'LOBBY', this.player);
      if (this.phaseTimer <= 0) {
        if (this.matchMode === 'ONLINE' && this.onlineRole === 'GUEST') {
          // GUEST hides on Round 1 while HOST shoots!
          this.beginTimeToHideCountdown(nowSec);
        } else {
          this.beginEnemyHidingCountdown(nowSec);
        }
      }
      return;
    }

    if (this.phase === 'MATCH_RESULT') {
      const won = this.enemy.hp <= 0 || this.player.hp > this.enemy.hp;
      const anim: CharacterAnimMode = won ? 'VICTORY' : 'COMBAT';
      if (!won) this.player.stance = 'CROUCH';
      this.playerRig.update(rawDt, nowSec, anim, this.player);
      return;
    }

    if (this.phase === 'ENEMY_HIDING_COUNTDOWN') {
      this.phaseTimer -= rawDt;
      bannerTitle = 'ENEMY HIDING';
      bannerNumber = `${Math.max(1, Math.ceil(this.phaseTimer))}`;

      if (this.matchMode === 'AI') {
        this.ai.updateHiding(
          simDt,
          this.enemy,
          this.enemyBlocks,
          this.enemyPickups,
          this.enemyDecoys,
          nowSec
        );
        collectNearbyPickups(this.enemy, this.enemyBlocks, this.enemyPickups);
      } else {
        this.enemy.x += (this.remoteTargetX - this.enemy.x) * Math.min(1, simDt * 18);
      }
      this.syncEnemyBlindCoverVisibility();

      this.playerRig.update(simDt, nowSec, 'OVERWATCH', this.player);
      this.enemyRig.update(simDt, nowSec, 'COMBAT', this.enemy);

      if (this.phaseTimer <= 0) {
        this.beginPlayerShooting();
      }
    } else if (this.phase === 'PLAYER_SHOOTING') {
      this.phaseTimer -= rawDt;
      if (this.phaseTimer > 15.2) {
        bannerTitle = 'FIRE!';
      }

      this.input.updateScopeKeyboardAim(rawDt);

      const switchedAmmo = this.input.consumeAmmoSwitch();
      if (switchedAmmo && this.player.ammo[switchedAmmo] > 0) {
        this.player.selectedAmmo = switchedAmmo;
      }

      if (this.matchMode === 'AI') {
        const spawnedEnemyDecoy = this.ai.updateHiding(
          simDt,
          this.enemy,
          this.enemyBlocks,
          this.enemyPickups,
          this.enemyDecoys,
          nowSec
        );
        if (spawnedEnemyDecoy) {
          this.enemyDecoys.push(spawnedEnemyDecoy);
        }
        collectNearbyPickups(this.enemy, this.enemyBlocks, this.enemyPickups);
      } else {
        this.enemy.x += (this.remoteTargetX - this.enemy.x) * Math.min(1, simDt * 20);
      }
      this.syncEnemyBlindCoverVisibility();

      if (this.input.consumeFireCancelled()) {
        this.sfx.playUiClick();
        this.hudUI.showEmoteToast('已取消射擊');
      }

      if (this.outOfAmmoDelayTimer > 0) {
        this.outOfAmmoDelayTimer -= rawDt;
        if (this.outOfAmmoDelayTimer <= 0) {
          this.beginTimeToHideCountdown(nowSec);
        }
      } else if (this.input.consumeFireRequest()) {
        this.firePlayerShot();
      } else if (this.phaseTimer <= 0) {
        if (this.matchMode === 'ONLINE') {
          this.mp.sendRelay({ kind: 'SHOOTER_OUT_OF_AMMO' });
        }
        this.beginTimeToHideCountdown(nowSec);
      }

      this.playerRig.update(simDt, nowSec, 'OVERWATCH', this.player);
      this.enemyRig.update(simDt, nowSec, 'COMBAT', this.enemy);
    } else if (this.phase === 'IMPACT_CAM') {
      this.phaseTimer -= rawDt;
      const pMode: CharacterAnimMode =
        this.impactNextPhase === 'ENEMY_HIDING_COUNTDOWN' ||
        (this.impactNextPhase === 'MATCH_RESULT' && this.player.hp <= 0)
          ? 'RAGDOLL'
          : 'OVERWATCH';
      const eMode: CharacterAnimMode =
        this.impactNextPhase === 'TIME_TO_HIDE_COUNTDOWN' ||
        (this.impactNextPhase === 'MATCH_RESULT' && this.enemy.hp <= 0)
          ? 'RAGDOLL'
          : 'COMBAT';

      this.playerRig.update(simDt, nowSec, pMode, this.player);
      this.enemyRig.update(simDt, nowSec, eMode, this.enemy);

      if (this.phaseTimer <= 0) {
        this.timeScale = 1.0;
        if (this.impactNextPhase === 'MATCH_RESULT') {
          this.finishMatch();
          return;
        } else if (this.impactNextPhase === 'TIME_TO_HIDE_COUNTDOWN') {
          this.beginTimeToHideCountdown(nowSec);
        } else {
          this.beginEnemyHidingCountdown(nowSec);
        }
      }
    } else if (this.phase === 'TIME_TO_HIDE_COUNTDOWN') {
      this.phaseTimer -= rawDt;
      bannerTitle = 'TIME TO HIDE';
      bannerNumber = `${Math.max(1, Math.ceil(this.phaseTimer))}`;

      this.updatePlayerHidingMovement(simDt, nowSec);
      this.streamOnlineHiderState(rawDt);
      this.playerRig.update(simDt, nowSec, 'COMBAT', this.player);
      this.enemyRig.update(simDt, nowSec, 'OVERWATCH', this.enemy);

      if (this.phaseTimer <= 0) {
        this.beginPlayerHiding();
      }
    } else if (this.phase === 'PLAYER_HIDING') {
      this.phaseTimer -= rawDt;
      this.updatePlayerHidingMovement(simDt, nowSec);
      this.streamOnlineHiderState(rawDt);

      this.periodicPickupTimer -= simDt;
      if (this.periodicPickupTimer <= 0) {
        this.periodicPickupTimer = 2.6;
        const extra = spawnBonusMidTurnPickup(
          this.playerPickups,
          'PLAYER',
          nowSec,
          this.player.hp / this.player.maxHp,
          getCoverIntegrityPercent(this.playerBlocks)
        );
        if (extra) this.playerPickups.push(extra);
      }

      if (this.outOfAmmoDelayTimer > 0) {
        this.outOfAmmoDelayTimer -= rawDt;
        if (this.outOfAmmoDelayTimer <= 0) {
          this.beginEnemyHidingCountdown(nowSec);
        }
      } else if (this.matchMode === 'AI') {
        const fired = this.ai.updateShooting(
          simDt,
          this.enemy,
          this.player,
          this.playerBlocks,
          this.playerBarrels,
          this.playerDecoys
        );

        if (fired) {
          this.handleAiShot(fired.aimPoint, fired.ammo);
        } else if (this.phaseTimer <= 0) {
          this.beginEnemyHidingCountdown(nowSec);
        }
      } else if (this.phaseTimer <= 0) {
        this.beginEnemyHidingCountdown(nowSec);
      }

      this.playerRig.update(simDt, nowSec, 'COMBAT', this.player);
      this.enemyRig.update(simDt, nowSec, 'OVERWATCH', this.enemy);
    }

    this.coverRenderer.syncCoverAndProps(
      [...this.playerBlocks, ...this.enemyBlocks],
      [...this.playerBarrels, ...this.enemyBarrels],
      this.phase === 'PLAYER_SHOOTING' || this.phase === 'ENEMY_HIDING_COUNTDOWN'
        ? this.enemyPickups
        : this.playerPickups,
      [...this.playerDecoys, ...this.enemyDecoys],
      nowSec
    );

    this.hudUI.update({
      phase: this.phase,
      player: this.player,
      enemy: this.enemy,
      input: this.input,
      bannerTitle,
      bannerNumber,
      diveCooldown: this.playerDiveCooldown,
      playerLastDamage: this.playerLastDmgDisplay,
      enemyLastDamage: this.enemyLastDmgDisplay,
    });
  }

  private streamOnlineHiderState(dt: number): void {
    if (this.matchMode !== 'ONLINE') return;
    this.hiderSyncAccum += dt;
    if (this.hiderSyncAccum >= 0.05) {
      this.hiderSyncAccum = 0;
      this.mp.sendRelay({
        kind: 'HIDER_STATE',
        x: this.player.x,
        stance: this.player.stance,
        diveTimer: this.player.diveTimer,
        diveDir: this.player.diveDir,
        hp: this.player.hp,
        ammo: { ...this.player.ammo },
      });
    }
  }

  private updatePlayerHidingMovement(dt: number, nowSec: number): void {
    this.playerDiveCooldown = Math.max(0, this.playerDiveCooldown - dt);
    const snap = this.input.readHidingInput();

    if (snap.consumeDeployDecoy && this.player.decoyCharges > 0) {
      this.player.decoyCharges -= 1;
      this.sfx.playUiClick();
      const decoy: CardboardDecoy = {
        id: `DECOY_P_${Math.round(nowSec * 100)}`,
        side: 'PLAYER',
        x: this.player.x,
        z: this.player.z - 0.35,
        active: true,
        hp: 1,
        spawnTime: nowSec,
      };
      this.playerDecoys.push(decoy);
      if (this.matchMode === 'ONLINE') {
        this.mp.sendRelay({ kind: 'DECOY_SPAWNED', decoy });
      }
      this.hudUI.spawnPopup('🎭 DECOY DEPLOYED!', 50, 54, '#fde047');
    }

    if (this.player.stance === 'DIVE_ROLL') {
      this.player.diveTimer -= dt;
      const rollSpeed = 6.6 * (this.player.injuries.brokenLeg ? 0.72 : 1.0);
      this.playerVelX = this.player.diveDir * rollSpeed;
      this.player.x = Math.max(
        BEACH_MIN_X,
        Math.min(BEACH_MAX_X, this.player.x + this.playerVelX * dt)
      );
      if (this.player.diveTimer <= 0) {
        this.player.stance = 'CROUCH';
      }
    } else {
      if (snap.consumeDiveRoll && this.playerDiveCooldown <= 0) {
        this.player.stance = 'DIVE_ROLL';
        this.player.diveTimer = 0.52;
        this.player.diveDir =
          Math.abs(snap.moveX) > 0.1
            ? snap.moveX > 0
              ? 1
              : -1
            : Math.abs(this.playerVelX) > 0.3
              ? this.playerVelX > 0
                ? 1
                : -1
              : this.player.x > 0
                ? -1
                : 1;
        this.playerDiveCooldown = 1.15;
        this.sfx.playDiveRoll();
      } else {
        this.player.stance = snap.stanceRequest;
        const legMult = this.player.injuries.brokenLeg ? 0.65 : 1.0;
        const stanceMult =
          this.player.stance === 'PRONE'
            ? 0.56
            : this.player.stance === 'CROUCH'
              ? 0.82
              : 1.0;
        const maxSpeed = this.player.moveSpeed * legMult * stanceMult;
        const targetVelX = Math.abs(snap.moveX) > 0.04 ? snap.moveX * maxSpeed : 0;

        const smoothRate = Math.abs(targetVelX) > 0.05 ? 26 : 20;
        this.playerVelX += (targetVelX - this.playerVelX) * (1 - Math.exp(-smoothRate * dt));
        if (Math.abs(this.playerVelX) < 0.02 && targetVelX === 0) {
          this.playerVelX = 0;
        }

        if (Math.abs(this.playerVelX) > 0.01) {
          this.player.x = Math.max(
            BEACH_MIN_X,
            Math.min(BEACH_MAX_X, this.player.x + this.playerVelX * dt)
          );
          if (Math.abs(snap.moveX) > 0.06) {
            this.player.facingDir = snap.moveX >= 0 ? 1 : -1;
          }
        }
      }
    }

    const collected = collectNearbyPickups(this.player, this.playerBlocks, this.playerPickups);
    for (const ev of collected) {
      this.sfx.playPickup(ev.pickup.kind);
      if (ev.cashEarned) {
        this.matchCashPickupBonus += ev.cashEarned;
      }
      if (ev.pickup.kind === 'WALL_PATCH' && this.matchMode === 'ONLINE') {
        this.mp.sendRelay({ kind: 'WALL_PATCHED', nearX: this.player.x });
      }
      const screenPctX = Math.max(15, Math.min(85, 50 + (ev.pickup.x / 5.0) * 38));
      const color =
        ev.pickup.kind === 'CASH' || ev.pickup.kind === 'MEDKIT'
          ? '#4ade80'
          : ev.pickup.kind === 'AMMO_AP'
            ? '#22d3ee'
            : ev.pickup.kind === 'AMMO_BUSTER'
              ? '#fb923c'
              : '#fde047';
      this.hudUI.spawnPopup(
        ev.pickup.kind === 'CASH' ? `💵 ${ev.label}` : ev.label,
        screenPctX,
        56,
        color
      );
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new IslandSniperDuelGame();
});
