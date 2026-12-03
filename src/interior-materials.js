import * as T from 'three';

const fract = n => n - Math.floor(n);
function noise(x, y) {
  let n = Math.imul(x + 1789, 1836311903) ^ Math.imul(y + 3691, 2971215073);
  n = Math.imul(n ^ (n >>> 16), 2246822507);
  return (n >>> 0) / 4294967296;
}

function wrapTexture(pixels, size, srgb = true) {
  const texture = new T.DataTexture(pixels, size, size);
  texture.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  texture.userData.cached = true;
  return texture;
}

const clamp255 = v => (v < 0 ? 0 : v > 255 ? 255 : v);

const floorCache = new Map();
const pbrCache = new Map();
const weaveCache = new Map();

export function makeFloorTexture(kind) {
  let tex = floorCache.get(kind);
  if (tex) return tex;
  const size = 256, pixels = new Uint8Array(size * size * 4);
  if (kind === 'wood') {
    for (let y = 0; y < size; y++) {
      const row = y >> 5, seamY = (y & 31) === 0;
      const rowShift = row * 61, baseY = y * 1.85;
      for (let x = 0; x < size; x++) {
        const xOff = x + rowShift;
        const joint = (xOff & 127) === 0;
        const board = noise(xOff >> 7, row);
        const grain = Math.sin(baseY + 0.55 * Math.sin(x * 0.047 + row) + 0.24 * Math.sin(x * 0.091 - row));
        const shade = (seamY || joint ? 0.80 : 0.97) + board * 0.08 + grain * 0.019 + noise(x, y) * 0.034;
        const k = (x + (y << 8)) << 2;
        pixels[k] = clamp255(174 * shade);
        pixels[k + 1] = clamp255((129 + board * 5) * shade);
        pixels[k + 2] = clamp255((91 + board * 6) * shade);
        pixels[k + 3] = 255;
      }
    }
  } else if (kind === 'tile') {
    for (let y = 0; y < size; y++) {
      const dy = y & 63, minDy = dy < 64 - dy ? dy : 64 - dy, yBlk = y >> 6;
      for (let x = 0; x < size; x++) {
        const dx = x & 63, minDx = dx < 64 - dx ? dx : 64 - dx;
        const stud = minDx + minDy;
        const fine = noise(x, y) * 0.035 + Math.sin((x + y) * 0.19) * 0.006;
        let r, g, b, shade;
        if (stud < 8) { r = 104; g = 100; b = 82; shade = 0.98 + fine; }
        else if (dx === 0 || dy === 0 || stud === 8) { r = 174; g = 159; b = 135; shade = 0.97 + fine; }
        else { r = 207; g = 193; b = 169; shade = 0.96 + fine + 0.02 * noise(x >> 6, yBlk); }
        const k = (x + (y << 8)) << 2;
        pixels[k] = clamp255(r * shade);
        pixels[k + 1] = clamp255(g * shade);
        pixels[k + 2] = clamp255(b * shade);
        pixels[k + 3] = 255;
      }
    }
  } else {
    const isService = kind === 'service';
    const br = isService ? 162 : 190, bg = isService ? 167 : 174, bb = isService ? 148 : 147;
    for (let y = 0; y < size; y++) {
      const yBlk = y >> 6, stagger = (yBlk & 1) << 5, dy = y & 63;
      const sinY22 = Math.sin(y * 0.22), cosY16 = Math.cos(y * 0.16);
      for (let x = 0; x < size; x++) {
        const xs = x + stagger, dx = xs & 63;
        const chip = dx === 0 || dy === 0;
        const mottling = 0.026 * Math.sin(x * 0.21 + sinY22) * cosY16 + noise(x, y) * 0.038;
        const block = noise(xs >> 6, yBlk);
        const shade = (chip ? 0.80 : 0.95) + block * 0.065 + mottling;
        const k = (x + (y << 8)) << 2;
        pixels[k] = clamp255(br * shade);
        pixels[k + 1] = clamp255(bg * shade);
        pixels[k + 2] = clamp255(bb * shade);
        pixels[k + 3] = 255;
      }
    }
  }
  tex = wrapTexture(pixels, size, true);
  floorCache.set(kind, tex);
  return tex;
}

