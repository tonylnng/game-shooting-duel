import { AmmoType, GamePhase } from '../core/types';
import { CameraDirector } from '../scene/cameraDirector';

export interface HidingInputSnapshot {
  moveX: number; // -1..1
  stanceRequest: 'STAND' | 'CROUCH' | 'PRONE';
  consumeDiveRoll: boolean;
  consumeDeployDecoy: boolean;
}

export interface ScopeTouchStatus {
  isAiming: boolean;
  inCancelZone: boolean;
}

export class InputController {
  private keys = new Set<string>();

  // Touch-Anywhere Floating Virtual Joystick state (Hiding phase)
  public joyActive = false;
  public joyNormX = 0; // -1..1
  public joyNormY = 0; // -1..1 (positive = pulled down)
  public joyOriginFrame = { x: 0, y: 0 };
  public joyKnobOffset = { x: 0, y: 0 };
  private joyPointerId: number | null = null;
  private joyOriginClient = { x: 0, y: 0 };

  // One-shot action flags
  private pendingDiveRoll = false;
  private pendingDecoy = false;
  private pendingFire = false;
  private pendingFireCancelled = false;
  private pendingAmmoSwitch: AmmoType | null = null;

  // Press-Drag-to-Aim & Release-to-Fire state (Shooting phase)
  private scopeDragging = false;
  private scopePointerId: number | null = null;
  private scopeLastPt = { x: 0, y: 0 };
  private scopeInCancelZone = false;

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
    this.bindUnifiedFramePointers();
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

  public consumeFireCancelled(): boolean {
    const c = this.pendingFireCancelled;
    this.pendingFireCancelled = false;
    return c;
  }

  public consumeAmmoSwitch(): AmmoType | null {
    const a = this.pendingAmmoSwitch;
    this.pendingAmmoSwitch = null;
    return a;
  }

  public getScopeTouchStatus(): ScopeTouchStatus {
    return {
      isAiming: this.scopeDragging,
      inCancelZone: this.scopeDragging && this.scopeInCancelZone,
    };
  }

  public resetPhasePointers(): void {
    this.scopeDragging = false;
    this.scopePointerId = null;
    this.scopeInCancelZone = false;
    this.joyActive = false;
    this.joyPointerId = null;
    this.joyNormX = 0;
    this.joyNormY = 0;
    this.joyKnobOffset = { x: 0, y: 0 };
  }

