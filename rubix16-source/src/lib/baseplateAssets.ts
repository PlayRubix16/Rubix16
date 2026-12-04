import * as THREE from 'three';
import { detectSoftwareGl } from './r6Thumbnailer';

const BASEPLATE_COLOR = '#635F62'; // Official 2016 Roblox Dark stone grey Baseplate
const SPAWN_COLOR = '#A3A2A5'; // Official Medium stone grey SpawnLocation

const baseplateThumbCache = new Map<string, string>();

/**
 * Generates crisp, mathematically accurate 2016 Roblox circular Studs albedo & bump maps.
 * Designed to tile cleanly at 1 stud = 1 world unit with zero blurry/AI artifacts.
 */
export function createRobloxStudTextures(maxAnisotropy: number): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;

  // 1. Albedo / Color Stud Tile
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');
  if (ctx) {
    // Base Dark stone grey surface
    ctx.fillStyle = BASEPLATE_COLOR;
    ctx.fillRect(0, 0, size, size);

    // Subtle 1-stud tile seam lines (classic 2016 Roblox plastic grid)
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, size - 4, size - 4);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 2;
    ctx.strokeRect(5, 5, size - 10, size - 10);

    const cx = size / 2;
    const cy = size / 2;
    const outerR = size * 0.305;
    const innerR = size * 0.235;

    // Subtle cast drop shadow under the raised circular stud (bottom-right)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.beginPath();
    ctx.arc(cx + 5, cy + 6, outerR, 0, Math.PI * 2);
    ctx.fill();

    // Raised stud rim ring (bright top-left bevel, dark bottom-right bevel)
    const bevelGrad = ctx.createLinearGradient(
      cx - outerR,
      cy - outerR,
      cx + outerR,
      cy + outerR
    );
    bevelGrad.addColorStop(0, '#858185');
    bevelGrad.addColorStop(0.48, '#696568');
    bevelGrad.addColorStop(1, '#474446');

    ctx.fillStyle = bevelGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.fill();

    // Flat top cap of the circular stud
    ctx.fillStyle = '#6c686b';
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.fill();

    // Crisp specular ring edge
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, Math.PI * 0.85, Math.PI * 1.85);
    ctx.stroke();

    // Subtle recessed center ring hint (classic Roblox stud molding)
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.12)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, innerR * 0.62, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 2. Height / Bump Stud Tile
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d');
  if (bctx) {
    bctx.fillStyle = '#707070';
    bctx.fillRect(0, 0, size, size);

    // Recessed grid edge
    bctx.strokeStyle = '#404040';
    bctx.lineWidth = 5;
    bctx.strokeRect(2.5, 2.5, size - 5, size - 5);

    const cx = size / 2;
    const cy = size / 2;
    const outerR = size * 0.305;
    const innerR = size * 0.235;

    const grad = bctx.createRadialGradient(cx, cy, innerR * 0.9, cx, cy, outerR);
    grad.addColorStop(0, '#f0f0f0');
    grad.addColorStop(0.7, '#d8d8d8');
    grad.addColorStop(1, '#707070');

    bctx.fillStyle = grad;
    bctx.beginPath();
    bctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    bctx.fill();

    bctx.fillStyle = '#efefef';
    bctx.beginPath();
    bctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    bctx.fill();
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.anisotropy = maxAnisotropy;
  colorMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;
  bumpMap.needsUpdate = true;

  return { colorMap, bumpMap };
}

/**
 * Generates the iconic classic 2016 Roblox SpawnLocation top decal
 * (grey pad with centered white circle + radiating sunburst ticks).
 */
