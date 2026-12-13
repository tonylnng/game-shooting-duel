import * as THREE from 'three';
import { ENEMY_WALL_Z, PLAYER_FIGHTER_Z, PLAYER_WALL_Z } from '../core/coverSystem';
import { GamePhase, Vec3 } from '../core/types';

/**
 * Computes vertical FOV (degrees) required so horizontal FOV is AT LEAST `minHorizDeg`
 * even on ultra-tall 19.5:9 or 20:9 smartphone screens (`aspect ~ 0.45`).
 */
export function computeAdaptiveVerticalFov(
  minHorizDeg: number,
  aspect: number,
  minVertDeg: number
): number {
  const safeAspect = Math.max(0.36, aspect);
  const hRad = THREE.MathUtils.degToRad(minHorizDeg);
  const vRad = 2 * Math.atan(Math.tan(hRad / 2) / safeAspect);
  const vDeg = THREE.MathUtils.radToDeg(vRad);
  return Math.max(minVertDeg, Math.min(88, vDeg));
}

export class CameraDirector {
  public readonly camera: THREE.PerspectiveCamera;
  private aspect = 9 / 16;

  private targetPos = new THREE.Vector3(0, 1.8, 19.5);
  private targetLook = new THREE.Vector3(0, 1.15, 14.7);
  private currentLook = new THREE.Vector3(0, 1.15, 14.7);
  private targetFov = 42;

  // Sniper Scope Aim State (desired vs smoothed world coordinates on Enemy Wall Z plane)
  public scopeDesiredX = 0;
  public scopeDesiredY = 1.18;
  public scopeBaseX = 0;
  public scopeBaseY = 1.18;

  private swayOffsetX = 0;
  private swayOffsetY = 0;
  private recoilKickY = 0;
  private shakeTime = 0;
  private shakeIntensity = 0;

  // Impact Cam Focus
  private impactFocus = new THREE.Vector3(0, 1.0, -14.7);
  private impactSide: 'PLAYER' | 'ENEMY' = 'ENEMY';

