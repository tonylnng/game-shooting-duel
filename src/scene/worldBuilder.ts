import * as THREE from 'three';
import { ArenaId } from '../core/types';

interface BiomePalette {
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  waterColor: string;
  groundColor: string;
  rockColor: string;
  sunColor: string;
  ambientColor: string;
}

const BIOME_PALETTES: Record<ArenaId, BiomePalette> = {
  SEA_ISLANDS: {
    skyTop: '#2494f2',
    skyHorizon: '#9be7ff',
    fogColor: '#8ce0ff',
    waterColor: '#13b5cb',
    groundColor: '#ebd0b3',
    rockColor: '#6b6570',
    sunColor: '#fff7e6',
    ambientColor: '#bae6fd',
  },
  RED_CANYON: {
    skyTop: '#c2410c',
    skyHorizon: '#fcd34d',
    fogColor: '#fbbf24',
    waterColor: '#0ea5e9',
    groundColor: '#d97742',
    rockColor: '#9a3412',
    sunColor: '#fde68a',
    ambientColor: '#fed7aa',
  },
  NEON_HARBOR: {
    skyTop: '#090d1f',
    skyHorizon: '#1e1b4b',
    fogColor: '#17153b',
    waterColor: '#0b2545',
    groundColor: '#334155',
    rockColor: '#1e293b',
    sunColor: '#a5f3fc',
    ambientColor: '#818cf8',
  },
};

export class WorldBuilder {
  public readonly root = new THREE.Group();
  private scene: THREE.Scene;
  private waterMesh: THREE.Mesh | null = null;
  private animatedFronds: THREE.Object3D[] = [];
  private neonBeacons: THREE.Mesh[] = [];
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private currentArena: ArenaId = 'SEA_ISLANDS';

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.scene.add(this.root);

    this.hemiLight = new THREE.HemisphereLight(0xbae6fd, 0xd4b499, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff7e6, 1.85);
    this.sunLight.position.set(11, 22, 12);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 65;
    this.sunLight.shadow.camera.left = -16;
    this.sunLight.shadow.camera.right = 16;
    this.sunLight.shadow.camera.top = 26;
    this.sunLight.shadow.camera.bottom = -26;
    this.scene.add(this.sunLight);

