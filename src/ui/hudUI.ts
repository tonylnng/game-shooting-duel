import { SoundEffects } from '../audio/sfx';
import {
  AmmoType,
  FighterState,
  GamePhase,
  ShotResolution,
  TacticalQuest,
} from '../core/types';
import { InputController } from '../input/controls';

export interface MatchRewardSummary {
  won: boolean;
  cashEarned: number;
  bricksEarned: number;
  trophiesDelta: number;
  droppedPack: boolean;
}

export class CombatHudUI {
  private root: HTMLElement;
  private sfx: SoundEffects;
  private mounted = false;

  private playerHpFill!: HTMLElement;
  private playerHpLabel!: HTMLElement;
  private playerAmmoRow!: HTMLElement;
  private enemyHpFill!: HTMLElement;
  private enemyHpLabel!: HTMLElement;
  private enemyAmmoRow!: HTMLElement;

  private phaseBannerEl!: HTMLElement;
  private impactBoxEl!: HTMLElement;
  private questToastEl!: HTMLElement;
  private emoteToastEl!: HTMLElement;
  private popupsLayerEl!: HTMLElement;
  private shootingBarEl!: HTMLElement;
  private cancelStripEl!: HTMLElement;
  private hidingControlsEl!: HTMLElement;
  private hidingHintEl!: HTMLElement;
  private floatingJoyEl!: HTMLElement;
  private floatingKnobEl!: HTMLElement;

  private ammoBtns = new Map<AmmoType, HTMLButtonElement>();
  private diveBtn!: HTMLButtonElement;
  private decoyBtn!: HTMLButtonElement;

  private questTimer: number | null = null;
  private emoteTimer: number | null = null;

  constructor(root: HTMLElement, sfx: SoundEffects) {
    this.root = root;
    this.sfx = sfx;
  }

  public unmount(): void {
    this.mounted = false;
  }

