import * as THREE from 'three';
import { FighterState, HeroGender, HitZone } from '../core/types';

export type CharacterAnimMode =
  | 'LOBBY'
  | 'OVERWATCH'
  | 'COMBAT'
  | 'RAGDOLL'
  | 'VICTORY';

let sharedToonRamp: THREE.DataTexture | null = null;

function getAnimeToonRamp(): THREE.DataTexture {
  if (sharedToonRamp) return sharedToonRamp;
  const data = new Uint8Array([
    130, 130, 146, 255,
    185, 185, 198, 255,
    238, 238, 245, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  sharedToonRamp = tex;
  return tex;
}

function addInkOutline(
  mesh: THREE.Mesh,
  scaleFactor = 1.05,
  outlineColor = '#141724'
): THREE.Mesh {
  const outlineMat = new THREE.MeshBasicMaterial({
    color: outlineColor,
    side: THREE.BackSide,
  });
  const outline = new THREE.Mesh(mesh.geometry, outlineMat);
  outline.scale.setScalar(scaleFactor);
  mesh.add(outline);
  return outline;
}

/**
 * Sculpts a delicate anime head geometry with a tapered V-jawline and chin instead of a round ball!
 */
function createSculptedAnimeHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.195, 28, 22);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    if (y < 0) {
      // Taper lower jaw & chin smoothly into an appealing anime face shape
      const t = Math.min(1, -y / 0.195);
      const jawTaperZ = 1 - 0.28 * Math.pow(t, 1.35); // Note: before -90deg Y rot, Z is width!
      const jawTaperX = 1 - 0.16 * Math.pow(t, 1.4);
      z *= jawTaperZ;
      x *= jawTaperX;
      y *= 1.05; // Slightly elongate chin gracefully
    } else {
      z *= 0.96;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Renders large, expressive anime eyes, lush lashes, rosy blush, and a charismatic smile onto a 512x512 texture.
 */
function createAnimeFaceTexture(eyeHex: string, gender: HeroGender): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Smooth porcelain-peach anime skin
  ctx.fillStyle = '#ffe4cf';
  ctx.fillRect(0, 0, 512, 512);

  const skinGrad = ctx.createLinearGradient(0, 140, 0, 420);
  skinGrad.addColorStop(0, 'rgba(255, 214, 188, 0.25)');
  skinGrad.addColorStop(0.55, 'rgba(255, 232, 214, 0)');
  skinGrad.addColorStop(1, 'rgba(235, 172, 148, 0.32)');
  ctx.fillStyle = skinGrad;
  ctx.fillRect(0, 0, 512, 512);

  const cx = 256;
  const eyeY = gender === 'FEMALE' ? 270 : 266;
  const eyeOffsetX = 33;
  const eyeW = gender === 'FEMALE' ? 28 : 26;
  const eyeH = gender === 'FEMALE' ? 38 : 28;

  // Warm anime cheek blush + cute diagonal blush lines
  ctx.fillStyle = gender === 'FEMALE' ? 'rgba(255, 112, 142, 0.42)' : 'rgba(244, 132, 122, 0.22)';
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + dir * 43, eyeY + 30, 15, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Large Sparkling Anime Eyes
  for (const dir of [-1, 1]) {
    const ex = cx + dir * eyeOffsetX;

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, eyeW * 0.54, eyeH * 0.54, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.clip();

    // Multi-tone jewel iris
    const irisGrad = ctx.createLinearGradient(ex, eyeY - eyeH * 0.48, ex, eyeY + eyeH * 0.48);
    irisGrad.addColorStop(0, '#0f172a');
    irisGrad.addColorStop(0.35, eyeHex);
    irisGrad.addColorStop(0.82, eyeHex);
    irisGrad.addColorStop(1, '#bae6fd');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(ex, eyeY + 1.5, eyeW * 0.44, eyeH * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing lower iris crescent
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY + eyeH * 0.26, eyeW * 0.28, eyeH * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Deep pupil
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY + 1, eyeW * 0.2, eyeH * 0.23, 0, 0, Math.PI * 2);
    ctx.fill();

    // Big glossy anime catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 4.5, eyeY - 6, gender === 'FEMALE' ? 5.6 : 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(ex + 4.5, eyeY + 6.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Crisp thick upper anime eyelash arch
    ctx.strokeStyle = '#18121e';
    ctx.lineWidth = gender === 'FEMALE' ? 5.2 : 4.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(ex, eyeY + 3, eyeW * 0.55, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();

    if (gender === 'FEMALE') {
      // Glamorous outer winged lash
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(ex + dir * (eyeW * 0.5), eyeY - 6);
      ctx.lineTo(ex + dir * (eyeW * 0.72), eyeY - 13);
      ctx.stroke();
    }

    // Subtle lower lash hint
    ctx.strokeStyle = 'rgba(40, 26, 34, 0.55)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(ex, eyeY - 2, eyeW * 0.5, Math.PI * 0.22, Math.PI * 0.78);
    ctx.stroke();

    // Expressive anime eyebrows
    ctx.strokeStyle = '#3a261e';
    ctx.lineWidth = gender === 'FEMALE' ? 3.0 : 4.0;
    ctx.beginPath();
    if (gender === 'FEMALE') {
      ctx.moveTo(ex - dir * 11, eyeY - eyeH * 0.72);
      ctx.quadraticCurveTo(ex, eyeY - eyeH * 0.9, ex + dir * 14, eyeY - eyeH * 0.68);
    } else {
      ctx.moveTo(ex - dir * 11, eyeY - eyeH * 0.68);
      ctx.lineTo(ex + dir * 14, eyeY - eyeH * 0.9);
    }
    ctx.stroke();
  }

  // Delicate anime nose dot
  ctx.fillStyle = 'rgba(190, 118, 96, 0.8)';
  ctx.beginPath();
  ctx.arc(cx, eyeY + 25, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Warm, appealing anime smile (with cute open/tinted lip accent for NOVA, cool smirk for KAI)
  if (gender === 'FEMALE') {
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.arc(cx, eyeY + 42, 8.5, 0.08 * Math.PI, 0.92 * Math.PI);
    ctx.fill();

    ctx.strokeStyle = '#6b2832';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, eyeY + 41, 9.2, 0.08 * Math.PI, 0.92 * Math.PI);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#6b2e2a';
    ctx.lineWidth = 3.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 11, eyeY + 43);
    ctx.quadraticCurveTo(cx + 2, eyeY + 49, cx + 14, eyeY + 39);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export class CharacterRig {
  public readonly root = new THREE.Group();

  private hips = new THREE.Group();
  private torso = new THREE.Group();
  private headGroup = new THREE.Group();
  private hairRoot = new THREE.Group();
  private ponytailPivot: THREE.Group | null = null;
  private hatGroup = new THREE.Group();

  // 2-Joint Articulated Arms (Shoulder + Elbow) for natural anime poses!
  private leftShoulder = new THREE.Group();
  private leftElbow = new THREE.Group();
  private rightShoulder = new THREE.Group();
  private rightElbow = new THREE.Group();

  private leftLeg = new THREE.Group();
  private rightLeg = new THREE.Group();
  private rifleGroup = new THREE.Group();
  private skirtMesh!: THREE.Mesh;

  private headMesh!: THREE.Mesh;
  private topMat: THREE.MeshToonMaterial;
  private pantsMat: THREE.MeshToonMaterial;
  private shoesMat: THREE.MeshToonMaterial;
  private hairMat: THREE.MeshToonMaterial;
  private accentMat: THREE.MeshToonMaterial;
  private skinMat: THREE.MeshToonMaterial;
  private rifleMat: THREE.MeshStandardMaterial;

  private lastSignature = '';
  private currentGender: HeroGender = 'FEMALE';

  private prevX = 0;
  private walkCycle = 0;
  private ragdollVel = { x: 0, y: 0, z: 0, spin: 0 };
  private ragdollActive = false;

  constructor() {
    const ramp = getAnimeToonRamp();

    this.skinMat = new THREE.MeshToonMaterial({ color: '#ffe4cf', gradientMap: ramp });
    this.topMat = new THREE.MeshToonMaterial({ color: '#facc15', gradientMap: ramp });
    this.pantsMat = new THREE.MeshToonMaterial({ color: '#1e293b', gradientMap: ramp });
    this.shoesMat = new THREE.MeshToonMaterial({ color: '#18181b', gradientMap: ramp });
    this.hairMat = new THREE.MeshToonMaterial({ color: '#fcd34d', gradientMap: ramp });
    this.accentMat = new THREE.MeshToonMaterial({ color: '#18181b', gradientMap: ramp });
    this.rifleMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.28,
      metalness: 0.72,
    });

    this.buildBodySkeleton();
    this.rebuildHairStyle('FEMALE');
  }

  private buildBodySkeleton(): void {
    this.root.add(this.hips);
    this.hips.position.y = 0.88;

    // Pelvis
    const pelvis = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.15, 0.18, 14),
      this.pantsMat
    );
    pelvis.scale.set(1.12, 1, 0.84);
    pelvis.castShadow = true;
    addInkOutline(pelvis, 1.05);
    this.hips.add(pelvis);

    // Stylish flared anime tactical skirt-shorts / coat-hem for NOVA
    this.skirtMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.215, 0.21, 16),
      this.pantsMat
    );
    this.skirtMesh.position.y = -0.04;
    this.skirtMesh.scale.set(1.1, 1, 0.88);
    addInkOutline(this.skirtMesh, 1.045);
    this.hips.add(this.skirtMesh);

    // Tactical Belt + Gold Diamond Buckle + Hip Pouch
    const belt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.15, 0.055, 14),
      this.accentMat
    );
    belt.position.y = 0.08;
    belt.scale.set(1.14, 1, 0.88);
    this.hips.add(belt);

    const buckle = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.065, 0.04),
      new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.85, roughness: 0.2 })
    );
    buckle.position.set(0, 0.08, 0.14);
    buckle.rotation.z = Math.PI / 4;
    this.hips.add(buckle);

    // Torso & True Open-Front Tactical Anime Jacket
    this.torso.position.y = 0.09;
    this.hips.add(this.torso);

    // Sleek dark inner tactical top + skin V-collarbone accent
    const innerTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.152, 0.122, 0.45, 14),
      this.accentMat
    );
    innerTop.position.y = 0.24;
    innerTop.scale.set(1.1, 1, 0.82);
    innerTop.castShadow = true;
    this.torso.add(innerTop);

    const vNeckSkin = new THREE.Mesh(
      new THREE.ConeGeometry(0.065, 0.14, 4),
      this.skinMat
    );
    vNeckSkin.rotation.x = Math.PI;
    vNeckSkin.rotation.y = Math.PI / 4;
    vNeckSkin.scale.set(1, 1, 0.4);
    vNeckSkin.position.set(0, 0.42, 0.115);
    this.torso.add(vNeckSkin);

    // Open-Front Jacket Shell: in Three.js CylinderGeometry, theta=0 faces +Z (front!),
    // so starting at thetaStart=0.45 leaves a clean open V-gap right down the front chest!
    const jacketShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.178, 0.152, 0.42, 16, 1, false, 0.46, Math.PI * 2 - 0.92),
      this.topMat
    );
    jacketShell.position.y = 0.26;
    jacketShell.scale.set(1.12, 1, 0.86);
    jacketShell.castShadow = true;
    addInkOutline(jacketShell, 1.05);
    this.torso.add(jacketShell);

    // Angled Stylish Jacket Lapels framing the chest
    for (const dir of [-1, 1]) {
      const lapel = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.26, 0.03),
        this.topMat
      );
      lapel.position.set(dir * 0.088, 0.34, 0.135);
      lapel.rotation.z = -dir * 0.16;
      lapel.rotation.y = dir * 0.25;
      addInkOutline(lapel, 1.07);
      this.torso.add(lapel);
    }

    // Popped Back & Side Jacket Collar (open in front so neck & chin look slender and graceful!)
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.135, 0.125, 0.1, 14, 1, true, 0.72, Math.PI * 2 - 1.44),
      this.topMat
    );
    collar.position.y = 0.49;
    addInkOutline(collar, 1.055);
    this.torso.add(collar);

    // Slender neck + dark choker band
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.058, 0.14, 10),
      this.skinMat
    );
    neck.position.y = 0.52;
    this.torso.add(neck);

    const choker = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.057, 0.026, 10),
      this.accentMat
    );
    choker.position.y = 0.51;
    this.torso.add(choker);

    // Sculpted V-Chin Anime Head
    this.headGroup.position.y = 0.58;
    this.torso.add(this.headGroup);

    const headGeo = createSculptedAnimeHeadGeometry();
    const initialFaceTex = createAnimeFaceTexture('#2563eb', 'FEMALE');
    const faceMat = new THREE.MeshToonMaterial({
      map: initialFaceTex,
      gradientMap: getAnimeToonRamp(),
    });
    this.headMesh = new THREE.Mesh(headGeo, faceMat);
    this.headMesh.position.y = 0.16;
    // Rotate -90 deg around Y so UV u=0.5 faces dead-ahead (+Z)!
    this.headMesh.rotation.y = -Math.PI / 2;
    this.headMesh.castShadow = true;
    addInkOutline(this.headMesh, 1.045);
    this.headGroup.add(this.headMesh);

    for (const dir of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), this.skinMat);
      ear.position.set(dir * 0.18, 0.15, -0.01);
      ear.scale.set(0.55, 1.15, 0.8);
      this.headGroup.add(ear);
    }

    this.headGroup.add(this.hairRoot);
    this.headGroup.add(this.hatGroup);

    // 2-Joint Articulated Left & Right Arms
    this.leftShoulder.position.set(-0.215, 0.43, 0);
    this.torso.add(this.leftShoulder);
    this.buildArticulatedArm(this.leftShoulder, this.leftElbow);

    this.rightShoulder.position.set(0.215, 0.43, 0);
    this.torso.add(this.rightShoulder);
    this.buildArticulatedArm(this.rightShoulder, this.rightElbow);

    // Attach Stylized Anime Sniper Rifle to Right Hand (below Right Elbow)
    this.buildStylizedSniperRifle();
    this.rifleGroup.position.set(0.0, -0.22, 0.05);
    this.rightElbow.add(this.rifleGroup);

    // Articulated Legs & Sleek High-Top Boots
    this.leftLeg.position.set(-0.098, -0.06, 0);
    this.hips.add(this.leftLeg);
    this.buildStylizedLeg(this.leftLeg);

    this.rightLeg.position.set(0.098, -0.06, 0);
    this.hips.add(this.rightLeg);
    this.buildStylizedLeg(this.rightLeg);
  }

  private buildArticulatedArm(shoulderGroup: THREE.Group, elbowGroup: THREE.Group): void {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), this.topMat);
    addInkOutline(puff, 1.07);
    shoulderGroup.add(puff);

    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.054, 0.048, 0.21, 10),
      this.topMat
    );
    upperArm.position.y = -0.105;
    upperArm.castShadow = true;
    addInkOutline(upperArm, 1.06);
    shoulderGroup.add(upperArm);

    elbowGroup.position.set(0, -0.21, 0);
    shoulderGroup.add(elbowGroup);

    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), this.topMat);
    elbowGroup.add(elbowJoint);

    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.04, 0.2, 10),
      this.topMat
    );
    forearm.position.y = -0.1;
    forearm.castShadow = true;
    addInkOutline(forearm, 1.06);
    elbowGroup.add(forearm);

    const cuff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.048, 0.045, 10),
      this.accentMat
    );
    cuff.position.y = -0.19;
    elbowGroup.add(cuff);

    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), this.accentMat);
    glove.position.y = -0.23;
    addInkOutline(glove, 1.08);
    elbowGroup.add(glove);
  }

  private buildStylizedLeg(legGroup: THREE.Group): void {
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.056, 0.58, 10),
      this.pantsMat
    );
    leg.position.y = -0.29;
    leg.castShadow = true;
    addInkOutline(leg, 1.06);
    legGroup.add(leg);

    const bootUpper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.066, 0.076, 0.2, 10),
      this.shoesMat
    );
    bootUpper.position.y = -0.66;
    addInkOutline(bootUpper, 1.065);
    legGroup.add(bootUpper);

    const bootGoldTrim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 0.028, 10),
      this.topMat
    );
    bootGoldTrim.position.y = -0.57;
    legGroup.add(bootGoldTrim);

    const bootFoot = new THREE.Mesh(
      new THREE.BoxGeometry(0.135, 0.11, 0.24),
      this.shoesMat
    );
    bootFoot.position.set(0, -0.75, 0.045);
    bootFoot.castShadow = true;
    addInkOutline(bootFoot, 1.06);
    legGroup.add(bootFoot);

    const sole = new THREE.Mesh(
      new THREE.BoxGeometry(0.145, 0.035, 0.255),
      new THREE.MeshToonMaterial({ color: '#f8fafc', gradientMap: getAnimeToonRamp() })
    );
    sole.position.set(0, -0.805, 0.045);
    legGroup.add(sole);
  }

  private buildStylizedSniperRifle(): void {
    const receiver = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.11, 0.46),
      this.rifleMat
    );
    receiver.position.z = 0.04;
    addInkOutline(receiver, 1.07);
    this.rifleGroup.add(receiver);

    const accentStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.066, 0.03, 0.32),
      this.topMat
    );
    accentStrip.position.set(0, 0.032, 0.08);
    this.rifleGroup.add(accentStrip);

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.022, 0.58, 10),
      this.rifleMat
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.03, 0.46);
    addInkOutline(barrel, 1.1);
    this.rifleGroup.add(barrel);

    const muzzleBrake = new THREE.Mesh(
      new THREE.BoxGeometry(0.044, 0.052, 0.085),
      this.accentMat
    );
    muzzleBrake.position.set(0, 0.03, 0.76);
    this.rifleGroup.add(muzzleBrake);

    const scopeTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.032, 0.22, 10),
      this.accentMat
    );
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.1, 0.14);
    addInkOutline(scopeTube, 1.08);
    this.rifleGroup.add(scopeTube);

    const scopeLens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.015, 10),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' })
    );
    scopeLens.rotation.x = Math.PI / 2;
    scopeLens.position.set(0, 0.1, 0.252);
    this.rifleGroup.add(scopeLens);
  }

  /**
   * Builds smooth anime bangs + side-swept visible High Ponytail ("NOVA") or sleek layered locks ("KAI").
   */
  private rebuildHairStyle(gender: HeroGender): void {
    this.currentGender = gender;
    this.ponytailPivot = null;
    if (this.skirtMesh) {
      this.skirtMesh.visible = gender === 'FEMALE';
    }

    while (this.hairRoot.children.length > 0) {
      this.hairRoot.remove(this.hairRoot.children[0]);
    }

    // Smooth voluminous anime hair dome
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.212, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62),
      this.hairMat
    );
    crown.position.set(0, 0.185, -0.02);
    crown.rotation.x = -0.26;
    addInkOutline(crown, 1.05);
    this.hairRoot.add(crown);

    // Smooth capsule/teardrop anime swept bangs (soft organic curves instead of sharp triangles!)
    const bangStrands =
      gender === 'FEMALE'
        ? [
            { x: -0.095, y: 0.275, z: 0.155, rz: 0.34, rx: 0.25, len: 0.15, r: 0.044 },
            { x: -0.015, y: 0.29, z: 0.168, rz: 0.18, rx: 0.22, len: 0.14, r: 0.042 },
            { x: 0.075, y: 0.28, z: 0.16, rz: -0.26, rx: 0.24, len: 0.15, r: 0.044 },
          ]
        : [
            { x: -0.1, y: 0.28, z: 0.16, rz: 0.28, rx: 0.3, len: 0.16, r: 0.046 },
            { x: 0.0, y: 0.29, z: 0.172, rz: 0.08, rx: 0.32, len: 0.165, r: 0.048 },
            { x: 0.095, y: 0.28, z: 0.16, rz: -0.28, rx: 0.3, len: 0.16, r: 0.046 },
          ];

    for (const s of bangStrands) {
      const strand = new THREE.Mesh(
        new THREE.CapsuleGeometry(s.r, s.len * 0.55, 6, 10),
        this.hairMat
      );
      strand.position.set(s.x, s.y, s.z);
      strand.rotation.set(s.rx, 0, s.rz);
      strand.scale.set(1.1, 1, 0.52);
      addInkOutline(strand, 1.06);
      this.hairRoot.add(strand);
    }

    // Framing cheek-side anime hair strands
    for (const dir of [-1, 1]) {
      const len = gender === 'FEMALE' ? 0.18 : 0.11;
      const sideStrand = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.036, len, 6, 10),
        this.hairMat
      );
      sideStrand.position.set(dir * 0.178, gender === 'FEMALE' ? 0.12 : 0.16, 0.075);
      sideStrand.rotation.z = -dir * 0.1;
      sideStrand.rotation.x = 0.12;
      sideStrand.scale.set(0.68, 1, 0.85);
      addInkOutline(sideStrand, 1.065);
      this.hairRoot.add(sideStrand);
    }

    if (gender === 'FEMALE') {
      // Side-swept voluminous high anime ponytail so its flowing golden silhouette is clearly visible from the front!
      const pivot = new THREE.Group();
      pivot.position.set(-0.08, 0.31, -0.14);
      pivot.rotation.z = 0.38;
      this.hairRoot.add(pivot);
      this.ponytailPivot = pivot;

      const ribbon = new THREE.Mesh(
        new THREE.TorusGeometry(0.048, 0.018, 8, 14),
        this.accentMat
      );
      ribbon.rotation.x = Math.PI * 0.4;
      pivot.add(ribbon);

      const tailMid = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.082, 0.22, 8, 12),
        this.hairMat
      );
      tailMid.position.set(-0.11, -0.06, -0.05);
      tailMid.rotation.z = 0.55;
      addInkOutline(tailMid, 1.055);
      pivot.add(tailMid);

      const tailEnd = new THREE.Mesh(
        new THREE.ConeGeometry(0.078, 0.28, 10),
        this.hairMat
      );
      tailEnd.position.set(-0.2, -0.24, -0.04);
      tailEnd.rotation.z = Math.PI - 0.25;
      addInkOutline(tailEnd, 1.06);
      pivot.add(tailEnd);
    } else {
      // Stylish tousled male anime hair tufts + cool cyber-visor headband on KAI!
      const tufts = [
        { x: -0.06, y: 0.36, z: -0.02, rz: 0.38, rx: -0.2 },
        { x: 0.07, y: 0.365, z: -0.01, rz: -0.35, rx: -0.18 },
        { x: 0, y: 0.34, z: -0.14, rz: 0, rx: -0.65 },
      ];
      for (const t of tufts) {
        const tuft = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.044, 0.11, 6, 10),
          this.hairMat
        );
        tuft.position.set(t.x, t.y, t.z);
        tuft.rotation.set(t.rx, 0, t.rz);
        addInkOutline(tuft, 1.06);
        this.hairRoot.add(tuft);
      }

      // Cool tactical forehead goggles on KAI by default!
      const goggles = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.062, 0.11),
        new THREE.MeshBasicMaterial({ color: '#38bdf8' })
      );
      goggles.position.set(0, 0.295, 0.145);
      goggles.rotation.x = -0.18;
      addInkOutline(goggles, 1.09);
      this.hairRoot.add(goggles);
    }
  }

  public applyAppearance(
    colors: FighterState['outfitColors'],
    weaponColorHex = '#334155',
    gender: HeroGender = 'FEMALE'
  ): void {
    this.topMat.color.set(colors.top);
    this.pantsMat.color.set(colors.pants);
    this.shoesMat.color.set(colors.shoes);
    this.hairMat.color.set(colors.hair);
    this.accentMat.color.set(colors.accent);
    this.rifleMat.color.set(weaponColorHex);

    if (gender !== this.currentGender) {
      this.rebuildHairStyle(gender);
    }
    if (this.skirtMesh) {
      this.skirtMesh.visible = gender === 'FEMALE';
    }

    const sig = `${gender}_${colors.eyeColor}`;
    if (sig !== this.lastSignature) {
      this.lastSignature = sig;
      const mat = this.headMesh.material as THREE.MeshToonMaterial;
      if (mat.map) mat.map.dispose();
      mat.map = createAnimeFaceTexture(colors.eyeColor || '#2563eb', gender);
      mat.needsUpdate = true;
    }

    while (this.hatGroup.children.length > 0) {
      this.hatGroup.remove(this.hatGroup.children[0]);
    }

    if (colors.hat === 'SAFARI') {
      const hatMat = new THREE.MeshToonMaterial({
        color: '#e5c07b',
        gradientMap: getAnimeToonRamp(),
      });
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.33, 0.028, 16), hatMat);
      brim.position.y = 0.31;
      addInkOutline(brim, 1.04);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 10), hatMat);
      dome.position.y = 0.34;
      dome.scale.y = 0.72;
      this.hatGroup.add(brim, dome);
    } else if (colors.hat === 'VISOR' && gender === 'FEMALE') {
      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.062, 0.11),
        new THREE.MeshBasicMaterial({ color: '#22d3ee' })
      );
      visor.position.set(0, 0.295, 0.145);
      visor.rotation.x = -0.18;
      addInkOutline(visor, 1.08);
      this.hatGroup.add(visor);
    }
  }

  public triggerRagdoll(hitZone: HitZone = 'TORSO', knockDirZ = 1): void {
    this.ragdollActive = true;
    const horizImpulse = (Math.random() - 0.5) * 2.2;
    this.ragdollVel = {
      x: horizImpulse,
      y: hitZone === 'HEAD' ? 3.2 : 2.3,
      z: knockDirZ * 2.1,
      spin: (horizImpulse >= 0 ? 1 : -1) * 5.2,
    };
  }

  public resetPose(): void {
    this.ragdollActive = false;
    this.root.rotation.set(0, 0, 0);
    this.hips.position.set(0, 0.88, 0);
    this.hips.rotation.set(0, 0, 0);
    this.torso.rotation.set(0, 0, 0);
    this.headGroup.rotation.set(0, 0, 0);
    this.leftShoulder.rotation.set(0, 0, 0);
    this.leftElbow.rotation.set(0, 0, 0);
    this.rightShoulder.rotation.set(0, 0, 0);
    this.rightElbow.rotation.set(0, 0, 0);
    this.leftLeg.rotation.set(0, 0, 0);
    this.rightLeg.rotation.set(0, 0, 0);
    this.rifleGroup.rotation.set(0, 0, 0);
  }

  public update(
    dt: number,
    nowSec: number,
    mode: CharacterAnimMode,
    fighter: FighterState
  ): void {
    if (mode === 'RAGDOLL' && this.ragdollActive) {
      this.root.position.x += this.ragdollVel.x * dt;
      this.root.position.z += this.ragdollVel.z * dt;
      this.hips.position.y = Math.max(0.22, this.hips.position.y + this.ragdollVel.y * dt);
      this.ragdollVel.y -= 9.4 * dt;

      if (this.hips.position.y <= 0.24) {
        this.ragdollVel.x *= 0.86;
        this.ragdollVel.z *= 0.86;
        this.ragdollVel.spin *= 0.82;
        this.hips.rotation.x = -Math.PI * 0.46;
      } else {
        this.hips.rotation.x -= 3.8 * dt;
        this.hips.rotation.z += this.ragdollVel.spin * dt;
      }
      this.leftShoulder.rotation.set(0, 0, -0.8);
      this.rightShoulder.rotation.set(0, 0, 0.8);
      this.leftElbow.rotation.set(0, 0, 0);
      this.rightElbow.rotation.set(0, 0, 0);
      this.leftLeg.rotation.z = -0.35;
      this.rightLeg.rotation.z = 0.35;
      return;
    }

    this.ragdollActive = false;
    this.root.position.set(fighter.x, 0, fighter.z);

    if (this.ponytailPivot) {
      this.ponytailPivot.rotation.z = 0.38 + Math.sin(nowSec * 2.6) * 0.08;
      this.ponytailPivot.rotation.x = Math.sin(nowSec * 1.9) * 0.06;
    }

    if (mode === 'LOBBY') {
      // Iconic anime hero pose:
      // - Left arm bent at the elbow with hand resting confidently on the hip!
      // - Right arm bent upward at the elbow resting the sniper rifle coolly over the right shoulder!
      const breath = Math.sin(nowSec * 2.3) * 0.013;
      this.root.rotation.set(0, -0.22, 0);
      this.hips.position.set(0, 0.88 + breath, 0);
      this.hips.rotation.set(0, 0, 0.05);
      this.torso.rotation.set(0, 0.08, -0.05);
      this.headGroup.rotation.set(0.03, 0.14 + Math.sin(nowSec * 1.4) * 0.04, 0.03);

      // Left arm: shoulder out (-Z rot), elbow bent inward (+Z rot) onto waist!
      this.leftShoulder.rotation.set(0.08, 0.1, -0.58);
      this.leftElbow.rotation.set(-0.18, 0, 1.18);

      // Right arm: elbow bent up holding rifle resting over right shoulder (barrel pointing skyward-back!)
      this.rightShoulder.rotation.set(-0.35, -0.15, 0.32);
      this.rightElbow.rotation.set(-1.75, 0.1, -0.15);
      this.rifleGroup.rotation.set(-0.32, 0.05, 0);

      this.leftLeg.rotation.set(-0.05, 0, -0.07);
      this.rightLeg.rotation.set(0.08, 0, 0.11);
      return;
    }

    this.headGroup.rotation.set(0, 0, 0);

    if (mode === 'VICTORY') {
      this.root.rotation.set(0, -0.12, 0);
      const bounce = Math.abs(Math.sin(nowSec * 5.2)) * 0.1;
      this.hips.position.set(0, 0.88 + bounce, 0);
      this.hips.rotation.set(0, Math.sin(nowSec * 2.6) * 0.15, 0);
      this.torso.rotation.set(-0.06, 0, Math.sin(nowSec * 5.2) * 0.07);

      this.leftShoulder.rotation.set(-2.75, 0, -0.22 + Math.sin(nowSec * 8) * 0.12);
      this.leftElbow.rotation.set(-0.2, 0, 0);
      this.rightShoulder.rotation.set(-0.35, 0, 0.32);
      this.rightElbow.rotation.set(-1.65, 0, -0.15);
      this.rifleGroup.rotation.set(-0.3, 0, 0);

      this.leftLeg.rotation.set(0, 0, -0.1);
      this.rightLeg.rotation.set(0, 0, 0.1);
      return;
    }

    const faceTowardEnemyY = fighter.side === 'PLAYER' ? Math.PI : 0;

    if (mode === 'OVERWATCH') {
      this.root.rotation.set(0, faceTowardEnemyY, 0);
      this.hips.position.set(0, 0.88, 0);
      this.hips.rotation.set(0, 0, 0);
      this.torso.rotation.set(0, Math.sin(nowSec * 1.8) * 0.1, 0);
      this.rightShoulder.rotation.set(-1.25, -0.18, 0.1);
      this.rightElbow.rotation.set(-0.45, 0, 0);
      this.leftShoulder.rotation.set(-1.15, 0.35, -0.15);
      this.leftElbow.rotation.set(-0.55, 0, 0);
      this.rifleGroup.rotation.set(0.25, 0, 0);
      this.leftLeg.rotation.set(0, 0, -0.07);
      this.rightLeg.rotation.set(0, 0, 0.07);
      return;
    }

    // COMBAT Hiding mode: compact low-ready carry so barrel NEVER pokes past wall edges!
    const vx = dt > 0 ? (fighter.x - this.prevX) / dt : 0;
    this.prevX = fighter.x;
    const moving = Math.abs(vx) > 0.12;
    if (moving) {
      this.walkCycle += dt * (fighter.stance === 'PRONE' ? 6.5 : 10.5);
    }

    const lateralYaw = moving
      ? vx > 0
        ? Math.PI * 0.5
        : -Math.PI * 0.5
      : faceTowardEnemyY;
    // Smooth shortest-arc yaw interpolation so turning left/right feels fluid!
    let yawDiff = lateralYaw - this.root.rotation.y;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    this.root.rotation.y += yawDiff * Math.min(1, dt * 18);

    this.rifleGroup.rotation.set(0.4, -0.9, 0.25);

    if (fighter.stance === 'DIVE_ROLL') {
      const progress = Math.max(0, Math.min(1, 1 - fighter.diveTimer / 0.55));
      this.hips.position.set(0, 0.44 + Math.sin(progress * Math.PI) * 0.24, 0);
      this.hips.rotation.set(progress * Math.PI * 2, 0, 0);
      this.torso.rotation.set(0.55, 0, 0);
      this.leftElbow.rotation.set(-0.9, 0, 0);
      this.rightElbow.rotation.set(-0.9, 0, 0);
      this.leftLeg.rotation.set(-0.9, 0, 0);
      this.rightLeg.rotation.set(-0.9, 0, 0);
      return;
    }

    this.hips.rotation.set(0, 0, 0);

    if (fighter.stance === 'PRONE') {
      this.hips.position.set(0, 0.21, 0);
      this.hips.rotation.x = Math.PI * 0.44;
      this.torso.rotation.set(-0.18, 0, Math.sin(this.walkCycle) * 0.08);
      const crawlSwing = moving ? Math.sin(this.walkCycle) * 0.65 : 0;
      this.leftShoulder.rotation.set(-1.35 + crawlSwing, 0, -0.2);
      this.leftElbow.rotation.set(-0.5, 0, 0);
      this.rightShoulder.rotation.set(-1.35 - crawlSwing, 0, 0.2);
      this.rightElbow.rotation.set(-0.5, 0, 0);
      this.leftLeg.rotation.set(-crawlSwing * 0.5, 0, -0.1);
      this.rightLeg.rotation.set(crawlSwing * 0.5, 0, 0.1);
      return;
    }

    if (fighter.stance === 'CROUCH') {
      const bob = moving ? Math.abs(Math.sin(this.walkCycle)) * 0.045 : 0;
      this.hips.position.set(0, 0.55 + bob, 0);
      this.torso.rotation.set(0.36, 0, 0);
      const swing = moving ? Math.sin(this.walkCycle) * 0.55 : 0;
      this.leftLeg.rotation.set(-0.65 + swing, 0, -0.07);
      this.rightLeg.rotation.set(-0.65 - swing, 0, 0.07);
      this.leftShoulder.rotation.set(-0.45 - swing * 0.4, 0, -0.18);
      this.leftElbow.rotation.set(-0.65, 0, 0);
      this.rightShoulder.rotation.set(-0.55 + swing * 0.35, 0, 0.18);
      this.rightElbow.rotation.set(-0.75, 0, 0);
      return;
    }

    // STAND
    const bob = moving ? Math.abs(Math.sin(this.walkCycle)) * 0.055 : Math.sin(nowSec * 2.5) * 0.014;
    this.hips.position.set(0, 0.88 + bob, 0);
    this.torso.rotation.set(moving ? 0.14 : 0.03, 0, 0);
    const swing = moving ? Math.sin(this.walkCycle) * 0.72 : 0;
    this.leftLeg.rotation.set(swing, 0, -0.05);
    this.rightLeg.rotation.set(-swing, 0, 0.05);
    this.leftShoulder.rotation.set(-0.25 - swing * 0.5, 0, -0.16);
    this.leftElbow.rotation.set(-0.55, 0, 0);
    this.rightShoulder.rotation.set(-0.45 + swing * 0.35, 0, 0.16);
    this.rightElbow.rotation.set(-0.75, 0, 0);
  }
}
