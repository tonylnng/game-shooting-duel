import * as THREE from 'three';
import {
  BeachPickup,
  CardboardDecoy,
  CoverBlock,
  ExplosiveProp,
  ShotTraceSegment,
  Vec3,
} from '../core/types';

interface DebrisParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface TracerBeam {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

export class CoverAndPropsRenderer {
  public readonly root = new THREE.Group();

  private blockMeshes = new Map<string, THREE.Group>();
  private barrelMeshes = new Map<string, THREE.Group>();
  private pickupMeshes = new Map<string, THREE.Group>();
  private decoyMeshes = new Map<string, THREE.Group>();

  private debris: DebrisParticle[] = [];
  private tracers: TracerBeam[] = [];

  constructor(scene: THREE.Scene) {
    scene.add(this.root);
  }

  public rebuildMatchProps(
    allBlocks: CoverBlock[],
    allBarrels: ExplosiveProp[]
  ): void {
    this.clearMap(this.blockMeshes);
    this.clearMap(this.barrelMeshes);
    this.clearMap(this.pickupMeshes);
    this.clearMap(this.decoyMeshes);

    for (const block of allBlocks) {
      const grp = this.createBlockGroup(block);
      this.blockMeshes.set(block.id, grp);
      this.root.add(grp);
    }

    for (const barrel of allBarrels) {
      const grp = this.createBarrelGroup(barrel);
      this.barrelMeshes.set(barrel.id, grp);
      this.root.add(grp);
    }
  }

  /**
   * Builds 100% flush, zero-seam opaque wall blocks with raised relief masonry/wood/angled-steel plates
   * so NO character pixels can ever leak between blocks!
   */
  private createBlockGroup(block: CoverBlock): THREE.Group {
    const grp = new THREE.Group();
    grp.position.set(block.worldPos.x, block.worldPos.y, block.worldPos.z);

    let mortarColor = '#9a4d18';
    let faceColor = '#e2883c';
    let trimColor = '#c26a27';
    let metalness = 0.06;
    let roughness = 0.82;

    if (block.material === 'WOOD') {
      mortarColor = '#5c3415';
      faceColor = '#b97b42';
      trimColor = '#7c481e';
      roughness = 0.9;
    } else if (block.material === 'STEEL') {
      mortarColor = '#334155';
      faceColor = '#64748b';
      trimColor = '#facc15';
      metalness = 0.72;
      roughness = 0.28;
    }

    // 101% flush inner core eliminates ALL transparent cracks/seams between adjacent blocks!
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(block.width * 1.01, block.height * 1.01, block.depth * 0.92),
      new THREE.MeshStandardMaterial({
        color: mortarColor,
        roughness: 0.92,
      })
    );
    core.castShadow = true;
    core.receiveShadow = true;
    grp.add(core);

    // Raised beveled relief face on front & back so individual bricks/planks look crisp in 3D
    const relief = new THREE.Mesh(
      new THREE.BoxGeometry(block.width * 0.94, block.height * 0.88, block.depth * 1.02),
      new THREE.MeshStandardMaterial({
        color: faceColor,
        roughness,
        metalness,
      })
    );
    relief.castShadow = true;
    relief.receiveShadow = true;
    grp.add(relief);

