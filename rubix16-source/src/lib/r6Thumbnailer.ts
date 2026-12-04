import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { BodyColors } from '../types/account';
import { getBodyColorsKey, resolveBodyColors } from './avatars';

export type R6ShotMode = 'headshot' | 'fullbody';

const MAX_CACHE_ENTRIES = 48;
const thumbnailCache = new Map<string, string>();

export function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Generates the iconic official Roblox R6 rounded-bevel cylinder head geometry.
 * Remaps V strictly by vertical height so the classic Roblox smile maps with zero distortion.
 */
function createRobloxHeadGeometry(): THREE.LatheGeometry {
  const r = 0.61;
  const h = 1.18;
  const bevel = 0.21;
  const halfH = h / 2;
  const pts: THREE.Vector2[] = [];

  pts.push(new THREE.Vector2(0, -halfH));
  pts.push(new THREE.Vector2(r - bevel, -halfH));

  const bevelSteps = 10;
  for (let i = 1; i <= bevelSteps; i++) {
    const theta = -Math.PI / 2 + (i / bevelSteps) * (Math.PI / 2);
    pts.push(
      new THREE.Vector2(
        r - bevel + Math.cos(theta) * bevel,
        -halfH + bevel + Math.sin(theta) * bevel
      )
    );
  }

  const wallSteps = 8;
  for (let i = 1; i <= wallSteps; i++) {
    const t = i / wallSteps;
    pts.push(new THREE.Vector2(r, -halfH + bevel + t * (h - bevel * 2)));
  }

  for (let i = 1; i <= bevelSteps; i++) {
    const theta = (i / bevelSteps) * (Math.PI / 2);
    pts.push(
      new THREE.Vector2(
        r - bevel + Math.cos(theta) * bevel,
        halfH - bevel + Math.sin(theta) * bevel
      )
    );
  }

  pts.push(new THREE.Vector2(0, halfH));

  const geom = new THREE.LatheGeometry(pts, 48);

  const posAttr = geom.attributes.position;
  const uvAttr = geom.attributes.uv;
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    const v = THREE.MathUtils.clamp((y + halfH) / h, 0, 1);
    uvAttr.setY(i, v);
  }
  uvAttr.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

/**
 * Creates a subtly beveled classic Roblox R6 brick part (Torso / Arms / Legs).
 */
function createBeveledPartGeometry(
  width: number,
  height: number,
  depth: number,
  bevel = 0.032
): THREE.ExtrudeGeometry {
  const w = width - bevel * 2;
  const h = height - bevel * 2;
  const d = depth - bevel * 2;

  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -h / 2);
  shape.lineTo(w / 2, -h / 2);
  shape.lineTo(w / 2, h / 2);
  shape.lineTo(-w / 2, h / 2);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geom.center();
  geom.computeVertexNormals();
  return geom;
}

/**
 * Paints the exact official 2016 Roblox default smile face texture onto the head UV map.
 */
