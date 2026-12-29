import * as THREE from 'three';

/**
 * Deterministic PRNG (Mulberry32) so procedural textures stay 100% deterministic
 * with zero Math.random() usage (strictly honoring AGENTS.md).
 */
function createSeededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function finalizeTexture(canvas, repeatX, repeatY, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor && 'colorSpace' in tex && THREE.SRGBColorSpace) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  tex.userData = { shared: true };
  return tex;
}

/**
 * Lightweight Procedural CanvasTexture Registry (Step 11).
 * Generated ONCE at startup (128x128 / 256x256, <1MB GPU RAM, zero external images)
 * and shared across all chunks, rocks, woods, and water surfaces for zero extra draw calls.
 */
let _cachedBundle = null;

export function getProceduralTextures() {
  if (_cachedBundle) return _cachedBundle;

  // 1. Terrain Surface Grain + Bump (neutral bright base so vertexColors shine cleanly!)
  const terrainPair = (() => {
    const size = 256;
    const diff = document.createElement('canvas');
    const bump = document.createElement('canvas');
    diff.width = diff.height = size;
    bump.width = bump.height = size;
    const ctx = diff.getContext('2d');
    const bctx = bump.getContext('2d');
    const rand = createSeededRng(11011);

    ctx.fillStyle = '#efefef';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);

    // Organic painterly grass/soil flecks & soft pebble variation
    for (let i = 0; i < 1100; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const w = 2 + rand() * 8;
      const h = 2 + rand() * 6;
      const bright = rand() > 0.48;
      ctx.fillStyle = bright ? 'rgba(255,252,240,0.16)' : 'rgba(65,68,54,0.11)';
      ctx.fillRect(x, y, w, h);
      bctx.fillStyle = bright ? '#9c9c9c' : '#646464';
      bctx.fillRect(x, y, w, h);
    }
    // Fine stipple grain
    for (let i = 0; i < 900; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1 + rand() * 2;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(30,36,28,0.09)';
      ctx.fillRect(x, y, r, r);
    }
    return {
      map: finalizeTexture(diff, 18, 18, true),
      bumpMap: finalizeTexture(bump, 18, 18, false),
    };
  })();

  // 2. Weathered Stone / Cliff / Ruins Grain + Cracks
  const stonePair = (() => {
    const size = 128;
    const diff = document.createElement('canvas');
    const bump = document.createElement('canvas');
    diff.width = diff.height = size;
    bump.width = bump.height = size;
    const ctx = diff.getContext('2d');
    const bctx = bump.getContext('2d');
    const rand = createSeededRng(22023);

    ctx.fillStyle = '#ebebeb';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 520; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const w = 2 + rand() * 9;
      const h = 2 + rand() * 7;
      const bright = rand() > 0.52;
      ctx.fillStyle = bright ? 'rgba(255,255,255,0.16)' : 'rgba(42,46,52,0.16)';
      ctx.fillRect(x, y, w, h);
      bctx.fillStyle = bright ? '#a4a4a4' : '#585858';
      bctx.fillRect(x, y, w, h);
    }
    // Subtle chiselled stone fissures
    ctx.strokeStyle = 'rgba(35,38,44,0.16)';
    bctx.strokeStyle = '#484848';
    ctx.lineWidth = 1;
    bctx.lineWidth = 1;
    for (let i = 0; i < 14; i++) {
      const x0 = rand() * size;
      const y0 = rand() * size;
      const x1 = x0 + (rand() - 0.5) * 38;
      const y1 = y0 + (rand() - 0.5) * 28;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      bctx.beginPath();
      bctx.moveTo(x0, y0);
      bctx.lineTo(x1, y1);
      bctx.stroke();
    }
    return {
      map: finalizeTexture(diff, 2, 2, true),
      bumpMap: finalizeTexture(bump, 2, 2, false),
    };
  })();

  // 3. Timber / Wood Plank Grain
  const woodPair = (() => {
    const size = 128;
    const diff = document.createElement('canvas');
    const bump = document.createElement('canvas');
    diff.width = diff.height = size;
    bump.width = bump.height = size;
    const ctx = diff.getContext('2d');
    const bctx = bump.getContext('2d');
    const rand = createSeededRng(33037);

    ctx.fillStyle = '#efefef';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);

    // Subtle wood fibers along horizontal axis
    for (let i = 0; i < 48; i++) {
      const y = rand() * size;
      const h = 1 + rand() * 3.5;
      const dark = rand() > 0.45;
      ctx.fillStyle = dark ? 'rgba(52,36,22,0.14)' : 'rgba(255,244,224,0.12)';
      ctx.fillRect(0, y, size, h);
      bctx.fillStyle = dark ? '#626262' : '#969696';
      bctx.fillRect(0, y, size, h);
    }
    for (let i = 0; i < 220; i++) {
      const x = rand() * size;
      const y = rand() * size;
      ctx.fillStyle = 'rgba(40,28,16,0.1)';
      ctx.fillRect(x, y, 4 + rand() * 14, 1);
    }
    return {
      map: finalizeTexture(diff, 2, 2, true),
      bumpMap: finalizeTexture(bump, 2, 2, false),
    };
  })();

  // 4. Water Surface Ripple / Caustic Shimmer (animated gently via uv.offset)
  const waterPair = (() => {
    const size = 128;
    const diff = document.createElement('canvas');
    const bump = document.createElement('canvas');
    diff.width = diff.height = size;
    bump.width = bump.height = size;
    const ctx = diff.getContext('2d');
    const bctx = bump.getContext('2d');
    const rand = createSeededRng(44051);

    ctx.fillStyle = '#e8f5fa';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 190; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const w = 8 + rand() * 20;
      const h = 1.5 + rand() * 3;
      const bright = rand() > 0.45;
      ctx.fillStyle = bright ? 'rgba(255,255,255,0.22)' : 'rgba(24,62,84,0.16)';
      ctx.fillRect(x, y, w, h);
      bctx.fillStyle = bright ? '#aaaaaa' : '#585858';
      bctx.fillRect(x, y, w, h);
    }
    return {
      map: finalizeTexture(diff, 14, 14, true),
      bumpMap: finalizeTexture(bump, 14, 14, false),
    };
  })();

  _cachedBundle = {
    terrain: terrainPair,
    stone: stonePair,
    wood: woodPair,
    water: waterPair,
    updateWaterScroll(dt) {
      const dx = dt * 0.032;
      const dz = dt * 0.022;
      waterPair.map.offset.x = (waterPair.map.offset.x + dx) % 1;
      waterPair.map.offset.y = (waterPair.map.offset.y + dz) % 1;
      waterPair.bumpMap.offset.x = (waterPair.bumpMap.offset.x - dx * 0.65 + 1) % 1;
      waterPair.bumpMap.offset.y = (waterPair.bumpMap.offset.y + dz * 0.8) % 1;
    },
  };
  return _cachedBundle;
}
