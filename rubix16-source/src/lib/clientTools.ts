import * as THREE from 'three';

export type ClassicToolId = 'sword' | 'paint' | 'coil';

export interface ClassicToolDef {
  id: ClassicToolId;
  slot: 1 | 2 | 3;
  name: string;
  shortLabel: string;
}

export const CLASSIC_TOOLS: ClassicToolDef[] = [
  { id: 'sword', slot: 1, name: 'Classic Sword', shortLabel: 'Sword' },
  { id: 'paint', slot: 2, name: 'Paint Bucket', shortLabel: 'Paint' },
  { id: 'coil', slot: 3, name: 'Gravity Coil', shortLabel: 'Coil' },
];

export const PAINT_SWATCHES: { name: string; hex: string }[] = [
  { name: 'Bright Red', hex: '#C4281C' },
  { name: 'Bright Blue', hex: '#0D69AC' },
  { name: 'Bright Yellow', hex: '#F5CD30' },
  { name: 'Lime Green', hex: '#4B974B' },
  { name: 'Bright Orange', hex: '#DA8541' },
  { name: 'Lavender', hex: '#8C52FF' },
  { name: 'Teal', hex: '#12B5B0' },
  { name: 'Dark Stone', hex: '#635F62' },
];

export interface ClientToolRig {
  group: THREE.Group;
  dispose: () => void;
}

/**
 * Multi-part procedural 2016 LinkedSword attached cleanly to R6 right hand.
 * Distinct metallic blade/guard vs matte leather handle.
 */
export function buildClassicSwordRig(): ClientToolRig {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const handleMat = new THREE.MeshStandardMaterial({
    color: '#2b241d',
    roughness: 0.78,
    metalness: 0.05,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: '#c7ccd4',
    roughness: 0.22,
    metalness: 0.85,
  });
  const fullerMat = new THREE.MeshStandardMaterial({
    color: '#8e96a3',
    roughness: 0.35,
    metalness: 0.72,
  });
  mats.push(handleMat, metalMat, fullerMat);

  // Grip held inside R6 hand
  const gripGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.85, 10);
  geos.push(gripGeo);
  const grip = new THREE.Mesh(gripGeo, handleMat);
  grip.rotation.x = Math.PI / 2;
  group.add(grip);

  // Pommel sphere
  const pommelGeo = new THREE.SphereGeometry(0.16, 12, 10);
  geos.push(pommelGeo);
  const pommel = new THREE.Mesh(pommelGeo, metalMat);
  pommel.position.set(0, 0, -0.46);
  group.add(pommel);

  // Crossguard bar
  const guardGeo = new THREE.BoxGeometry(0.82, 0.16, 0.16);
  geos.push(guardGeo);
  const guard = new THREE.Mesh(guardGeo, metalMat);
  guard.position.set(0, 0, 0.44);
  guard.castShadow = true;
  group.add(guard);

  // Guard side studs
  const capGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10);
  geos.push(capGeo);
  for (const sx of [-0.42, 0.42]) {
    const cap = new THREE.Mesh(capGeo, fullerMat);
    cap.rotation.z = Math.PI / 2;
    cap.position.set(sx, 0, 0.44);
    group.add(cap);
  }

  // Main beveled-look steel blade extending forward (+Z in hand local space)
  const bladeGeo = new THREE.BoxGeometry(0.1, 0.28, 2.55);
  geos.push(bladeGeo);
  const blade = new THREE.Mesh(bladeGeo, metalMat);
  blade.position.set(0, 0, 1.76);
  blade.castShadow = true;
  group.add(blade);

  // Dark center fuller groove accent
  const fullerGeo = new THREE.BoxGeometry(0.12, 0.09, 2.1);
  geos.push(fullerGeo);
  const fuller = new THREE.Mesh(fullerGeo, fullerMat);
  fuller.position.set(0, 0, 1.62);
  group.add(fuller);

  // Pointed blade tip
  const tipGeo = new THREE.ConeGeometry(0.16, 0.42, 4);
  geos.push(tipGeo);
  const tip = new THREE.Mesh(tipGeo, metalMat);
  tip.rotation.x = Math.PI / 2;
  tip.rotation.z = Math.PI / 4;
  tip.scale.set(0.45, 1, 1);
  tip.position.set(0, 0, 3.24);
  tip.castShadow = true;
  group.add(tip);

  // Positioned under R6 right hand
  group.position.set(0, -1.78, 0.25);

  return {
    group,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

/**
 * Multi-part classic 2016 Paint Bucket gear with live tintable paint pool.
 */
export function buildPaintBucketRig(initialColorHex: string): {
  rig: ClientToolRig;
  setPaintColor: (hex: string) => void;
} {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const tinMat = new THREE.MeshStandardMaterial({
    color: '#d4d9df',
    roughness: 0.28,
    metalness: 0.78,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: '#9ba2ac',
    roughness: 0.36,
    metalness: 0.65,
  });
  const paintMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initialColorHex),
    roughness: 0.16,
    metalness: 0.04,
  });
  mats.push(tinMat, rimMat, paintMat);

  const canGeo = new THREE.CylinderGeometry(0.44, 0.36, 0.86, 16);
  geos.push(canGeo);
  const can = new THREE.Mesh(canGeo, tinMat);
  can.castShadow = true;
  group.add(can);

  const rimGeo = new THREE.TorusGeometry(0.44, 0.045, 8, 18);
  geos.push(rimGeo);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.42;
  group.add(rim);

  const poolGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.06, 16);
  geos.push(poolGeo);
  const pool = new THREE.Mesh(poolGeo, paintMat);
  pool.position.y = 0.4;
  group.add(pool);

  // Side paint stripe label on bucket
  const bandGeo = new THREE.CylinderGeometry(0.415, 0.39, 0.26, 16, 1, true);
  geos.push(bandGeo);
  const band = new THREE.Mesh(bandGeo, paintMat);
  band.position.y = 0.04;
  group.add(band);

  // Arched handle wire
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.44, 0.36, 0),
    new THREE.Vector3(-0.32, 0.74, 0),
    new THREE.Vector3(0, 0.85, 0),
    new THREE.Vector3(0.32, 0.74, 0),
    new THREE.Vector3(0.44, 0.36, 0),
  ]);
  const wireGeo = new THREE.TubeGeometry(curve, 14, 0.032, 6, false);
  geos.push(wireGeo);
  const wire = new THREE.Mesh(wireGeo, rimMat);
  group.add(wire);

  group.position.set(0, -1.9, 0.65);

  return {
    rig: {
      group,
      dispose: () => {
        geos.forEach((g) => g.dispose());
        mats.forEach((m) => m.dispose());
      },
    },
    setPaintColor: (hex: string) => {
      paintMat.color.set(hex);
    },
  };
}