function createRobloxFaceTexture(
  headHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = headHex;
    ctx.fillRect(0, 0, width, height);

    const cx = width * 0.5;
    const cy = height * 0.52;

    const eyeOffsetX = 44;
    const eyeY = cy - 42;
    const eyeRx = 14.5;
    const eyeRy = 26;

    ctx.fillStyle = '#141414';
    ctx.beginPath();
    ctx.ellipse(cx - eyeOffsetX, eyeY, eyeRx, eyeRy, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(cx + eyeOffsetX, eyeY, eyeRx, eyeRy, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - eyeOffsetX - 3.5, eyeY - 9, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + eyeOffsetX - 3.5, eyeY - 9, 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#141414';
    ctx.lineWidth = 13.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 58, cy + 36);
    ctx.quadraticCurveTo(cx, cy + 92, cx + 58, cy + 36);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Builds the 7-part official Roblox R6 avatar mesh group using custom per-part BodyColors.
 * Note: Character's Right Arm sits on viewer's left (-X) and Left Arm sits on viewer's right (+X),
 * matching official Roblox studio coordinates.
 */
export function buildR6AvatarGroup(
  rawColors: BodyColors,
  maxAnisotropy: number
): {
  group: THREE.Group;
  dispose: () => void;
} {
  const colors = resolveBodyColors(rawColors);
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const makeBrickMat = (hex: string, roughness = 0.48) => {
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(hex),
      roughness,
      metalness: 0.0,
      envMapIntensity: 0.25,
    });
    materials.push(mat);
    return mat;
  };

  // 1. Official cylindrical-bevel R6 Head with smile face facing +Z
  const headGeo = createRobloxHeadGeometry();
  const faceTex = createRobloxFaceTexture(colors.head, maxAnisotropy);
  const headMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.44,
    metalness: 0.0,
    envMapIntensity: 0.28,
  });
  geometries.push(headGeo);
  textures.push(faceTex);
  materials.push(headMat);

  const headMesh = new THREE.Mesh(headGeo, headMat);
  headMesh.position.set(0, 4.6, 0);
  headMesh.rotation.y = Math.PI;
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  group.add(headMesh);

  // 2. Neck joint
  const neckGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.14, 24);
  const neckMat = makeBrickMat(colors.head, 0.72);
  geometries.push(neckGeo);
  const neckMesh = new THREE.Mesh(neckGeo, neckMat);
  neckMesh.position.set(0, 4.02, 0);
  group.add(neckMesh);

  // 3. Torso (2 x 2 x 1 studs)
  const torsoGeo = createBeveledPartGeometry(2.0, 2.0, 1.0, 0.032);
  const torsoMat = makeBrickMat(colors.torso, 0.5);
  geometries.push(torsoGeo);
  const torsoMesh = new THREE.Mesh(torsoGeo, torsoMat);
  torsoMesh.position.set(0, 3.0, 0);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  group.add(torsoMesh);

  // 4. Right Arm (viewer's left, -X) & Left Arm (viewer's right, +X)
  const armGeo = createBeveledPartGeometry(1.0, 2.0, 1.0, 0.032);
  geometries.push(armGeo);

  const rightArm = new THREE.Mesh(armGeo, makeBrickMat(colors.rightArm, 0.48));
  rightArm.position.set(-1.512, 2.99, 0);
  rightArm.rotation.z = -0.02;
  rightArm.castShadow = true;
  rightArm.receiveShadow = true;
  group.add(rightArm);

  const leftArm = new THREE.Mesh(armGeo, makeBrickMat(colors.leftArm, 0.48));
  leftArm.position.set(1.512, 2.99, 0);
  leftArm.rotation.z = 0.02;
  leftArm.castShadow = true;
  leftArm.receiveShadow = true;
  group.add(leftArm);

  // 5. Right Leg (viewer's left, -X) & Left Leg (viewer's right, +X)
  const legGeo = createBeveledPartGeometry(0.99, 2.0, 1.0, 0.032);
  geometries.push(legGeo);

  const rightLeg = new THREE.Mesh(legGeo, makeBrickMat(colors.rightLeg, 0.52));
  rightLeg.position.set(-0.505, 1.0, 0);
  rightLeg.castShadow = true;
  rightLeg.receiveShadow = true;
  group.add(rightLeg);

  const leftLeg = new THREE.Mesh(legGeo, makeBrickMat(colors.leftLeg, 0.52));
  leftLeg.position.set(0.505, 1.0, 0);
  leftLeg.castShadow = true;
  leftLeg.receiveShadow = true;
  group.add(leftLeg);

  return {
    group,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

/**
 * Renders an official-style 2016 Roblox R6 avatar thumbnail for any custom BodyColors.
 */
export function renderR6Thumbnail(
  rawColors: BodyColors,
  mode: R6ShotMode = 'headshot',
  size = 300
): string {
  const colors = resolveBodyColors(rawColors);
  const cacheKey = `${getBodyColorsKey(colors)}:${mode}:${size}`;
  const cached = thumbnailCache.get(cacheKey);
  if (cached) return cached;

  const isSoftwareGl = detectSoftwareGl();

  let renderer: THREE.WebGLRenderer | null = null;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(size, size, false);
    renderer.setPixelRatio(isSoftwareGl ? 1 : 2);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#ffffff');

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;

    const hemiLight = new THREE.HemisphereLight('#ffffff', '#d8e0ea', 1.25);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fffdf8', 1.35);
    keyLight.position.set(3.4, 6.8, 5.6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(512, 512);
      keyLight.shadow.camera.left = -4;
      keyLight.shadow.camera.right = 4;
      keyLight.shadow.camera.top = 7;
      keyLight.shadow.camera.bottom = -1;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#e4f0ff', 0.55);
    fillLight.position.set(-4.5, 4.2, 3.2);
    scene.add(fillLight);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const { group, dispose: disposeRig } = buildR6AvatarGroup(colors, maxAnisotropy);
    scene.add(group);

    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    if (mode === 'headshot') {
      camera.position.set(0.88, 4.65, 4.3);
      camera.lookAt(0, 4.18, 0);
    } else {
      camera.position.set(1.65, 3.65, 9.5);
      camera.lookAt(0, 2.75, 0);
    }
    camera.updateProjectionMatrix();

    renderer.render(scene, camera);
    const dataUrl = renderer.domElement.toDataURL('image/png');

    disposeRig();
    envTarget.dispose();
    roomEnv.dispose();
    pmremGenerator.dispose();
    renderer.dispose();
    renderer.getContext()?.getExtension('WEBGL_lose_context')?.loseContext();

    if (thumbnailCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = thumbnailCache.keys().next().value;
      if (oldestKey) thumbnailCache.delete(oldestKey);
    }
    thumbnailCache.set(cacheKey, dataUrl);
    return dataUrl;
  } catch {
    if (renderer) {
      renderer.dispose();
    }
    return '';
  }
}