  public readHidingInput(): HidingInputSnapshot {
    let kbX = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kbX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kbX += 1;

    const moveX = this.joyActive ? this.joyNormX : kbX;

    let stanceRequest: 'STAND' | 'CROUCH' | 'PRONE' = 'STAND';
    if (this.joyActive) {
      // Anti-accidental-crouch angle cone protection:
      // Thumb sweeping left/right naturally arcs slightly downward — only enter CROUCH or PRONE
      // when pulling decisively downward rather than sweeping horizontally!
      const absX = Math.abs(this.joyNormX);
      if (this.joyNormY > 0.76 && this.joyNormY > absX * 1.25) {
        stanceRequest = 'PRONE';
      } else if (this.joyNormY > 0.46 && this.joyNormY > absX * 0.88) {
        stanceRequest = 'CROUCH';
      }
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
      this.cameraDirector.panScope(ax * 4.4 * dt, ay * 3.0 * dt);
    }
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

  /**
   * Unified Touch-Anywhere Pointer Handler for BOTH Phases:
   * - PLAYER_SHOOTING: Press anywhere -> drag smoothly to aim -> release finger to FIRE!
   *   (Sliding finger into bottom 58px cancel strip before releasing cancels the shot.)
   * - PLAYER_HIDING / TIME_TO_HIDE_COUNTDOWN: Press anywhere -> dynamic floating joystick
   *   with follow-thumb origin for zero-lag direction reversals!
   */
  private bindUnifiedFramePointers(): void {
    const maxJoyRadius = 42;
    const fullSpeedHorizPx = 30; // Reach 100% horizontal sprint speed with just 30px thumb movement!

    const isCancelStripY = (clientY: number): boolean => {
      const rect = this.frameEl.getBoundingClientRect();
      return rect.bottom - clientY <= 56;
    };

    const updateFloatingJoystick = (clientX: number, clientY: number) => {
      let dx = clientX - this.joyOriginClient.x;
      let dy = clientY - this.joyOriginClient.y;
      const dist = Math.hypot(dx, dy);

      // Dynamic follow-thumb origin: if thumb drags past maxJoyRadius, drag the origin along
      // so reversing direction left <-> right is 100% instantaneous!
      if (dist > maxJoyRadius) {
        const excess = dist - maxJoyRadius;
        const ux = dx / dist;
        const uy = dy / dist;
        this.joyOriginClient.x += ux * excess;
        this.joyOriginClient.y += uy * excess;
        dx = clientX - this.joyOriginClient.x;
        dy = clientY - this.joyOriginClient.y;
      }

      const rect = this.frameEl.getBoundingClientRect();
      this.joyOriginFrame = {
        x: this.joyOriginClient.x - rect.left,
        y: this.joyOriginClient.y - rect.top,
      };
      this.joyKnobOffset = { x: dx, y: dy };

      // Decouple horizontal speed from minor vertical thumb drift so horizontal sprints stay 100% full speed!
      const rawX = Math.max(-1, Math.min(1, dx / fullSpeedHorizPx));
      const deadzoneX = Math.abs(rawX) < 0.08 ? 0 : rawX;
      this.joyNormX = Number(deadzoneX.toFixed(3));
      this.joyNormY = Number(Math.max(-1, Math.min(1, dy / maxJoyRadius)).toFixed(3));
    };

    this.frameEl.addEventListener('pointerdown', (e) => {
      const target = e.target as HTMLElement;
      if (target.closest('button') || target.closest('.hud-interactive')) return;

      const phase = this.getPhase();

      if (phase === 'PLAYER_SHOOTING' && !this.scopeDragging) {
        this.frameEl.setPointerCapture(e.pointerId);
        this.scopeDragging = true;
        this.scopePointerId = e.pointerId;
        this.scopeLastPt = { x: e.clientX, y: e.clientY };
        this.scopeInCancelZone = false;
      } else if (
        (phase === 'PLAYER_HIDING' || phase === 'TIME_TO_HIDE_COUNTDOWN') &&
        !this.joyActive
      ) {
        this.frameEl.setPointerCapture(e.pointerId);
        this.joyActive = true;
        this.joyPointerId = e.pointerId;
        this.joyOriginClient = { x: e.clientX, y: e.clientY };
        updateFloatingJoystick(e.clientX, e.clientY);
      }
    });

    this.frameEl.addEventListener('pointermove', (e) => {
      const phase = this.getPhase();

      if (this.scopeDragging && e.pointerId === this.scopePointerId) {
        if (phase !== 'PLAYER_SHOOTING') {
          this.scopeDragging = false;
          this.scopePointerId = null;
          return;
        }
        const dx = e.clientX - this.scopeLastPt.x;
        const dy = e.clientY - this.scopeLastPt.y;
        this.scopeLastPt = { x: e.clientX, y: e.clientY };

        const rect = this.frameEl.getBoundingClientRect();
        // Responsive 1-thumb sweep sensitivity across wide [-6.1, +6.1] island width
        const sensX = 11.8 / Math.max(260, rect.width);
        const sensY = 6.4 / Math.max(400, rect.height);
        this.cameraDirector.panScope(dx * sensX, -dy * sensY);
        this.scopeInCancelZone = isCancelStripY(e.clientY);
      } else if (this.joyActive && e.pointerId === this.joyPointerId) {
        if (phase !== 'PLAYER_HIDING' && phase !== 'TIME_TO_HIDE_COUNTDOWN') {
          this.joyActive = false;
          this.joyPointerId = null;
          return;
        }
        updateFloatingJoystick(e.clientX, e.clientY);
      }
    });

    const handleRelease = (e: PointerEvent, cancelledBySystem: boolean) => {
      if (this.scopeDragging && e.pointerId === this.scopePointerId) {
        const shouldCancel = cancelledBySystem || isCancelStripY(e.clientY) || this.scopeInCancelZone;
        this.scopeDragging = false;
        this.scopePointerId = null;
        this.scopeInCancelZone = false;

        if (this.getPhase() === 'PLAYER_SHOOTING') {
          if (shouldCancel) {
            this.pendingFireCancelled = true;
          } else {
            // Release finger -> FIRE IMMEDIATELY!
            this.pendingFire = true;
          }
        }
      } else if (this.joyActive && e.pointerId === this.joyPointerId) {
        this.joyActive = false;
        this.joyPointerId = null;
        this.joyNormX = 0;
        this.joyNormY = 0;
        this.joyKnobOffset = { x: 0, y: 0 };
      }
    };

    this.frameEl.addEventListener('pointerup', (e) => handleRelease(e, false));
    this.frameEl.addEventListener('pointercancel', (e) => handleRelease(e, true));
  }
}