  public mount(
    player: FighterState,
    enemy: FighterState,
    input: InputController,
    onCycleEmote: () => void
  ): void {
    this.mounted = true;
    this.ammoBtns.clear();

    this.root.innerHTML = `
      <div class="combat-top-hud">
        <div class="fighter-hud-card player">
          <div class="hud-name-row">
            <span>${player.name}</span>
            <span class="hud-power-tag">⚡ ${player.combatPower}</span>
          </div>
          <div class="hp-bar-track">
            <div id="hud-p-hp-fill" class="hp-bar-fill player" style="width:100%"></div>
            <div id="hud-p-hp-label" class="hp-bar-label">${player.hp}</div>
          </div>
          <div id="hud-p-ammo" class="ammo-and-status-row"></div>
        </div>

        <div class="fighter-hud-card enemy">
          <div class="hud-name-row">
            <span class="hud-power-tag">⚡ ${enemy.combatPower}</span>
            <span>${enemy.name}</span>
          </div>
          <div class="hp-bar-track">
            <div id="hud-e-hp-fill" class="hp-bar-fill enemy" style="width:100%"></div>
            <div id="hud-e-hp-label" class="hp-bar-label">${enemy.hp}</div>
          </div>
          <div id="hud-e-ammo" class="ammo-and-status-row"></div>
        </div>
      </div>

      <div id="hud-quest-toast" class="quest-toast hidden"></div>
      <div id="hud-emote-toast" class="emote-bubble-toast hidden"></div>

      <div id="hud-phase-banner" class="phase-banner arcade-text-shadow"></div>
      <div id="hud-impact-box" class="impact-callout-box hidden"></div>

      <div id="hud-popups-layer" class="floating-popups-layer"></div>

      <!-- Dynamic Floating Touch-Anywhere Joystick Ring -->
      <div id="hud-floating-joy" class="floating-joy-ring hidden">
        <div id="hud-floating-knob" class="floating-joy-knob"></div>
      </div>

      <button id="hud-emote-btn" class="emote-btn hud-interactive" title="Send Emote">💬</button>

      <!-- Shooting Phase Tactical Ammo Bar (shown before pressing finger) -->
      <div id="hud-shooting-bar" class="shooting-bottom-bar hud-interactive hidden">
        <div class="ammo-selector-row">
          <button class="ammo-pill-btn" data-ammo="STANDARD">
            <span>[1] STD</span>
            <span data-count="STANDARD">0</span>
          </button>
          <button class="ammo-pill-btn" data-ammo="ARMOR_PIERCING">
            <span style="color:#22d3ee;">[2] PIERCE</span>
            <span data-count="ARMOR_PIERCING">0</span>
          </button>
          <button class="ammo-pill-btn" data-ammo="BUNKER_BUSTER">
            <span style="color:#fb923c;">[3] BUSTER</span>
            <span data-count="BUNKER_BUSTER">0</span>
          </button>
          <button class="ammo-pill-btn" data-ammo="SCATTER_SHOT">
            <span style="color:#fde047;">[4] SCATTER</span>
            <span data-count="SCATTER_SHOT">0</span>
          </button>
        </div>
      </div>

      <!-- Bottom Cancel Strip (shown while finger is pressed & aiming!) -->
      <div id="hud-cancel-shot-strip" class="cancel-shot-strip hidden">
        ⬇ 滑至此處放開取消開槍
      </div>

      <!-- Hiding Phase Touch-Anywhere Hint + Dive-Roll & Decoy Buttons -->
      <div id="hud-hiding-controls" class="hiding-bottom-controls hidden">
        <div id="hud-hiding-hint" class="hiding-touch-hint">
          👆 畫面隨處按住左右奔跑<br/><span style="font-size:9.5px; opacity:0.82;">明確往下拉 = 蹲下 / 趴低</span>
        </div>
        <div class="hiding-action-col">
          <button id="hud-decoy-btn" class="tactical-action-btn decoy hud-interactive">
            🎭 DECOY (1)
          </button>
          <button id="hud-dive-btn" class="tactical-action-btn dive hud-interactive">
            ⚡ DIVE ROLL
          </button>
        </div>
      </div>
    `;

    this.playerHpFill = this.root.querySelector('#hud-p-hp-fill')!;
    this.playerHpLabel = this.root.querySelector('#hud-p-hp-label')!;
    this.playerAmmoRow = this.root.querySelector('#hud-p-ammo')!;
    this.enemyHpFill = this.root.querySelector('#hud-e-hp-fill')!;
    this.enemyHpLabel = this.root.querySelector('#hud-e-hp-label')!;
    this.enemyAmmoRow = this.root.querySelector('#hud-e-ammo')!;

    this.phaseBannerEl = this.root.querySelector('#hud-phase-banner')!;
    this.impactBoxEl = this.root.querySelector('#hud-impact-box')!;
    this.questToastEl = this.root.querySelector('#hud-quest-toast')!;
    this.emoteToastEl = this.root.querySelector('#hud-emote-toast')!;
    this.popupsLayerEl = this.root.querySelector('#hud-popups-layer')!;
    this.shootingBarEl = this.root.querySelector('#hud-shooting-bar')!;
    this.cancelStripEl = this.root.querySelector('#hud-cancel-shot-strip')!;
    this.hidingControlsEl = this.root.querySelector('#hud-hiding-controls')!;
    this.hidingHintEl = this.root.querySelector('#hud-hiding-hint')!;
    this.floatingJoyEl = this.root.querySelector('#hud-floating-joy')!;
    this.floatingKnobEl = this.root.querySelector('#hud-floating-knob')!;

    this.diveBtn = this.root.querySelector('#hud-dive-btn')!;
    this.decoyBtn = this.root.querySelector('#hud-decoy-btn')!;

    this.root.querySelectorAll<HTMLButtonElement>('[data-ammo]').forEach((btn) => {
      const ammo = btn.dataset.ammo as AmmoType;
      this.ammoBtns.set(ammo, btn);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.sfx.playUiClick();
        input.selectAmmo(ammo);
      });
    });

    this.diveBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      input.triggerDiveRoll();
    });

    this.decoyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      input.triggerDeployDecoy();
    });

    this.root.querySelector('#hud-emote-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sfx.playUiClick();
      onCycleEmote();
    });
  }

  public update(params: {
    phase: GamePhase;
    player: FighterState;
    enemy: FighterState;
    input: InputController;
    bannerTitle: string;
    bannerNumber: string;
    diveCooldown: number;
    playerLastDamage: number;
    enemyLastDamage: number;
  }): void {
    if (!this.mounted) return;
    const {
      phase,
      player,
      enemy,
      input,
      bannerTitle,
      bannerNumber,
      diveCooldown,
      playerLastDamage,
      enemyLastDamage,
    } = params;

    const pPct = Math.max(0, Math.round((player.hp / player.maxHp) * 100));
    this.playerHpFill.style.width = `${pPct}%`;
    this.playerHpLabel.innerHTML =
      playerLastDamage > 0
        ? `${player.hp} <span style="color:#fca5a5; margin-left:4px;">-${playerLastDamage}</span>`
        : `${player.hp}`;

    const ePct = Math.max(0, Math.round((enemy.hp / enemy.maxHp) * 100));
    this.enemyHpFill.style.width = `${ePct}%`;
    this.enemyHpLabel.innerHTML =
      enemyLastDamage > 0
        ? `${enemy.hp} <span style="color:#fde047; margin-left:4px;">-${enemyLastDamage}</span>`
        : `${enemy.hp}`;

    this.playerAmmoRow.innerHTML = this.formatFighterAmmoAndInjuries(player);
    this.enemyAmmoRow.innerHTML = this.formatFighterAmmoAndInjuries(enemy);

    if (bannerTitle || bannerNumber) {
      this.phaseBannerEl.innerHTML = `
        <div class="phase-banner-title">${bannerTitle}</div>
        ${bannerNumber ? `<div class="phase-banner-num">${bannerNumber}</div>` : ''}
      `;
    } else {
      this.phaseBannerEl.innerHTML = '';
    }

    const scopeTouch = input.getScopeTouchStatus();
    const showAmmoBar = phase === 'PLAYER_SHOOTING' && !scopeTouch.isAiming;
    const showCancelStrip = phase === 'PLAYER_SHOOTING' && scopeTouch.isAiming;

    this.shootingBarEl.classList.toggle('hidden', !showAmmoBar);
    this.cancelStripEl.classList.toggle('hidden', !showCancelStrip);
    if (showCancelStrip) {
      this.cancelStripEl.classList.toggle('active-cancel', scopeTouch.inCancelZone);
      this.cancelStripEl.textContent = scopeTouch.inCancelZone
        ? '✖ 放開手指即可取消射擊'
        : '⬇ 放手即射擊 • 滑至此處取消';
    }

    const isHiding = phase === 'PLAYER_HIDING' || phase === 'TIME_TO_HIDE_COUNTDOWN';
    this.hidingControlsEl.classList.toggle('hidden', phase !== 'PLAYER_HIDING');

    if (isHiding && input.joyActive) {
      this.floatingJoyEl.classList.remove('hidden');
      this.floatingJoyEl.style.left = `${input.joyOriginFrame.x}px`;
      this.floatingJoyEl.style.top = `${input.joyOriginFrame.y}px`;
      this.floatingKnobEl.style.transform = `translate(calc(-50% + ${input.joyKnobOffset.x}px), calc(-50% + ${input.joyKnobOffset.y}px))`;
      if (this.hidingHintEl) this.hidingHintEl.style.opacity = '0.25';
    } else {
      this.floatingJoyEl.classList.add('hidden');
      if (this.hidingHintEl) this.hidingHintEl.style.opacity = '1';
    }

    if (phase === 'PLAYER_SHOOTING') {
      for (const [ammo, btn] of this.ammoBtns.entries()) {
        const count = player.ammo[ammo];
        btn.disabled = count <= 0;
        btn.classList.toggle('selected', player.selectedAmmo === ammo);
        const countSpan = btn.querySelector(`[data-count="${ammo}"]`);
        if (countSpan) countSpan.textContent = `x${count}`;
      }
    } else if (phase === 'PLAYER_HIDING') {
      this.diveBtn.disabled = diveCooldown > 0 || player.stance === 'DIVE_ROLL';
      this.diveBtn.textContent =
        diveCooldown > 0 ? `DIVE (${diveCooldown.toFixed(1)}s)` : '⚡ DIVE';

      this.decoyBtn.disabled = player.decoyCharges <= 0;
      this.decoyBtn.textContent = `🎭 DECOY (${player.decoyCharges})`;
    }
  }

  private formatFighterAmmoAndInjuries(f: FighterState): string {
    const totalSpecial =
      f.ammo.ARMOR_PIERCING + f.ammo.BUNKER_BUSTER + f.ammo.SCATTER_SHOT;
    const bullets = `🟡 ${f.ammo.STANDARD}${totalSpecial > 0 ? ` <span style="color:#38bdf8;">+${totalSpecial}★</span>` : ''}`;

    const injuries: string[] = [];
    if (f.injuries.brokenArm) injuries.push('<span class="injury-pill">💪 SWAY</span>');
    if (f.injuries.brokenLeg) injuries.push('<span class="injury-pill">🦵 SLOW</span>');

    return `<span>${bullets}</span><span>${injuries.join(' ')}</span>`;
  }

  public showImpactCallout(res: ShotResolution): void {
    if (!this.mounted) return;
    if (!res.primaryCallout && res.wallDamagePercentDelta <= 0) {
      this.impactBoxEl.classList.add('hidden');
      return;
    }

    this.impactBoxEl.innerHTML = `
      ${res.primaryCallout ? `<div class="callout-main">${res.primaryCallout}</div>` : ''}
      ${res.secondaryCallout ? `<div class="callout-sub">${res.secondaryCallout}</div>` : ''}
      ${
        res.wallDamagePercentDelta > 0
          ? `<div class="callout-wall">Wall -${res.wallDamagePercentDelta}%</div>`
          : ''
      }
    `;
    this.impactBoxEl.classList.remove('hidden');
  }

  public hideImpactCallout(): void {
    if (!this.mounted) return;
    this.impactBoxEl.classList.add('hidden');
  }

  public showQuestToast(quest: TacticalQuest): void {
    if (!this.mounted) return;
    this.questToastEl.textContent = `📋 ${quest.title}: ${quest.progress}/${quest.target}`;
    this.questToastEl.classList.remove('hidden');
    if (this.questTimer) window.clearTimeout(this.questTimer);
    this.questTimer = window.setTimeout(() => {
      this.questToastEl.classList.add('hidden');
    }, 2400);
  }

  public showEmoteToast(text: string): void {
    if (!this.mounted) return;
    this.emoteToastEl.textContent = text;
    this.emoteToastEl.classList.remove('hidden');
    if (this.emoteTimer) window.clearTimeout(this.emoteTimer);
    this.emoteTimer = window.setTimeout(() => {
      this.emoteToastEl.classList.add('hidden');
    }, 2000);
  }

  public spawnPopup(text: string, pctX = 50, pctY = 58, color = '#fde047'): void {
    if (!this.mounted) return;
    const el = document.createElement('div');
    el.className = 'float-popup arcade-text-shadow';
    el.style.left = `${pctX}%`;
    el.style.top = `${pctY}%`;
    el.style.color = color;
    el.textContent = text;
    this.popupsLayerEl.appendChild(el);
    window.setTimeout(() => {
      el.remove();
    }, 960);
  }

  public renderMatchResult(
    summary: MatchRewardSummary,
    onBonusClaim: () => void,
    onContinue: () => void
  ): void {
    this.mounted = false;
    let bonusClaimed = false;

    const draw = () => {
      const mult = bonusClaimed ? 1.5 : 1;
      const finalCash = Math.round(summary.cashEarned * mult);
      const finalBricks = Math.round(summary.bricksEarned * mult);

      this.root.innerHTML = `
        <div class="result-overlay">
          <div style="text-align:center;">
            <div class="result-headline arcade-text-shadow" style="color:${summary.won ? '#fde047' : '#f87171'};">
              ${summary.won ? 'YOU WIN!' : 'DEFEATED'}
            </div>
            <div class="arcade-text-shadow" style="font-size:15px; font-weight:900; margin-top:4px;">
              🏆 ${summary.trophiesDelta >= 0 ? `+${summary.trophiesDelta}` : summary.trophiesDelta} TROPHIES
            </div>
          </div>

          <div class="reward-cards-list">
            <div class="reward-item-card">
              <div style="font-size:22px;">💵</div>
              <div>X${finalCash}</div>
            </div>
            <div class="reward-item-card">
              <div style="font-size:22px;">🧱</div>
              <div>X${finalBricks}</div>
            </div>
            ${
              summary.droppedPack
                ? `<div class="reward-item-card" style="background:linear-gradient(180deg,#4ade80,#16a34a); color:#fff;">
                    <div style="font-size:22px;">🎁</div>
                    <div>BOOSTER!</div>
                  </div>`
                : ''
            }
          </div>

          <div style="width:100%; display:flex; flex-direction:column; align-items:center; gap:10px;">
            ${
              summary.won && !bonusClaimed
                ? `<button id="res-bonus-btn" class="small-btn green" style="width:64%; padding:10px; font-size:14px;">
                    ⚡ TACTICAL BONUS +50% LOOT
                  </button>`
                : ''
            }
            <button id="res-continue-btn" class="find-match-btn arcade-text-shadow" style="width:74%; font-size:18px;">
              TAP TO CONTINUE
            </button>
          </div>
        </div>
      `;

      this.root.querySelector('#res-bonus-btn')?.addEventListener('click', () => {
        bonusClaimed = true;
        this.sfx.playPickup('CASH');
        onBonusClaim();
        draw();
      });

      this.root.querySelector('#res-continue-btn')?.addEventListener('click', () => {
        this.sfx.playUiClick();
        onContinue();
      });
    };

    draw();
  }
}