// Paired 128x128 bump & roughness maps baked in a single allocation-free scalar pass.
export function makeFloorPbr(kind) {
  let cached = pbrCache.get(kind);
  if (cached) return cached;
  const map = makeFloorTexture(kind);
  const size = 128;
  const bumpPx = new Uint8Array(size * size * 4);
  const roughPx = new Uint8Array(size * size * 4);
  if (kind === 'wood') {
    for (let y = 0; y < size; y++) {
      const sy = y << 1, row = sy >> 5, seamY = (sy & 31) === 0, rowShift = row * 61, baseY = sy * 1.85;
      for (let x = 0; x < size; x++) {
        const sx = x << 1, xOff = sx + rowShift;
        const seam = seamY || (xOff & 127) === 0;
        const n = noise(sx, sy);
        const h = seam ? 90 : clamp255(210 + Math.sin(baseY + 0.55 * Math.sin(sx * 0.047 + row)) * 14 + n * 10);
        const r = seam ? 245 : clamp255(152 + noise(xOff >> 7, row) * 28 + n * 14);
        const k = (x + (y << 7)) << 2;
        bumpPx[k] = bumpPx[k + 1] = bumpPx[k + 2] = h; bumpPx[k + 3] = 255;
        roughPx[k] = roughPx[k + 1] = roughPx[k + 2] = r; roughPx[k + 3] = 255;
      }
    }
  } else if (kind === 'tile') {
    for (let y = 0; y < size; y++) {
      const sy = y << 1, dy = sy & 63, minDy = dy < 64 - dy ? dy : 64 - dy, yBlk = sy >> 6;
      for (let x = 0; x < size; x++) {
        const sx = x << 1, dx = sx & 63, minDx = dx < 64 - dx ? dx : 64 - dx;
        const stud = minDx + minDy;
        const grout = dx === 0 || dy === 0 || stud === 8;
        const h = grout ? 85 : stud < 8 ? 200 : clamp255(225 + noise(sx, sy) * 8);
        const r = grout ? 246 : stud < 8 ? 148 : clamp255(118 + noise(sx >> 6, yBlk) * 20);
        const k = (x + (y << 7)) << 2;
        bumpPx[k] = bumpPx[k + 1] = bumpPx[k + 2] = h; bumpPx[k + 3] = 255;
        roughPx[k] = roughPx[k + 1] = roughPx[k + 2] = r; roughPx[k + 3] = 255;
      }
    }
  } else {
    const rBase = kind === 'service' ? 184 : 208;
    const rGrout = kind === 'service' ? 245 : 248;
    for (let y = 0; y < size; y++) {
      const sy = y << 1, stagger = ((sy >> 6) & 1) << 5, dy = sy & 63;
      for (let x = 0; x < size; x++) {
        const sx = x << 1, dx = (sx + stagger) & 63;
        const chip = dx === 0 || dy === 0;
        const n = noise(sx, sy);
        const h = chip ? 80 : clamp255(205 + n * 24);
        const r = chip ? rGrout : clamp255(rBase + n * 20);
        const k = (x + (y << 7)) << 2;
        bumpPx[k] = bumpPx[k + 1] = bumpPx[k + 2] = h; bumpPx[k + 3] = 255;
        roughPx[k] = roughPx[k + 1] = roughPx[k + 2] = r; roughPx[k + 3] = 255;
      }
    }
  }
  cached = {
    map,
    bumpMap: wrapTexture(bumpPx, size, false),
    bumpScale: kind === 'tile' ? 0.012 : 0.018,
    roughnessMap: wrapTexture(roughPx, size, false),
    roughness: 1.0,
    metalness: kind === 'tile' ? 0.05 : 0.02,
  };
  pbrCache.set(kind, cached);
  return cached;
}

function weave(pattern, x, y) {
  const u = fract(x / 32), v = fract(y / 32), dx = Math.abs(u - 0.5), dy = Math.abs(v - 0.5);
  switch (pattern) {
    case 'ticking': return x % 24 < 2 || x % 24 === 5;
    case 'lozenge': return Math.abs(dx + dy - 0.46) < 0.048;
    case 'sprig': return (Math.abs(dx - 0.17 * Math.sin(v * 6.28)) < 0.035 && dy < 0.39) || ((dx - 0.11) ** 2 * 2.6 + (dy - 0.15) ** 2 < 0.009);
    case 'plaid': return x % 37 < 5 || y % 36 < 3 || x % 37 === 9;
    case 'kilim': return Math.abs(dy - Math.floor(dx * 6) / 6) < 0.09 || (y & 31) === 0;
    case 'check': return (x % 24 < 4) !== (y % 24 < 4);
    case 'flower': return Math.hypot(dx, dy) < 0.15 + 0.08 * Math.cos(5 * Math.atan2(v - 0.5, u - 0.5));
    case 'block': return Math.max(dx, dy) < 0.25 && Math.min(dx, dy) < 0.09;
  }
  return false;
}

export function makeWeave(pattern, rug = false) {
  const key = pattern + ':' + (rug ? '1' : '0');
  let tex = weaveCache.get(key);
  if (!tex) {
    const size = 128, pixels = new Uint8Array(size * size * 4);
    const motifVal = rug ? 0.865 : 0.920;
    for (let y = 0; y < size; y++) {
      const sy = y << 1, yThread = sy % 3 === 0 ? 0.024 : 0;
      const edgeY = sy < 255 - sy ? sy : 255 - sy;
      for (let x = 0; x < size; x++) {
        const sx = x << 1;
        const thread = ((sx & 1) === 0 ? 0.018 : 0) + yThread;
        let motif = weave(pattern, sx, sy);
        if (rug) {
          const edgeX = sx < 255 - sx ? sx : 255 - sx;
          const edge = edgeX < edgeY ? edgeX : edgeY;
          if (edge < 11) motif = edge < 3 || (edge >= 6 && edge < 8);
          else if (edge < 22) motif = (sx + sy) % 10 < 4;
          else if (edge < 27) motif = true;
        }
        const shade = (motif ? motifVal : 0.97) + thread + (noise(sx, sy) - 0.5) * 0.045;
        const k = (x + (y << 7)) << 2;
        pixels[k] = clamp255(245 * shade);
        pixels[k + 1] = clamp255(241 * shade);
        pixels[k + 2] = clamp255(229 * shade);
        pixels[k + 3] = 255;
      }
    }
    tex = wrapTexture(pixels, size, true);
    weaveCache.set(key, tex);
  }
  return tex;
}
