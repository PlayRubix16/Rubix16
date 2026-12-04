import * as THREE from 'three';
import { isValidHexColor } from './avatars';
import {
  DEFAULT_STUDIO_BASEPLATE,
  ICON_MAX_DATA_URL_LENGTH,
  STUDIO_BASEPLATE_ID,
  STUDIO_MAX_BRICKS,
  THUMBNAIL_MAX_DATA_URL_LENGTH,
  type PublishedGameRecord,
  type StudioBrick,
} from '../types/studio';

/**
 * Generates neutral white-shaded 2016 Roblox circular stud albedo & bump maps
 * so Three.js material.color tints any BrickColor cleanly without muddy greying.
 */
export function createTintableStudTextures(maxAnisotropy: number): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');
  if (ctx) {
    // Neutral bright white base so material.color multiplies faithfully
    ctx.fillStyle = '#f2f2f2';
    ctx.fillRect(0, 0, size, size);

    // Subtle 1-stud seam grid
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.13)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, size - 4, size - 4);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.lineWidth = 2;
    ctx.strokeRect(5, 5, size - 10, size - 10);

    const cx = size / 2;
    const cy = size / 2;
    const outerR = size * 0.305;
    const innerR = size * 0.235;

    // Subtle cast drop shadow under the raised circular stud
    ctx.fillStyle = 'rgba(0, 0, 0, 0.19)';
    ctx.beginPath();
    ctx.arc(cx + 5, cy + 6, outerR, 0, Math.PI * 2);
    ctx.fill();

    // Raised stud rim ring (bright top-left highlight, darker bottom-right bevel)
    const bevelGrad = ctx.createLinearGradient(
      cx - outerR,
      cy - outerR,
      cx + outerR,
      cy + outerR
    );
    bevelGrad.addColorStop(0, '#ffffff');
    bevelGrad.addColorStop(0.5, '#ededed');
    bevelGrad.addColorStop(1, '#c4c4c4');

    ctx.fillStyle = bevelGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.fill();

    // Flat top cap of circular stud
    ctx.fillStyle = '#f6f6f6';
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.fill();

    // Crisp rim highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, Math.PI * 0.85, Math.PI * 1.85);
    ctx.stroke();

    // Subtle inner molding contour
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.11)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, innerR * 0.62, 0, Math.PI * 2);
    ctx.stroke();
  }

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d');
  if (bctx) {
    bctx.fillStyle = '#707070';
    bctx.fillRect(0, 0, size, size);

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
 * Center-crops any canvas or image into an exact aspect ratio and compresses it
 * to a Firestore-safe JPEG data URL guaranteed under maxLength.
 */
export function cropAndCompressImageSource(
  source: HTMLCanvasElement | HTMLImageElement,
  targetW: number,
  targetH: number,
  maxChars: number
): string {
  const srcW =
    source instanceof HTMLCanvasElement ? source.width : source.naturalWidth || source.width;
  const srcH =
    source instanceof HTMLCanvasElement ? source.height : source.naturalHeight || source.height;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = targetW;
  outCanvas.height = targetH;
  const ctx = outCanvas.getContext('2d');
  if (!ctx || srcW <= 0 || srcH <= 0) return '';

  const srcAspect = srcW / srcH;
  const dstAspect = targetW / targetH;
  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;

  if (srcAspect > dstAspect) {
    sw = srcH * dstAspect;
    sx = (srcW - sw) * 0.5;
  } else {
    sh = srcW / dstAspect;
    sy = (srcH - sh) * 0.5;
  }

  ctx.fillStyle = '#6eb6f5';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, targetW, targetH);

  const qualities = [0.85, 0.74, 0.62, 0.5, 0.38];
  for (const q of qualities) {
    const dataUrl = outCanvas.toDataURL('image/jpeg', q);
    if (dataUrl.length <= maxChars) {
      return dataUrl;
    }
  }
  return outCanvas.toDataURL('image/jpeg', 0.3);
}

export function processUploadedGameImage(
  file: File,
  kind: 'icon' | 'thumbnail'
): Promise<string> {
  const targetW = kind === 'icon' ? 280 : 560;
  const targetH = kind === 'icon' ? 280 : 315;
  const maxChars = kind === 'icon' ? ICON_MAX_DATA_URL_LENGTH : THUMBNAIL_MAX_DATA_URL_LENGTH;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const compressed = cropAndCompressImageSource(img, targetW, targetH, maxChars);
        if (!compressed) {
          reject(new Error('Could not process the selected image.'));
        } else {
          resolve(compressed);
        }
      };
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function roundStud(n: number): number {
  return Math.round(n * 100) / 100;
}

export function sanitizeStudioBricks(bricks: StudioBrick[]): StudioBrick[] {
  return bricks.slice(0, STUDIO_MAX_BRICKS).map((b, idx) => {
    const cleanId =
      typeof b.id === 'string' && /^[a-zA-Z0-9_\-]{1,40}$/.test(b.id)
        ? b.id
        : `brick_${idx + 1}`;
    const sx = THREE.MathUtils.clamp(roundStud(Number(b.sx) || 4), 0.5, 512);
    const sy = THREE.MathUtils.clamp(roundStud(Number(b.sy) || 1), 0.5, 256);
    const sz = THREE.MathUtils.clamp(roundStud(Number(b.sz) || 2), 0.5, 512);
    const x = THREE.MathUtils.clamp(roundStud(Number(b.x) || 0), -256, 256);
    const y = THREE.MathUtils.clamp(
      roundStud(Number.isFinite(Number(b.y)) ? Number(b.y) : sy / 2),
      -64,
      256
    );
    const z = THREE.MathUtils.clamp(roundStud(Number(b.z) || 0), -256, 256);
    const color = isValidHexColor(b.color) ? b.color.toUpperCase() : '#A3A2A5';
    return { id: cleanId, x, y, z, sx, sy, sz, color };
  });
}

export function resolveEditableStudioBricks(
  game?: PublishedGameRecord | null
): StudioBrick[] {
  if (!game) {
    return [{ ...DEFAULT_STUDIO_BASEPLATE }];
  }
  const clean = sanitizeStudioBricks(game.bricks || []);
  const hasBaseplate = clean.some((b) => b.id === STUDIO_BASEPLATE_ID);
  if (game.customBaseplate || hasBaseplate) {
    return clean;
  }
  return [{ ...DEFAULT_STUDIO_BASEPLATE }, ...clean].slice(0, STUDIO_MAX_BRICKS);
}

export function generateGameId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `game_${Date.now().toString(36)}_${rand}`;
}