/**
 * Multi-part classic glowing blue 2016 Gravity Coil wrapped around the R6 right arm.
 */
export function buildGravityCoilRig(): ClientToolRig {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const coilMat = new THREE.MeshStandardMaterial({
    color: '#1997ff',
    emissive: new THREE.Color('#0066dd'),
    emissiveIntensity: 0.72,
    roughness: 0.22,
    metalness: 0.55,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: '#2d333b',
    roughness: 0.38,
    metalness: 0.72,
  });
  mats.push(coilMat, collarMat);

  // Spiral helix wrapping cleanly around the 1x2x1 arm centered at y = -0.8
  const pts: THREE.Vector3[] = [];
  const turns = 4.2;
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = t * turns * Math.PI * 2;
    const y = -0.1 - t * 1.4;
    const radius = 0.62;
    pts.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
  }
  const helixCurve = new THREE.CatmullRomCurve3(pts);
  const helixGeo = new THREE.TubeGeometry(helixCurve, 72, 0.068, 8, false);
  geos.push(helixGeo);
  const helixMesh = new THREE.Mesh(helixGeo, coilMat);
  helixMesh.castShadow = true;
  group.add(helixMesh);

  // Top & bottom metallic arm clamps
  const clampGeo = new THREE.BoxGeometry(1.12, 0.12, 1.12);
  geos.push(clampGeo);
  const topClamp = new THREE.Mesh(clampGeo, collarMat);
  topClamp.position.y = -0.08;
  const botClamp = new THREE.Mesh(clampGeo, collarMat);
  botClamp.position.y = -1.52;
  group.add(topClamp, botClamp);

  return {
    group,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