  constructor(aspect = 9 / 16) {
    this.aspect = aspect;
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 150);
    this.camera.position.copy(this.targetPos);
    this.camera.lookAt(this.currentLook);
  }

  public setAspect(aspect: number): void {
    this.aspect = aspect;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  public resetScopeAim(): void {
    this.scopeDesiredX = 0;
    this.scopeDesiredY = 1.18;
    this.scopeBaseX = 0;
    this.scopeBaseY = 1.18;
    this.recoilKickY = 0;
  }

  public panScope(deltaX: number, deltaY: number): void {
    this.scopeDesiredX = Math.max(-6.1, Math.min(6.1, this.scopeDesiredX + deltaX));
    this.scopeDesiredY = Math.max(0.1, Math.min(2.65, this.scopeDesiredY + deltaY));
  }

  public triggerRecoil(): void {
    this.recoilKickY = 0.28;
  }

  public triggerShake(intensity = 0.22, duration = 0.32): void {
    this.shakeIntensity = intensity;
    this.shakeTime = duration;
  }

  public setImpactTarget(focus: Vec3, victimSide: 'PLAYER' | 'ENEMY'): void {
    this.impactFocus.set(focus.x, Math.max(0.45, focus.y), focus.z);
    this.impactSide = victimSide;
  }

  public getTrueScopeAimPoint(): Vec3 {
    return {
      x: this.scopeBaseX + this.swayOffsetX,
      y: Math.max(0.06, this.scopeBaseY + this.swayOffsetY + this.recoilKickY),
      z: ENEMY_WALL_Z,
    };
  }

  public update(
    dt: number,
    nowSec: number,
    phase: GamePhase,
    playerX: number,
    brokenArmActive: boolean,
    swayReduction = 0
  ): void {
    this.recoilKickY = Math.max(0, this.recoilKickY - dt * 1.45);
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
    }

    if (phase === 'LOBBY' || phase === 'PACK_OPENING' || phase === 'VS_INTRO') {
      this.targetPos.set(playerX + 0.15, 1.32, PLAYER_FIGHTER_Z + 4.75);
      this.targetLook.set(playerX, 0.98, PLAYER_FIGHTER_Z);
      this.targetFov = computeAdaptiveVerticalFov(26, this.aspect, 40);
    } else if (phase === 'ENEMY_HIDING_COUNTDOWN') {
      // Wide overwatch across lagoon showing full width of enemy island
      this.targetPos.set(playerX * 0.25, 2.55, PLAYER_FIGHTER_Z + 5.6);
      this.targetLook.set(0, 1.15, -8.5);
      this.targetFov = computeAdaptiveVerticalFov(44, this.aspect, 46);
    } else if (phase === 'PLAYER_SHOOTING') {
      // Silky critically-damped scope aim tracking (eliminates touch micro-jitter!)
      const aimSmooth = 1 - Math.exp(-32 * dt);
      this.scopeBaseX += (this.scopeDesiredX - this.scopeBaseX) * aimSmooth;
      this.scopeBaseY += (this.scopeDesiredY - this.scopeBaseY) * aimSmooth;

      const baseAmp = brokenArmActive ? 0.26 * (1 - swayReduction) : 0.055 * (1 - swayReduction);
      const speed = brokenArmActive ? 3.2 : 1.75;
      this.swayOffsetX = Math.sin(nowSec * speed) * baseAmp;
      this.swayOffsetY = Math.sin(nowSec * speed * 1.85) * (baseAmp * 0.58);

      const aim = this.getTrueScopeAimPoint();
      this.targetPos.set(0, 1.52, PLAYER_WALL_Z - 1.2);
      this.targetLook.set(aim.x, aim.y, aim.z);
      // Guarantee at least 15.2 deg HORIZONTAL FOV inside the circular scope on all mobile screens (~7.1m width at target!)
      this.targetFov = computeAdaptiveVerticalFov(15.2, this.aspect, 19.5);

      this.camera.position.copy(this.targetPos);
      this.currentLook.copy(this.targetLook);
      this.camera.fov = this.targetFov;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.currentLook);
      return;
    } else if (phase === 'IMPACT_CAM') {
      const zOffset = this.impactSide === 'ENEMY' ? 4.8 : -4.8;
      this.targetPos.set(
        this.impactFocus.x + 1.9,
        this.impactFocus.y + 2.45,
        this.impactFocus.z + zOffset
      );
      this.targetLook.set(this.impactFocus.x, this.impactFocus.y * 0.65, this.impactFocus.z);
      this.targetFov = computeAdaptiveVerticalFov(28, this.aspect, 38);
    } else if (phase === 'TIME_TO_HIDE_COUNTDOWN' || phase === 'PLAYER_HIDING') {
      // Ultra-wide mobile-adaptive beach panorama:
      // Guarantees >= 53 deg HORIZONTAL FOV (~11.4m visible width at beach lane [-5.7, +5.7])
      // + smooth lateral follow when running to the extreme left/right edges!
      this.targetPos.set(playerX * 0.34, 4.75, PLAYER_FIGHTER_Z + 11.2);
      this.targetLook.set(playerX * 0.26, 1.0, PLAYER_FIGHTER_Z - 1.8);
      this.targetFov = computeAdaptiveVerticalFov(53, this.aspect, 54);
    } else if (phase === 'MATCH_RESULT') {
      this.targetPos.set(playerX, 1.42, PLAYER_FIGHTER_Z + 4.1);
      this.targetLook.set(playerX, 1.12, PLAYER_FIGHTER_Z);
      this.targetFov = computeAdaptiveVerticalFov(26, this.aspect, 39);
    }

    const posLerp = 1 - Math.exp(-(phase === 'IMPACT_CAM' ? 11 : 8.5) * dt);
    const lookLerp = 1 - Math.exp(-(phase === 'IMPACT_CAM' ? 13 : 10.5) * dt);
    this.camera.position.lerp(this.targetPos, posLerp);
    this.currentLook.lerp(this.targetLook, lookLerp);

    if (this.shakeTime > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
    }

    if (Math.abs(this.camera.fov - this.targetFov) > 0.05) {
      this.camera.fov += (this.targetFov - this.camera.fov) * (1 - Math.exp(-10 * dt));
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(this.currentLook);
  }
}
