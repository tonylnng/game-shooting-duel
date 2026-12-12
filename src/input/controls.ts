import { AmmoType, GamePhase } from '../core/types';
import { CameraDirector } from '../scene/cameraDirector';

export interface HidingInputSnapshot {
  moveX: number; // -1..1
  stanceRequest: 'STAND' | 'CROUCH' | 'PRONE';
  consumeDiveRoll: boolean;
  consumeDeployDecoy: boolean;
}

export class InputController {
  private keys = new Set<string>();

  // Virtual joystick state (Hiding phase)
  public joyActive = false;
  public joyNormX = 0; // -1..1
  public joyNormY = 0; // -1..1 (positive = pulled down)
  private joyPointerId: number | null = null;
  private joyOrigin = { x: 0, y: 0 };

  // One-shot action flags
  private pendingDiveRoll = false;
  private pendingDecoy = false;
  private pendingFire = false;
  private pendingAmmoSwitch: AmmoType | null = null;

  // Scope aiming drag/mouse state
  private scopeDragging = false;
  private scopePointerId: number | null = null;
  private scopeLastPt = { x: 0, y: 0 };
  private scopeDragDist = 0;

  private frameEl: HTMLElement;
  private cameraDirector: CameraDirector;
  private getPhase: () => GamePhase;

  constructor(
    frameEl: HTMLElement,
    cameraDirector: CameraDirector,
    getPhase: () => GamePhase
  ) {
    this.frameEl = frameEl;
    this.cameraDirector = cameraDirector;
    this.getPhase = getPhase;

    this.bindKeyboard();
    this.bindScopePointers();
  }

  public triggerDiveRoll(): void {
    this.pendingDiveRoll = true;
  }

  public triggerDeployDecoy(): void {
    this.pendingDecoy = true;
  }

  public triggerFire(): void {
    this.pendingFire = true;
  }

  public selectAmmo(ammo: AmmoType): void {
    this.pendingAmmoSwitch = ammo;
  }

  public consumeFireRequest(): boolean {
    const f = this.pendingFire;
    this.pendingFire = false;
    return f;
  }

  public consumeAmmoSwitch(): AmmoType | null {
    const a = this.pendingAmmoSwitch;
    this.pendingAmmoSwitch = null;
    return a;
  }

  public readHidingInput(): HidingInputSnapshot {
    let kbX = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kbX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kbX += 1;

    const moveX = this.joyActive ? this.joyNormX : kbX;

    let stanceRequest: 'STAND' | 'CROUCH' | 'PRONE' = 'STAND';
    if (this.joyActive) {
      if (this.joyNormY > 0.68) stanceRequest = 'PRONE';
      else if (this.joyNormY > 0.28) stanceRequest = 'CROUCH';
    } else {
      if (this.keys.has('KeyC') || this.keys.has('ControlLeft')) {
        stanceRequest = 'PRONE';
      } else if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) {
        stanceRequest = 'CROUCH';
      }
    }

    const consumeDiveRoll = this.pendingDiveRoll;
    this.pendingDiveRoll = false;

    const consumeDeployDecoy = this.pendingDecoy;
    this.pendingDecoy = false;

    return {
      moveX,
      stanceRequest,
      consumeDiveRoll,
      consumeDeployDecoy,
    };
  }

  public updateScopeKeyboardAim(dt: number): void {
    let ax = 0;
    let ay = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ax -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ax += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ay += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ay -= 1;
    if (ax !== 0 || ay !== 0) {
      this.cameraDirector.panScope(ax * 3.8 * dt, ay * 2.6 * dt);
    }
  }

  /**
   * Binds the translucent virtual joystick pad element when Hiding HUD mounts.
   */
  public bindJoystickElement(padEl: HTMLElement, knobEl: HTMLElement): void {
    const maxRadius = 46;

    const updateKnob = (clientX: number, clientY: number) => {
      const dx = clientX - this.joyOrigin.x;
      const dy = clientY - this.joyOrigin.y;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(maxRadius, dist);
      const angle = Math.atan2(dy, dx);
      const kx = Math.cos(angle) * clamped;
      const ky = Math.sin(angle) * clamped;

      this.joyNormX = Number((kx / maxRadius).toFixed(3));
      this.joyNormY = Number((ky / maxRadius).toFixed(3));
      knobEl.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`;
    };

    padEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      padEl.setPointerCapture(e.pointerId);
      const rect = padEl.getBoundingClientRect();
      this.joyActive = true;
      this.joyPointerId = e.pointerId;
      this.joyOrigin = {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
      updateKnob(e.clientX, e.clientY);
    });

    padEl.addEventListener('pointermove', (e) => {
      if (!this.joyActive || e.pointerId !== this.joyPointerId) return;
      updateKnob(e.clientX, e.clientY);
    });

    const release = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointerId) return;
      this.joyActive = false;
      this.joyPointerId = null;
      this.joyNormX = 0;
      this.joyNormY = 0;
      knobEl.style.transform = 'translate(-50%, -50%)';
    };

    padEl.addEventListener('pointerup', release);
    padEl.addEventListener('pointercancel', release);
  }

  private bindKeyboard(): void {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      const phase = this.getPhase();

      if (phase === 'PLAYER_HIDING') {
        if (e.code === 'Space') {
          e.preventDefault();
          this.pendingDiveRoll = true;
        } else if (e.code === 'KeyE') {
          e.preventDefault();
          this.pendingDecoy = true;
        }
      } else if (phase === 'PLAYER_SHOOTING') {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          this.pendingFire = true;
        } else if (e.code === 'Digit1') {
          this.pendingAmmoSwitch = 'STANDARD';
        } else if (e.code === 'Digit2') {
          this.pendingAmmoSwitch = 'ARMOR_PIERCING';
        } else if (e.code === 'Digit3') {
          this.pendingAmmoSwitch = 'BUNKER_BUSTER';
        } else if (e.code === 'Digit4') {
          this.pendingAmmoSwitch = 'SCATTER_SHOT';
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
  }

  private bindScopePointers(): void {
    this.frameEl.addEventListener('pointerdown', (e) => {
      if (this.getPhase() !== 'PLAYER_SHOOTING') return;
      const target = e.target as HTMLElement;
      if (target.closest('button') || target.closest('.hud-interactive')) return;

      this.scopeDragging = true;
      this.scopePointerId = e.pointerId;
      this.scopeLastPt = { x: e.clientX, y: e.clientY };
      this.scopeDragDist = 0;
    });

    window.addEventListener('pointermove', (e) => {
      if (this.getPhase() !== 'PLAYER_SHOOTING') return;

      if (this.scopeDragging && e.pointerId === this.scopePointerId) {
        const dx = e.clientX - this.scopeLastPt.x;
        const dy = e.clientY - this.scopeLastPt.y;
        this.scopeLastPt = { x: e.clientX, y: e.clientY };
        this.scopeDragDist += Math.hypot(dx, dy);

        const rect = this.frameEl.getBoundingClientRect();
        const sensX = 8.4 / Math.max(260, rect.width);
        const sensY = 4.6 / Math.max(400, rect.height);
        this.cameraDirector.panScope(dx * sensX, -dy * sensY);
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (!this.scopeDragging || e.pointerId !== this.scopePointerId) return;
      this.scopeDragging = false;
      this.scopePointerId = null;

      // On desktop mouse, a quick click (without dragging) on the scope fires cleanly!
      if (e.pointerType === 'mouse' && this.scopeDragDist < 7 && this.getPhase() === 'PLAYER_SHOOTING') {
        this.pendingFire = true;
      }
    });
  }
}