    this.buildArena('SEA_ISLANDS');
  }

  public buildArena(arena: ArenaId): void {
    this.currentArena = arena;
    this.clearRoot();

    const palette = BIOME_PALETTES[arena];
    this.scene.background = new THREE.Color(palette.skyHorizon);
    this.scene.fog = new THREE.Fog(palette.fogColor, 36, 78);

    this.hemiLight.color.set(palette.ambientColor);
    this.hemiLight.groundColor.set(palette.groundColor);
    this.sunLight.color.set(palette.sunColor);
    this.sunLight.intensity = arena === 'NEON_HARBOR' ? 1.35 : 1.9;

    // Sky gradient backdrop cylinder/dome
    const skyGeo = new THREE.SphereGeometry(68, 24, 16);
    const posAttr = skyGeo.attributes.position;
    const colors: number[] = [];
    const topCol = new THREE.Color(palette.skyTop);
    const botCol = new THREE.Color(palette.skyHorizon);
    for (let i = 0; i < posAttr.count; i++) {
      const y = posAttr.getY(i);
      const t = Math.max(0, Math.min(1, (y + 5) / 52));
      const c = botCol.clone().lerp(topCol, Math.pow(t, 0.75));
      colors.push(c.r, c.g, c.b);
    }
    skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const skyMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.root.add(new THREE.Mesh(skyGeo, skyMat));

    // Water / Gorge Floor
    const waterGeo = new THREE.PlaneGeometry(130, 130, 24, 24);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: palette.waterColor,
      roughness: arena === 'NEON_HARBOR' ? 0.18 : 0.32,
      metalness: arena === 'NEON_HARBOR' ? 0.65 : 0.15,
    });
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.position.y = arena === 'RED_CANYON' ? -1.45 : -0.36;
    this.root.add(this.waterMesh);

    // Build Player Island (+Z) & Enemy Island (-Z)
    this.buildIslandPlatform(16.2, palette, arena, true);
    this.buildIslandPlatform(-16.2, palette, arena, false);

    // Biome-specific props
    if (arena === 'SEA_ISLANDS') {
      this.addTropicalProps(palette);
    } else if (arena === 'RED_CANYON') {
      this.addCanyonProps(palette);
    } else {
      this.addNeonHarborProps(palette);
    }
  }

  private buildIslandPlatform(
    centerZ: number,
    palette: BiomePalette,
    arena: ArenaId,
    isPlayerSide: boolean
  ): void {
    const islandGroup = new THREE.Group();
    islandGroup.position.set(0, 0, centerZ);

    // Main sandy / concrete deck
    const topGeo =
      arena === 'NEON_HARBOR'
        ? new THREE.BoxGeometry(14.5, 0.8, 10.2)
        : new THREE.CylinderGeometry(8.2, 9.6, 0.85, 18);
    const topMat = new THREE.MeshStandardMaterial({
      color: palette.groundColor,
      roughness: 0.88,
    });
    const topMesh = new THREE.Mesh(topGeo, topMat);
    topMesh.position.y = -0.42;
    if (arena !== 'NEON_HARBOR') {
      topMesh.scale.set(1.25, 1, 0.72);
    }
    topMesh.receiveShadow = true;
    islandGroup.add(topMesh);

    // Shoreline foam / edge trim
    if (arena === 'SEA_ISLANDS') {
      const foamGeo = new THREE.CylinderGeometry(9.0, 9.7, 0.12, 18);
      const foamMat = new THREE.MeshBasicMaterial({
        color: '#e0faff',
        transparent: true,
        opacity: 0.65,
      });
      const foam = new THREE.Mesh(foamGeo, foamMat);
      foam.position.y = -0.34;
      foam.scale.set(1.26, 1, 0.73);
      islandGroup.add(foam);
    } else if (arena === 'NEON_HARBOR') {
      const stripGeo = new THREE.BoxGeometry(14.6, 0.1, 0.14);
      const stripMat = new THREE.MeshBasicMaterial({
        color: isPlayerSide ? '#22d3ee' : '#f43f5e',
      });
      const strip = new THREE.Mesh(stripGeo, stripMat);
      strip.position.set(0, -0.02, isPlayerSide ? -5.1 : 5.1);
      islandGroup.add(strip);
      this.neonBeacons.push(strip);
    }

    this.root.add(islandGroup);
  }

  private addTropicalProps(palette: BiomePalette): void {
    // Backdrop rocky cliff behind enemy island (just like the video!)
    this.createRockCluster(0, -23.5, 2.2, palette.rockColor);
    this.createRockCluster(-7.2, -19.5, 1.35, palette.rockColor);
    this.createRockCluster(7.4, -19.2, 1.4, palette.rockColor);

    // Palm trees on both islands
    this.createPalmTree(-6.1, 14.5, 0.32);
    this.createPalmTree(5.8, 14.2, -0.28);
    this.createPalmTree(-5.8, -17.5, 0.25);
    this.createPalmTree(6.0, -17.2, -0.3);

    // Red starfish & seashell details on player beach (homage to reference video!)
    const starGroup = new THREE.Group();
    const starMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.6 });
    for (let i = 0; i < 5; i++) {
      const arm = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.32, 5), starMat);
      arm.rotation.z = Math.PI / 2;
      arm.rotation.y = (i * Math.PI * 2) / 5;
      starGroup.add(arm);
    }
    starGroup.position.set(1.85, 0.03, 15.85);
    this.root.add(starGroup);

    const shellMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.34, 8),
      new THREE.MeshStandardMaterial({ color: '#fb923c', roughness: 0.5 })
    );
    shellMesh.rotation.z = Math.PI * 0.44;
    shellMesh.rotation.y = 0.6;
    shellMesh.position.set(-2.35, 0.06, 16.35);
    this.root.add(shellMesh);
  }

  private addCanyonProps(palette: BiomePalette): void {
    this.createRockCluster(0, -24.5, 2.6, palette.rockColor);
    this.createRockCluster(-8.2, -18.5, 1.7, palette.rockColor);
    this.createRockCluster(8.2, -18.5, 1.7, palette.rockColor);
    this.createRockCluster(-7.8, 17.8, 1.3, palette.rockColor);
    this.createRockCluster(7.8, 17.8, 1.3, palette.rockColor);

    this.createCactus(-5.8, 14.8);
    this.createCactus(6.1, 15.6);
    this.createCactus(-5.9, -17.4);
    this.createCactus(5.9, -17.1);
  }

  private addNeonHarborProps(_palette: BiomePalette): void {
    const containerColors = ['#0284c7', '#db2777', '#4f46e5', '#0d9488'];
    const positions = [
      { x: -6.8, y: 1.1, z: -18.5, rot: 0.12, c: containerColors[0] },
      { x: 6.9, y: 1.1, z: -18.2, rot: -0.15, c: containerColors[1] },
      { x: 0, y: 1.2, z: -24.0, rot: 0.0, c: containerColors[2] },
      { x: -6.8, y: 1.1, z: 17.8, rot: -0.1, c: containerColors[3] },
      { x: 6.8, y: 1.1, z: 17.8, rot: 0.14, c: containerColors[0] },
    ];

    for (const p of positions) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 2.2, 4.8),
        new THREE.MeshStandardMaterial({
          color: p.c,
          roughness: 0.45,
          metalness: 0.45,
        })
      );
      box.position.set(p.x, p.y, p.z);
      box.rotation.y = p.rot;
      box.castShadow = true;
      this.root.add(box);

      const beacon = new THREE.Mesh(
        new THREE.BoxGeometry(2.65, 0.12, 0.12),
        new THREE.MeshBasicMaterial({ color: '#38bdf8' })
      );
      beacon.position.set(p.x, p.y + 1.12, p.z);
      beacon.rotation.y = p.rot;
      this.root.add(beacon);
      this.neonBeacons.push(beacon);
    }
  }

  private createPalmTree(x: number, z: number, lean: number): void {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);

    const trunkMat = new THREE.MeshStandardMaterial({ color: '#8c583a', roughness: 0.9 });
    let curX = 0;
    let curY = 0;
    for (let i = 0; i < 5; i++) {
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18 - i * 0.02, 0.22 - i * 0.02, 0.78, 7),
        trunkMat
      );
      seg.position.set(curX, curY + 0.36, 0);
      seg.rotation.z = -lean * (i + 1) * 0.28;
      seg.castShadow = true;
      tree.add(seg);
      curX += Math.sin(lean * (i + 1) * 0.28) * 0.7;
      curY += 0.72;
    }

    const crown = new THREE.Group();
    crown.position.set(curX, curY, 0);
    const leafMat = new THREE.MeshStandardMaterial({
      color: '#22c55e',
      roughness: 0.65,
      side: THREE.DoubleSide,
    });

    for (let f = 0; f < 6; f++) {
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.95, 4), leafMat);
      frond.rotation.z = Math.PI * 0.38;
      frond.scale.set(0.45, 1, 1);
      const pivot = new THREE.Group();
      pivot.rotation.y = (f * Math.PI * 2) / 6;
      frond.position.set(0.85, -0.15, 0);
      pivot.add(frond);
      crown.add(pivot);
    }

    tree.add(crown);
    this.animatedFronds.push(crown);
    this.root.add(tree);
  }

  private createCactus(x: number, z: number): void {
    const cactus = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.8 });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 2.4, 8), mat);
    stem.position.y = 1.2;
    stem.castShadow = true;
    cactus.add(stem);

    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.9, 7), mat);
    arm.position.set(0.38, 1.45, 0);
    arm.rotation.z = -0.45;
    cactus.add(arm);

    cactus.position.set(x, 0, z);
    this.root.add(cactus);
  }

  private createRockCluster(x: number, z: number, scaleFactor: number, color: string): void {
    const cluster = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.92,
      flatShading: true,
    });

    const offsets = [
      { dx: 0, dy: 1.5, dz: 0, r: 2.1 },
      { dx: -1.8, dy: 0.9, dz: 0.6, r: 1.4 },
      { dx: 1.9, dy: 1.0, dz: 0.5, r: 1.5 },
    ];
    for (const o of offsets) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(o.r, 0), mat);
      rock.position.set(o.dx * scaleFactor, o.dy * scaleFactor, o.dz * scaleFactor);
      rock.scale.set(1.25 * scaleFactor, 1.05 * scaleFactor, 0.85 * scaleFactor);
      cluster.add(rock);
    }

    cluster.position.set(x, -0.3, z);
    this.root.add(cluster);
  }

  public update(nowSec: number): void {
    if (this.waterMesh) {
      const baseY = this.currentArena === 'RED_CANYON' ? -1.45 : -0.36;
      this.waterMesh.position.y = baseY + Math.sin(nowSec * 1.8) * 0.04;
    }

    for (let i = 0; i < this.animatedFronds.length; i++) {
      this.animatedFronds[i].rotation.z = Math.sin(nowSec * 1.6 + i) * 0.06;
    }

    for (let i = 0; i < this.neonBeacons.length; i++) {
      const mat = this.neonBeacons[i].material as THREE.MeshBasicMaterial;
      mat.opacity = 0.7 + Math.sin(nowSec * 4 + i) * 0.3;
    }
  }

  private clearRoot(): void {
    this.animatedFronds = [];
    this.neonBeacons = [];
    this.waterMesh = null;
    while (this.root.children.length > 0) {
      const child = this.root.children[0];
      this.root.remove(child);
    }
  }
}