    // If STEEL, add angled ricochet deflector plate on the outward face without breaking wall seal!
    if (block.material === 'STEEL') {
      const deflector = new THREE.Mesh(
        new THREE.BoxGeometry(block.width * 0.88, block.height * 0.84, 0.14),
        new THREE.MeshStandardMaterial({
          color: '#94a3b8',
          metalness: 0.85,
          roughness: 0.2,
        })
      );
      const frontSign = block.side === 'ENEMY' ? 1 : -1;
      deflector.position.z = frontSign * (block.depth * 0.48);
      deflector.rotation.y = block.angleY * 0.55;
      grp.add(deflector);
    }

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(block.width * 0.95, 0.05, block.depth * 1.04),
      new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.7 })
    );
    stripe.position.y = block.material === 'STEEL' ? block.height * 0.34 : 0;
    grp.add(stripe);

    const crack = new THREE.Mesh(
      new THREE.BoxGeometry(block.width * 0.72, 0.075, block.depth * 1.07),
      new THREE.MeshBasicMaterial({ color: '#1a110b' })
    );
    crack.rotation.z = 0.38;
    crack.visible = false;
    crack.name = 'crack';
    grp.add(crack);

    return grp;
  }

  private createBarrelGroup(barrel: ExplosiveProp): THREE.Group {
    const grp = new THREE.Group();
    grp.position.set(barrel.worldPos.x, barrel.worldPos.y, barrel.worldPos.z);

    if (barrel.kind === 'TNT_CRATE') {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.66, 0.78, 0.66),
        new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.65 })
      );
      box.castShadow = true;
      grp.add(box);
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.16, 0.7),
        new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.6 })
      );
      grp.add(band);
    } else if (barrel.kind === 'PLASMA_CELL') {
      const core = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.92, 12),
        new THREE.MeshStandardMaterial({
          color: '#06b6d4',
          emissive: '#0891b2',
          emissiveIntensity: 0.65,
          roughness: 0.25,
          metalness: 0.5,
        })
      );
      core.castShadow = true;
      grp.add(core);
    } else {
      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.34, 0.92, 12),
        new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.5, metalness: 0.25 })
      );
      cyl.castShadow = true;
      grp.add(cyl);
      const hazardRing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.355, 0.355, 0.16, 12),
        new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.5 })
      );
      grp.add(hazardRing);
    }

    return grp;
  }

  public syncCoverAndProps(
    blocks: CoverBlock[],
    barrels: ExplosiveProp[],
    pickups: BeachPickup[],
    decoys: CardboardDecoy[],
    nowSec: number
  ): void {
    for (const b of blocks) {
      const grp = this.blockMeshes.get(b.id);
      if (!grp) continue;
      grp.visible = b.hp > 0;
      const crack = grp.getObjectByName('crack');
      if (crack) {
        crack.visible = b.hp > 0 && b.hp < b.maxHp;
      }
    }

    for (const barrel of barrels) {
      const grp = this.barrelMeshes.get(barrel.id);
      if (grp) grp.visible = !barrel.exploded;
    }

    const activePickupIds = new Set<string>();
    for (const p of pickups) {
      if (p.collected) continue;
      activePickupIds.add(p.id);
      let grp = this.pickupMeshes.get(p.id);
      if (!grp) {
        grp = this.createPickupMesh(p);
        this.pickupMeshes.set(p.id, grp);
        this.root.add(grp);
      }
      grp.position.set(p.x, 0.32 + Math.sin(nowSec * 3.8 + p.x) * 0.08, p.z);
      grp.rotation.y = nowSec * 2.1 + p.x;
    }

    for (const [id, grp] of this.pickupMeshes.entries()) {
      if (!activePickupIds.has(id)) {
        this.root.remove(grp);
        this.pickupMeshes.delete(id);
      }
    }

    const activeDecoyIds = new Set<string>();
    for (const d of decoys) {
      if (!d.active) continue;
      activeDecoyIds.add(d.id);
      let grp = this.decoyMeshes.get(d.id);
      if (!grp) {
        grp = this.createDecoyStandee();
        this.decoyMeshes.set(d.id, grp);
        this.root.add(grp);
      }
      const age = Math.max(0, nowSec - d.spawnTime);
      const springWobble = Math.exp(-age * 3.5) * Math.sin(age * 16) * 0.35;
      grp.position.set(d.x, 0, d.z);
      grp.rotation.x = springWobble;
    }

    for (const [id, grp] of this.decoyMeshes.entries()) {
      if (!activeDecoyIds.has(id)) {
        this.root.remove(grp);
        this.decoyMeshes.delete(id);
      }
    }
  }

  private createPickupMesh(p: BeachPickup): THREE.Group {
    const grp = new THREE.Group();

    switch (p.kind) {
      case 'BULLET': {
        const casing = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.08, 0.32, 8),
          new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.7, roughness: 0.25 })
        );
        const tip = new THREE.Mesh(
          new THREE.ConeGeometry(0.08, 0.18, 8),
          new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.7, roughness: 0.25 })
        );
        tip.position.y = 0.25;
        grp.add(casing, tip);
        grp.rotation.z = 0.38;
        break;
      }
      case 'CASH': {
        const bill = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.14, 0.26),
          new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.6 })
        );
        const band = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.15, 0.27),
          new THREE.MeshBasicMaterial({ color: '#dcfce7' })
        );
        grp.add(bill, band);
        break;
      }
      case 'MEDKIT': {
        const halfA = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.11, 0.22, 10),
          new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.35 })
        );
        halfA.position.y = 0.11;
        const halfB = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.11, 0.22, 10),
          new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.35 })
        );
        halfB.position.y = -0.11;
        grp.add(halfA, halfB);
        grp.rotation.z = 0.55;
        break;
      }
      case 'AMMO_AP': {
        const core = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.22, 0),
          new THREE.MeshStandardMaterial({
            color: '#22d3ee',
            emissive: '#0891b2',
            emissiveIntensity: 0.7,
          })
        );
        grp.add(core);
        break;
      }
      case 'AMMO_BUSTER': {
        const bomb = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.23, 0),
          new THREE.MeshStandardMaterial({
            color: '#f97316',
            emissive: '#ea580c',
            emissiveIntensity: 0.65,
          })
        );
        grp.add(bomb);
        break;
      }
      case 'AMMO_SCATTER': {
        // Triple glowing buckshot spheres cluster!
        const pelletMat = new THREE.MeshStandardMaterial({
          color: '#fde047',
          emissive: '#ca8a04',
          emissiveIntensity: 0.75,
        });
        for (const offset of [
          [-0.12, -0.06],
          [0.12, -0.06],
          [0, 0.13],
        ]) {
          const s = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), pelletMat);
          s.position.set(offset[0], offset[1], 0);
          grp.add(s);
        }
        break;
      }
      case 'DECOY': {
        const board = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.44, 0.06),
          new THREE.MeshStandardMaterial({ color: '#d4a373', roughness: 0.8 })
        );
        const bullseye = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10),
          new THREE.MeshBasicMaterial({ color: '#ef4444' })
        );
        bullseye.rotation.x = Math.PI / 2;
        grp.add(board, bullseye);
        break;
      }
      case 'WALL_PATCH': {
        const brick = new THREE.Mesh(
          new THREE.BoxGeometry(0.38, 0.22, 0.22),
          new THREE.MeshStandardMaterial({
            color: '#fb923c',
            emissive: '#c2410c',
            emissiveIntensity: 0.35,
          })
        );
        grp.add(brick);
        break;
      }
    }

    return grp;
  }

  private createDecoyStandee(): THREE.Group {
    const grp = new THREE.Group();
    const cardboardMat = new THREE.MeshStandardMaterial({ color: '#d6a874', roughness: 0.85 });

    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 1.5, 0.08),
      new THREE.MeshStandardMaterial({ color: '#78350f' })
    );
    post.position.y = 0.75;
    grp.add(post);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.72, 0.06), cardboardMat);
    torso.position.set(0, 1.12, 0.04);
    torso.castShadow = true;
    grp.add(torso);

    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 12), cardboardMat);
    head.rotation.x = Math.PI / 2;
    head.position.set(0, 1.64, 0.04);
    grp.add(head);

    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.075, 12),
      new THREE.MeshBasicMaterial({ color: '#ef4444' })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 1.14, 0.04);
    grp.add(ring);

    return grp;
  }

  public spawnShotEffects(
    segments: ShotTraceSegment[],
    impactPoint: Vec3,
    options: {
      colorHex?: number;
      explosion?: boolean;
      debrisColor?: string;
      debrisCount?: number;
    } = {}
  ): void {
    const tracerColor = options.colorHex ?? 0xfef08a;
    for (const seg of segments) {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(seg.from.x, seg.from.y, seg.from.z),
        new THREE.Vector3(seg.to.x, seg.to.y, seg.to.z),
      ]);
      const mat = new THREE.LineBasicMaterial({
        color: seg.isRicochet ? 0x38bdf8 : tracerColor,
        transparent: true,
        opacity: 0.95,
      });
      const line = new THREE.Line(geo, mat);
      this.root.add(line);
      this.tracers.push({ line, life: 0.34, maxLife: 0.34 });
    }

    const count = options.debrisCount ?? (options.explosion ? 22 : 10);
    const col = options.debrisColor ?? (options.explosion ? '#fb923c' : '#e08b3e');
    const cubeMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 });

    for (let i = 0; i < count; i++) {
      const size = options.explosion ? 0.14 + Math.random() * 0.18 : 0.09 + Math.random() * 0.11;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), cubeMat);
      mesh.position.set(impactPoint.x, impactPoint.y, impactPoint.z);
      this.root.add(mesh);

      const speed = options.explosion ? 6.5 : 3.8;
      this.debris.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * speed,
          1.8 + Math.random() * (speed * 0.75),
          (Math.random() - 0.5) * speed
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 10,
          (Math.random() - 0.5) * 10,
          (Math.random() - 0.5) * 10
        ),
        life: 0.85,
        maxLife: 0.85,
      });
    }
  }

  public updateEffects(dt: number): void {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.root.remove(d.mesh);
        this.debris.splice(i, 1);
        continue;
      }
      d.vel.y -= 11.5 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      if (d.mesh.position.y < 0.05) {
        d.mesh.position.y = 0.05;
        d.vel.y *= -0.35;
        d.vel.x *= 0.75;
        d.vel.z *= 0.75;
      }
      d.mesh.rotation.x += d.rotVel.x * dt;
      d.mesh.rotation.y += d.rotVel.y * dt;
      const s = Math.max(0.1, d.life / d.maxLife);
      d.mesh.scale.setScalar(s);
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.root.remove(t.line);
        this.tracers.splice(i, 1);
        continue;
      }
      (t.line.material as THREE.LineBasicMaterial).opacity = t.life / t.maxLife;
    }
  }

  private clearMap(map: Map<string, THREE.Group>): void {
    for (const grp of map.values()) {
      this.root.remove(grp);
    }
    map.clear();
  }
}
