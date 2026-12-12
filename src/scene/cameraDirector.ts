import * as THREE from 'three';
import { ENEMY_WALL_Z, PLAYER_FIGHTER_Z, PLAYER_WALL_Z } from '../core/coverSystem';
import { GamePhase, Vec3 } from '../core/types';

export class CameraDirector {
  public readonly camera: THREE.PerspectiveCamera;

  private targetPos = new THREE.Vector3(0, 1.8, 19.5);
  private targetLook = new THREE.Vector3(0, 1.15, 15.2);
  private currentLook = new THREE.Vector3(0, 1.15, 15.2);
  private targetFov = 42;

  // Sniper Scope Aim State (world coordinates on Enemy Wall Z plane)
  public scopeBaseX = 0;
  public scopeBaseY = 1.18;
  private swayOffsetX = 0;
  private swayOffsetY = 0;
  private recoilKickY = 0;
  private shakeTime = 0;
  private shakeIntensity = 0;

  // Impact Cam Focus
  private impactFocus = new THREE.Vector3(0, 1.0, -15.2);
  private impactSide: 'PLAYER' | 'ENEMY' = 'ENEMY';

  constructor(aspect = 9 / 16) {
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 140);
    this.camera.position.copy(this.targetPos);
    this.camera.lookAt(this.currentLook);
  }

  public setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  public resetScopeAim(): void {
    this.scopeBaseX = 0;
    this.scopeBaseY = 1.18;
    this.recoilKickY = 0;
  }

  public panScope(deltaX: number, deltaY: number): void {
    this.scopeBaseX = Math.max(-5.2, Math.min(5.2, this.scopeBaseX + deltaX));
    this.scopeBaseY = Math.max(0.12, Math.min(2.45, this.scopeBaseY + deltaY));
  }

  public setScopeNormalized(nx: number, ny: number): void {
    this.scopeBaseX = Math.max(-5.2, Math.min(5.2, nx * 5.0));
    this.scopeBaseY = Math.max(0.12, Math.min(2.45, 1.2 + ny * 1.25));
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
      // Hero 3/4 character showcase matching 00:04 of the video
      this.targetPos.set(playerX + 0.15, 1.32, PLAYER_FIGHTER_Z + 4.65);
      this.targetLook.set(playerX, 0.98, PLAYER_FIGHTER_Z);
      this.targetFov = 40;
    } else if (phase === 'ENEMY_HIDING_COUNTDOWN') {
      // Behind-player overwatch looking across lagoon toward enemy cover walls (00:29)
      this.targetPos.set(playerX * 0.35, 2.35, PLAYER_FIGHTER_Z + 4.6);
      this.targetLook.set(0, 1.15, -8.5);
      this.targetFov = 45;
    } else if (phase === 'PLAYER_SHOOTING') {
      // Zoomed Sniper Scope Optics positioned just ahead of player's cover wall so own wall never clips!
      const baseAmp = brokenArmActive ? 0.26 * (1 - swayReduction) : 0.065 * (1 - swayReduction);
      const speed = brokenArmActive ? 3.2 : 1.75;
      this.swayOffsetX = Math.sin(nowSec * speed) * baseAmp;
      this.swayOffsetY = Math.sin(nowSec * speed * 1.85) * (baseAmp * 0.58);

      const aim = this.getTrueScopeAimPoint();
      this.targetPos.set(0, 1.52, PLAYER_WALL_Z - 1.2);
      this.targetLook.set(aim.x, aim.y, aim.z);
      this.targetFov = 15.2;

      // Instant optical cut into sniper scope so camera never passes through player's own cover wall!
      this.camera.position.copy(this.targetPos);
      this.currentLook.copy(this.targetLook);
      this.camera.fov = this.targetFov;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.currentLook);
      return;
    } else if (phase === 'IMPACT_CAM') {
      // Slow-mo dramatic 3/4 overhead impact cam matching 01:05 and 01:15 of the video
      const zOffset = this.impactSide === 'ENEMY' ? 4.4 : -4.4;
      this.targetPos.set(
        this.impactFocus.x + 1.85,
        this.impactFocus.y + 2.35,
        this.impactFocus.z + zOffset
      );
      this.targetLook.set(this.impactFocus.x, this.impactFocus.y * 0.65, this.impactFocus.z);
      this.targetFov = 36;
    } else if (phase === 'TIME_TO_HIDE_COUNTDOWN' || phase === 'PLAYER_HIDING') {
      // Wide tactical beach view framing both full cover walls, outer lanes, pickups, and incoming laser
      this.targetPos.set(playerX * 0.28, 4.15, PLAYER_FIGHTER_Z + 8.8);
      this.targetLook.set(playerX * 0.18, 1.05, PLAYER_FIGHTER_Z - 2.4);
      this.targetFov = 50;
    } else if (phase === 'MATCH_RESULT') {
      // Celebration hero cam matching 03:11 of the video
      this.targetPos.set(playerX, 1.42, PLAYER_FIGHTER_Z + 3.9);
      this.targetLook.set(playerX, 1.12, PLAYER_FIGHTER_Z);
      this.targetFov = 38;
    }

    const lerpRate = phase === 'IMPACT_CAM' ? 9.5 : 6.8;
    this.camera.position.lerp(this.targetPos, Math.min(1, dt * lerpRate));
    this.currentLook.lerp(this.targetLook, Math.min(1, dt * (lerpRate + 2)));

    if (this.shakeTime > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
    }

    if (Math.abs(this.camera.fov - this.targetFov) > 0.05) {
      this.camera.fov += (this.targetFov - this.camera.fov) * Math.min(1, dt * 8.5);
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(this.currentLook);
  }
}