export function createSpawnLocationTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = SPAWN_COLOR;
    ctx.fillRect(0, 0, size, size);

    // Subtle plastic bevel border
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, size - 10, size - 10);

    const cx = size / 2;
    const cy = size / 2;

    // Classic white SpawnLocation burst rays
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#f8f8f8';
    const rays = 12;
    for (let i = 0; i < rays; i++) {
      ctx.save();
      ctx.rotate((i / rays) * Math.PI * 2);
      ctx.beginPath();
      ctx.moveTo(-14, -135);
      ctx.lineTo(14, -135);
      ctx.lineTo(9, -205);
      ctx.lineTo(-9, -205);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Center white ring + filled core
    ctx.strokeStyle = '#f8f8f8';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(0, 0, 102, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#f8f8f8';
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a clean, natural blue sky texture (no cartoony clouds).
 */
export function createClassicSkyTexture(): THREE.CanvasTexture {
  const width = 64;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0.0, '#4f9ef0');
    grad.addColorStop(0.42, '#6eb6f5');
    grad.addColorStop(0.55, '#8ac6f7');
    grad.addColorStop(1.0, '#7cbcf2');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Renders a real Three.js screenshot of the studded 2016 Baseplate & SpawnLocation
 * for the Games page card (1:1) and Game Detail banner (16:9) — zero AI images.
 */
export function renderBaseplateThumbnail(aspect: '1:1' | '16:9'): string {
  const cached = baseplateThumbCache.get(aspect);
  if (cached) return cached;

  const width = aspect === '16:9' ? 640 : 320;
  const height = aspect === '16:9' ? 360 : 320;
  const isSoftwareGl = detectSoftwareGl();

  let renderer: THREE.WebGLRenderer | null = null;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#6eb6f5');
    scene.fog = new THREE.Fog('#8ac6f7', 85, 220);

    const skyTex = createClassicSkyTexture();
    const skyGeo = new THREE.SphereGeometry(280, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
    scene.add(new THREE.Mesh(skyGeo, skyMat));

    scene.add(new THREE.HemisphereLight('#ffffff', '#8c9aa8', 1.1));
    const sun = new THREE.DirectionalLight('#fff8eb', 1.35);
    sun.position.set(45, 80, 40);
    scene.add(sun);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const { colorMap, bumpMap } = createRobloxStudTextures(maxAnisotropy);
    colorMap.repeat.set(256, 256);
    bumpMap.repeat.set(256, 256);

    const plateGeo = new THREE.BoxGeometry(256, 8, 256);
    const sideMat = new THREE.MeshStandardMaterial({ color: BASEPLATE_COLOR, roughness: 0.58 });
    const topMat = new THREE.MeshStandardMaterial({
      map: colorMap,
      bumpMap,
      bumpScale: 0.08,
      roughness: 0.52,
      metalness: 0.0,
    });
    const plateMesh = new THREE.Mesh(plateGeo, [
      sideMat,
      sideMat,
      topMat,
      sideMat,
      sideMat,
      sideMat,
    ]);
    plateMesh.position.set(0, -4, 0);
    scene.add(plateMesh);

    const spawnTex = createSpawnLocationTexture(maxAnisotropy);
    const spawnGeo = new THREE.BoxGeometry(6, 1, 6);
    const spawnSideMat = new THREE.MeshStandardMaterial({ color: SPAWN_COLOR, roughness: 0.52 });
    const spawnTopMat = new THREE.MeshStandardMaterial({ map: spawnTex, roughness: 0.48 });
    const spawnMesh = new THREE.Mesh(spawnGeo, [
      spawnSideMat,
      spawnSideMat,
      spawnTopMat,
      spawnSideMat,
      spawnSideMat,
      spawnSideMat,
    ]);
    spawnMesh.position.set(0, 0.5, 0);
    scene.add(spawnMesh);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 500);
    camera.position.set(11.5, 7.2, 13.5);
    camera.lookAt(0, 0.6, -2);

    renderer.render(scene, camera);
    const dataUrl = renderer.domElement.toDataURL('image/png');

    skyGeo.dispose();
    skyMat.dispose();
    skyTex.dispose();
    plateGeo.dispose();
    sideMat.dispose();
    topMat.dispose();
    colorMap.dispose();
    bumpMap.dispose();
    spawnGeo.dispose();
    spawnSideMat.dispose();
    spawnTopMat.dispose();
    spawnTex.dispose();
    renderer.dispose();
    renderer.getContext()?.getExtension('WEBGL_lose_context')?.loseContext();

    baseplateThumbCache.set(aspect, dataUrl);
    return dataUrl;
  } catch {
    if (renderer) renderer.dispose();
    return '';
  }
}
