import * as THREE from 'three';
import { WORLD_CONFIG } from '../config/constants.js';
import { getPalette } from '../config/palettes.js';
import { getProceduralTextures } from './proceduralTextures.js';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(t) {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Deterministic 2D hash in [0, 1) — zero Math.random()
export function hash2D(ix, iz, seed = 1337) {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  n = (n ^ (n >>> 16)) >>> 0;
  return n / 4294967296;
}

export function valueNoise2D(x, z, seed = 1337) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothstep(x - ix);
  const fz = smoothstep(z - iz);

  const a = hash2D(ix, iz, seed);
  const b = hash2D(ix + 1, iz, seed);
  const c = hash2D(ix, iz + 1, seed);
  const d = hash2D(ix + 1, iz + 1, seed);

  return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
}

export function fbm2D(x, z, seed = 1337) {
  let sum = 0;
  let amp = 0.58;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < 3; i++) {
    sum += (valueNoise2D(x * freq, z * freq, seed + i * 97) * 2 - 1) * amp;
    norm += amp;
    amp *= 0.45;
    freq *= 2.08;
  }
  return sum / norm;
}

export function ridgeNoise2D(x, z, seed = 2111) {
  const n1 = 1 - Math.abs(fbm2D(x, z, seed));
  const n2 = 1 - Math.abs(valueNoise2D(x * 2.1, z * 2.1, seed + 173) * 2 - 1);
  return Math.pow(clamp(n1 * 0.72 + n2 * 0.28, 0, 1), 2.15);
}

function pointToSegment(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  let u = 0;
  if (lenSq > 1e-6) {
    u = clamp(((px - ax) * vx + (pz - az) * vz) / lenSq, 0, 1);
  }
  const cx = ax + vx * u;
  const cz = az + vz * u;
  return { dist: Math.hypot(px - cx, pz - cz), u, cx, cz };
}

export function pointToPolyline(px, pz, points) {
  let minDist = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i];
    const [bx, bz] = points[i + 1];
    const { dist } = pointToSegment(px, pz, ax, az, bx, bz);
    if (dist < minDist) minDist = dist;
  }
  return minDist;
}

function pointToElevationPolyline(px, pz, points) {
  let minDist = Infinity;
  let interpY = null;
  for (let i = 0; i < points.length - 1; i++) {
    const pA = points[i];
    const pB = points[i + 1];
    const { dist, u } = pointToSegment(px, pz, pA[0], pA[1], pB[0], pB[1]);
    if (dist < minDist) {
      minDist = dist;
      if (typeof pA[2] === 'number' && typeof pB[2] === 'number') {
        interpY = lerp(pA[2], pB[2], smoothstep(u));
      }
    }
  }
  return { dist: minDist, y: interpY };
}

function computePolylineBounds(points, pad) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const [x, z] = points[i];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad };
}

export function chunkCoordKey(cx, cz) {
  return `${cx},${cz}`;
}

export function worldToChunkCoord(x, z) {
  const s = WORLD_CONFIG.CHUNK_SIZE;
  return [Math.floor((x + s * 0.5) / s), Math.floor((z + s * 0.5) / s)];
}

/**
 * Layer 2 — Terraced & Ridged Macro Terrain Synthesizer with O(1) Baked Heightmap Cache.
 *
 * Startup bakes the entire 1,600x1,600 world into an 801x801 Float32Array heightmap (2u step)
 * plus compact Uint8Array road/shore/water masks.
 * All runtime getHeight(x, z), slope queries, chunk builds & 2D map renders run in O(1)!
 */
export class TerrainEngine {
  constructor() {
    this.macro = null;
    this.chunks = new Map();
    this._normalTmp = new THREE.Vector3();

    // Baked O(1) heightmap & surface masks
    this.bakedHeights = null;
    this.bakedRoad = null;
    this.bakedShore = null;
    this.bakedWater = null;
    this.bakeMinX = -800;
    this.bakeMinZ = -800;
    this.bakeStep = WORLD_CONFIG.HEIGHTMAP_STEP || 2;
    this.bakeCols = 0;
    this.bakeRows = 0;
    // Step 17: Exact terrain mesh vertex grid (step = CHUNK_SIZE / TERRAIN_SEGMENTS = 5.0u)
    // Shared 1:1 by buildChunkTerrainGroup() AND barycentric getGroundHeight() -> ZERO mesh-vs-physics mismatch!
    this.meshHeights = null;
    this.meshStep = WORLD_CONFIG.CHUNK_SIZE / WORLD_CONFIG.TERRAIN_SEGMENTS;
    this.meshCols = 0;
    this.meshRows = 0;
    this.bakeTimeMs = 0;
  }

  setWorldMacro(macro) {
    this.macro = macro;
    this.seed = macro.seed || 202604;
    this._riverBounds = (macro.rivers || []).map((r) =>
      computePolylineBounds(r.points, r.width * 0.5 + (r.bankWidth || 22) + 28)
    );
    this._roadBounds = (macro.roads || []).map((r) =>
      computePolylineBounds(r.points, (r.corridorWidth || 24) + r.width * 0.5 + 16)
    );
    this._bakeHeightmap();
  }

  _bakeHeightmap() {
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    const b = this.macro.bounds;
    const step = WORLD_CONFIG.HEIGHTMAP_STEP || 2;
    const cols = Math.floor((b.maxX - b.minX) / step) + 1;
    const rows = Math.floor((b.maxZ - b.minZ) / step) + 1;
    const total = cols * rows;

    const heights = new Float32Array(total);
    const road = new Uint8Array(total);
    const shore = new Uint8Array(total);
    const water = new Uint8Array(total); // 0=none, 1=river(-0.9), 2=pond(-1.15)

    for (let iz = 0; iz < rows; iz++) {
      const wz = b.minZ + iz * step;
      const rowOff = iz * cols;
      for (let ix = 0; ix < cols; ix++) {
        const wx = b.minX + ix * step;
        const s = this.sampleAnalytic(wx, wz);
        const idx = rowOff + ix;
        heights[idx] = s.height;
        road[idx] = Math.round(clamp(s.roadWeight, 0, 1) * 255);
        shore[idx] = Math.round(clamp(s.shoreWeight, 0, 1) * 255);
        if (s.hasWater) {
          water[idx] = s.waterLevel < -1.0 ? 2 : 1;
        }
      }
    }

    this.bakeMinX = b.minX;
    this.bakeMinZ = b.minZ;
    this.bakeStep = step;
    this.bakeCols = cols;
    this.bakeRows = rows;
    this.bakedHeights = heights;
    this.bakedRoad = road;
    this.bakedShore = shore;
    this.bakedWater = water;

    // Step 17: Pre-bake exact PlaneGeometry vertex grid (5.0u spacing) from the same height buffer
    // so rendered chunk triangles and barycentric getGroundHeight(x, z) match 100% identically!
    const mStep = WORLD_CONFIG.CHUNK_SIZE / WORLD_CONFIG.TERRAIN_SEGMENTS;
    const mCols = Math.floor((b.maxX - b.minX) / mStep) + 1;
    const mRows = Math.floor((b.maxZ - b.minZ) / mStep) + 1;
    const mHeights = new Float32Array(mCols * mRows);
    for (let iz = 0; iz < mRows; iz++) {
      const wz = b.minZ + iz * mStep;
      const rowOff = iz * mCols;
      for (let ix = 0; ix < mCols; ix++) {
        const wx = b.minX + ix * mStep;
        mHeights[rowOff + ix] = this.sampleBakedFast(wx, wz).height;
      }
    }
    this.meshStep = mStep;
    this.meshCols = mCols;
    this.meshRows = mRows;
    this.meshHeights = mHeights;
    this.bakeTimeMs = typeof performance !== 'undefined' ? +(performance.now() - t0).toFixed(1) : 0;
  }

  /**
   * Analytic terrain evaluation (used ONLY once during startup heightmap bake).
   */
  sampleAnalytic(x, z) {
    const macro = this.macro;
    const seed = this.seed || 202604;

    const macroWave = fbm2D(x * 0.0028, z * 0.0028, seed) * 0.5 + 0.5;
    const detailRoll = valueNoise2D(x * 0.011, z * 0.011, seed + 401);
    const ridge = ridgeNoise2D(x * 0.0036, z * 0.0036, seed + 733);

    const distFromRiverAxis = Math.abs(x - 85);
    const valleySuppression = smoothstep(1 - distFromRiverAxis / 185) * 0.34;
    const southBasinSuppression = smoothstep((z - 120) / 360) * 0.24;
    const westHighland = smoothstep((-x - 180) / 480) * 0.34;
    const northHighland = smoothstep((-z - 220) / 480) * 0.26;
    const eastPlateauBias = smoothstep((x - 190) / 260) * 0.22;

    const e = clamp(
      macroWave * 0.56 +
        ridge * 0.36 +
        westHighland +
        northHighland +
        eastPlateauBias -
        valleySuppression -
        southBasinSuppression,
      0,
      1
    );

    const tier1 = smoothstep((e - 0.32) / 0.165);
    const tier2 = smoothstep((e - 0.69) / 0.125);

    const basinBase = 1.5 + detailRoll * 2.4 + macroWave * 1.1;
    const midPlateauLift = tier1 * (17.5 + detailRoll * 3.2 + macroWave * 2.8);
    const highCliffLift = tier2 * (21.5 + ridge * 17.5 + detailRoll * 2.5);

    let h = basinBase + midPlateauLift + highCliffLift;
    let roadWeight = 0;
    let riverWeight = 0;
    let shoreWeight = 0;
    let hasWater = false;
    let waterLevel = -Infinity;

    if (!macro) {
      return { height: h, roadWeight, riverWeight, shoreWeight, hasWater, waterLevel };
    }

    // Road Corridors (AABB-culled)
    const roads = macro.roads || [];
    for (let ri = 0; ri < roads.length; ri++) {
      const rb = this._roadBounds[ri];
      if (x < rb.minX || x > rb.maxX || z < rb.minZ || z > rb.maxZ) continue;
      const road = roads[ri];
      const { dist, y: roadY } = pointToElevationPolyline(x, z, road.points);
      const halfW = road.width * 0.5;
      const corridor = road.corridorWidth || 22;

      if (roadY !== null && dist < halfW + corridor) {
        const passT =
          dist <= halfW + 2.5
            ? 1
            : smoothstep(1 - (dist - (halfW + 2.5)) / Math.max(1, corridor - 2.5));
        h = lerp(h, roadY, passT);
      }

      if (dist < halfW + 2.6) {
        const paintT = dist <= halfW ? 1 : smoothstep(1 - (dist - halfW) / 2.6);
        roadWeight = Math.max(roadWeight, paintT);
      }
    }

    // POI Pads
    const pois = macro.pois || [];
    for (let i = 0; i < pois.length; i++) {
      const poi = pois[i];
      if (!poi.padRadius || typeof poi.targetY !== 'number') continue;
      const d = Math.hypot(x - poi.x, z - poi.z);
      const outer = poi.padRadius + (poi.padBlend || 34);
      if (d >= outer) continue;
      const t =
        d <= poi.padRadius ? 1 : smoothstep(1 - (d - poi.padRadius) / Math.max(1, outer - poi.padRadius));
      h = lerp(h, poi.targetY, t);
    }

    // Shallow Ponds
    const ponds = macro.ponds || [];
    for (let i = 0; i < ponds.length; i++) {
      const pond = ponds[i];
      const d = Math.hypot(x - pond.x, z - pond.z);
      if (d >= pond.radius) continue;
      const flat = pond.flatRadius || 16;
      const t = d <= flat ? 1 : smoothstep(1 - (d - flat) / Math.max(1, pond.radius - flat));
      const floorY = (pond.waterLevel ?? -1.15) - 0.55;
      h = lerp(h, floorY, t);
      shoreWeight = Math.max(shoreWeight, t);
      if (d <= (pond.waterRadius || pond.radius * 0.65)) {
        hasWater = true;
        waterLevel = Math.max(waterLevel, pond.waterLevel ?? -1.15);
      }
    }

    // Rivers (AABB-culled) — Single continuous S-curve profile from riverbed to bank (ZERO cliff ledge!)
    const rivers = macro.rivers || [];
    for (let ri = 0; ri < rivers.length; ri++) {
      const rb = this._riverBounds[ri];
      if (x < rb.minX || x > rb.maxX || z < rb.minZ || z > rb.maxZ) continue;
      const river = rivers[ri];
      const d = pointToPolyline(x, z, river.points);
      const halfW = river.width * 0.5;
      const outer = halfW + Math.max(24, river.bankWidth || 24);
      if (d >= outer) continue;

      const waterY = river.waterLevel ?? -0.9;
      const bedY = waterY - Math.min(1.25, (river.depth ?? 2.2) * 0.52);
      const innerFlat = halfW * 0.42;

      // Continuous smoothstep across the ENTIRE channel + bank so max bank slope stays gentle (<18 deg)
      const channelT =
        d <= innerFlat
          ? 1
          : smoothstep(1 - (d - innerFlat) / Math.max(1, outer - innerFlat));
      const bankLimit = waterY + 2.4;
      const baseForRiver = Math.min(h, lerp(h, bankLimit, channelT * 0.75));
      h = lerp(baseForRiver, bedY, channelT);

      shoreWeight = Math.max(shoreWeight, clamp(channelT * 1.25, 0, 1));
      if (d <= halfW + 2.5) {
        riverWeight = Math.max(riverWeight, channelT);
        roadWeight = 0;
        hasWater = true;
        waterLevel = Math.max(waterLevel, waterY);
      }
    }

    // Bridge approach embankments
    const bridges = macro.bridges || [];
    for (let i = 0; i < bridges.length; i++) {
      const b = bridges[i];
      const yaw = b.yaw || 0;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const relX = x - b.x;
      const relZ = z - b.z;
      const lx = relX * cos - relZ * sin;
      const lz = relX * sin + relZ * cos;

      const halfL = b.length * 0.5;
      const halfW = b.width * 0.5;
      const absZ = Math.abs(lz);
      const absX = Math.abs(lx);
      if (absZ >= halfL - 3 && absZ <= halfL + 16 && absX <= halfW + 10) {
        const endY = (b.deckY ?? 2.3) - 1.15;
        const zT =
          absZ <= halfL + 2
            ? smoothstep((absZ - (halfL - 3)) / 5)
            : smoothstep(1 - (absZ - (halfL + 2)) / 14);
        const xT = absX <= halfW + 1 ? 1 : smoothstep(1 - (absX - (halfW + 1)) / 9);
        h = lerp(h, endY, zT * xT);
      }
    }

    return { height: h, roadWeight, riverWeight, shoreWeight, hasWater, waterLevel };
  }

  /**
   * O(1) Baked Surface Sample (for chunk building & 2D map rendering without re-running noise).
   */
  sampleBakedFast(x, z) {
    const cols = this.bakeCols;
    const rows = this.bakeRows;
    const gx = clamp((x - this.bakeMinX) / this.bakeStep, 0, cols - 1.0001);
    const gz = clamp((z - this.bakeMinZ) / this.bakeStep, 0, rows - 1.0001);
    const ix = gx | 0;
    const iz = gz | 0;
    const fx = gx - ix;
    const fz = gz - iz;
    const i00 = iz * cols + ix;
    const i10 = i00 + 1;
    const i01 = i00 + cols;
    const i11 = i01 + 1;

    const bh = this.bakedHeights;
    const h0 = bh[i00] + (bh[i10] - bh[i00]) * fx;
    const h1 = bh[i01] + (bh[i11] - bh[i01]) * fx;
    const height = h0 + (h1 - h0) * fz;

    const nearIdx = (Math.round(gz) * cols) + Math.round(gx);
    const wFlag = this.bakedWater[nearIdx];
    return {
      height,
      roadWeight: this.bakedRoad[nearIdx] / 255,
      shoreWeight: this.bakedShore[nearIdx] / 255,
      hasWater: wFlag > 0,
      waterLevel: wFlag === 2 ? -1.15 : wFlag === 1 ? -0.9 : -Infinity,
    };
  }

  getBridgeDeckHeight(x, z) {
    const bridges = this.macro?.bridges;
    if (!bridges) return -Infinity;
    let best = -Infinity;
    for (let i = 0; i < bridges.length; i++) {
      const b = bridges[i];
      // Fast coarse reject before trig
      if (Math.abs(x - b.x) > 26 || Math.abs(z - b.z) > 26) continue;
      const yaw = b.yaw || 0;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const relX = x - b.x;
      const relZ = z - b.z;
      const lx = relX * cos - relZ * sin;
      const lz = relX * sin + relZ * cos;

      const halfL = b.length * 0.5;
      const halfW = b.width * 0.5;
      if (Math.abs(lx) <= halfW + 0.35 && Math.abs(lz) <= halfL) {
        const u = clamp(Math.abs(lz) / halfL, 0, 1);
        const arch = Math.cos(u * Math.PI * 0.5) * 1.45;
        const deckY = (b.deckY ?? 2.3) - 1.15 + arch;
        if (deckY > best) best = deckY;
      }
    }
    return best;
  }

  /**
   * Step 17: Exact PlaneGeometry Barycentric Triangle Interpolation over the shared
   * 5.0u terrain mesh vertex buffer (`this.meshHeights`).
   *
   * Matches Three.js PlaneGeometry (rotated -PI/2 around X) triangle diagonal split:
   *   a=(0,0), b=(0,1), c=(1,1), d=(1,0)
   *   Tri 1 (fx + fz <= 1): (a, b, d) -> h = h00 + (h10 - h00)*fx + (h01 - h00)*fz
   *   Tri 2 (fx + fz >  1): (b, c, d) -> h = h11 + (h01 - h11)*(1-fx) + (h10 - h11)*(1-fz)
   * Guarantees 0.000u vertical error between rendered terrain mesh and character grounding!
   */
  getGroundHeight(x, z) {
    if (!this.meshHeights) {
      return this.sampleAnalytic(x, z).height;
    }
    const cols = this.meshCols;
    const rows = this.meshRows;
    const gx = clamp((x - this.bakeMinX) / this.meshStep, 0, cols - 1.00001);
    const gz = clamp((z - this.bakeMinZ) / this.meshStep, 0, rows - 1.00001);
    const ix = gx | 0;
    const iz = gz | 0;
    const fx = gx - ix;
    const fz = gz - iz;

    const i00 = iz * cols + ix;
    const i10 = i00 + 1;
    const i01 = i00 + cols;
    const i11 = i01 + 1;
    const mh = this.meshHeights;

    const h00 = mh[i00];
    const h10 = mh[i10];
    const h01 = mh[i01];
    const h11 = mh[i11];

    if (fx + fz <= 1.0) {
      return h00 + (h10 - h00) * fx + (h01 - h00) * fz;
    }
    return h11 + (h01 - h11) * (1.0 - fx) + (h10 - h11) * (1.0 - fz);
  }

  getMeshVertexHeight(wx, wz) {
    if (!this.meshHeights) return this.sampleAnalytic(wx, wz).height;
    const ix = clamp(Math.round((wx - this.bakeMinX) / this.meshStep), 0, this.meshCols - 1);
    const iz = clamp(Math.round((wz - this.bakeMinZ) / this.meshStep), 0, this.meshRows - 1);
    return this.meshHeights[iz * this.meshCols + ix];
  }

  getHeight(x, z) {
    const ground = this.getGroundHeight(x, z);
    const bridge = this.getBridgeDeckHeight(x, z);
    return bridge > ground ? bridge : ground;
  }

  getNormal(x, z, target = this._normalTmp) {
    const eps = 1.0;
    const hL = this.getHeight(x - eps, z);
    const hR = this.getHeight(x + eps, z);
    const hD = this.getHeight(x, z - eps);
    const hU = this.getHeight(x, z + eps);
    target.set(hL - hR, 2 * eps, hD - hU).normalize();
    return target;
  }

  getSlopeDeg(x, z) {
    const n = this.getNormal(x, z, this._normalTmp);
    return Math.acos(clamp(n.y, -1, 1)) * 57.29578;
  }

  getExclusionInfo(x, z) {
    const macro = this.macro;
    let distToRoad = Infinity;
    let distToRiver = Infinity;
    let distToPond = Infinity;
    let inPoiClear = false;

    if (!macro) return { distToRoad, distToRiver, distToPond, inPoiClear };

    const roads = macro.roads || [];
    for (let i = 0; i < roads.length; i++) {
      const d = pointToPolyline(x, z, roads[i].points) - roads[i].width * 0.5;
      if (d < distToRoad) distToRoad = d;
    }
    const rivers = macro.rivers || [];
    for (let i = 0; i < rivers.length; i++) {
      const d = pointToPolyline(x, z, rivers[i].points) - rivers[i].width * 0.5;
      if (d < distToRiver) distToRiver = d;
    }
    const ponds = macro.ponds || [];
    for (let i = 0; i < ponds.length; i++) {
      const d = Math.hypot(x - ponds[i].x, z - ponds[i].z) - (ponds[i].waterRadius || 30);
      if (d < distToPond) distToPond = d;
    }
    const pois = macro.pois || [];
    for (let i = 0; i < pois.length; i++) {
      const clearR = pois[i].clearRadius ?? 30;
      if (Math.hypot(x - pois[i].x, z - pois[i].z) < clearR) {
        inPoiClear = true;
        break;
      }
    }
    const bridges = macro.bridges || [];
    for (let i = 0; i < bridges.length; i++) {
      if (Math.hypot(x - bridges[i].x, z - bridges[i].z) < bridges[i].length * 0.7) {
        inPoiClear = true;
        break;
      }
    }

    return { distToRoad, distToRiver, distToPond, inPoiClear };
  }

  isValidMonsterGround(x, z, opts = {}) {
    const macro = this.macro;
    if (!macro) return { valid: false, reason: 'no_macro' };

    const margin = opts.edgeMargin ?? 36;
    const b = macro.bounds;
    if (x < b.minX + margin || x > b.maxX - margin || z < b.minZ + margin || z > b.maxZ - margin) {
      return { valid: false, reason: 'out_of_bounds' };
    }

    const s = this.sampleBakedFast(x, z);
    if (s.hasWater || s.height < 0.45) {
      return { valid: false, reason: 'water_or_low' };
    }
    if (s.height > (opts.maxElevation ?? 34)) {
      return { valid: false, reason: 'high_cliff_peak' };
    }

    if (this.getBridgeDeckHeight(x, z) > -Infinity) {
      return { valid: false, reason: 'bridge' };
    }

    const excl = this.getExclusionInfo(x, z);
    if (excl.distToRoad < (opts.roadClearance ?? 11)) {
      return { valid: false, reason: 'road' };
    }
    if (excl.distToRiver < (opts.riverClearance ?? 15)) {
      return { valid: false, reason: 'river_bank' };
    }
    if (excl.distToPond < (opts.pondClearance ?? 16)) {
      return { valid: false, reason: 'pond_bank' };
    }

    for (const poi of macro.pois || []) {
      const safeR = poi.bonfire ? (opts.bonfireClearance ?? 64) : (opts.poiClearance ?? 54);
      if (Math.hypot(x - poi.x, z - poi.z) < safeR) {
        return { valid: false, reason: 'poi_or_sanctuary' };
      }
      if (poi.bonfire && Math.hypot(x - poi.bonfire.x, z - poi.bonfire.z) < (opts.bonfireClearance ?? 64)) {
        return { valid: false, reason: 'bonfire_sanctuary' };
      }
    }

    const slopeDeg = this.getSlopeDeg(x, z);
    if (slopeDeg > (opts.maxSlopeDeg ?? 21)) {
      return { valid: false, reason: 'too_steep' };
    }

    return { valid: true, y: s.height, slopeDeg };
  }

  /**
   * Builds a flat-shaded 160x160 terrain chunk directly from the O(1) baked heightmap!
   */
  buildChunkTerrainGroup(cx, cz) {
    const size = WORLD_CONFIG.CHUNK_SIZE;
    const segments = WORLD_CONFIG.TERRAIN_SEGMENTS;
    const centerX = cx * size;
    const centerZ = cz * size;
    const key = chunkCoordKey(cx, cz);
    const palette = getPalette(this.macro?.palette || 'dawnMeadow');

    const geom = new THREE.PlaneGeometry(size, size, segments, segments);
    geom.rotateX(-Math.PI / 2);

    const pos = geom.attributes.position;
    const count = pos.count;
    const heights = new Float32Array(count);
    const roadW = new Float32Array(count);
    const shoreW = new Float32Array(count);
    let chunkHasWater = false;
    let chunkWaterY = -0.9;

    for (let i = 0; i < count; i++) {
      const wx = centerX + pos.getX(i);
      const wz = centerZ + pos.getZ(i);
      const s = this.sampleBakedFast(wx, wz);
      const vh = this.getMeshVertexHeight(wx, wz);
      pos.setY(i, vh);
      heights[i] = vh;
      roadW[i] = s.roadWeight;
      shoreW[i] = s.shoreWeight;
      if (s.hasWater) {
        chunkHasWater = true;
        chunkWaterY = Math.max(chunkWaterY, s.waterLevel);
      }
    }

    this.chunks.set(key, {
      minX: centerX - size * 0.5,
      minZ: centerZ - size * 0.5,
      size,
    });

    // Compute seamless world-continuous vertex normals from the global 801x801 baked heightmap
    // so adjacent chunks have identical normals across 160u borders (zero shading seam!)
    const normArray = new Float32Array(count * 3);
    const nTmp = this._normalTmp;
    for (let i = 0; i < count; i++) {
      const wx = centerX + pos.getX(i);
      const wz = centerZ + pos.getZ(i);
      this.getNormal(wx, wz, nTmp);
      normArray[i * 3] = nTmp.x;
      normArray[i * 3 + 1] = nTmp.y;
      normArray[i * 3 + 2] = nTmp.z;
    }
    geom.setAttribute('normal', new THREE.BufferAttribute(normArray, 3));
    const normals = geom.attributes.normal;

    const colors = new Float32Array(count * 3);
    const cGrassLow = new THREE.Color(palette.grassLow);
    const cGrassMid = new THREE.Color(palette.grassMid);
    const cGrassHigh = new THREE.Color(palette.grassHigh);
    const cCliffBrown = new THREE.Color(palette.cliffBrown ?? 0x7a6f62);
    const cCliffRock = new THREE.Color(palette.cliffRock);
    const cCliffDark = new THREE.Color(palette.cliffDark);
    const cRoad = new THREE.Color(palette.roadDirt);
    const cShore = new THREE.Color(palette.shoreSand);
    const tmp = new THREE.Color();
    const rockTmp = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const y = heights[i];
      const ny = clamp(normals.getY(i), 0, 1);
      const slopeDeg = Math.acos(ny) * 57.29578;

      if (y < 8.0) {
        tmp.copy(cGrassLow).lerp(cGrassMid, smoothstep((y + 1.0) / 9.0));
      } else {
        tmp.copy(cGrassMid).lerp(cGrassHigh, smoothstep((y - 8.0) / 20.0));
      }

      if (shoreW[i] > 0.05) {
        tmp.lerp(cShore, clamp(shoreW[i] * 0.78, 0, 0.78));
      }

      if (roadW[i] > 0.02) {
        tmp.lerp(cRoad, clamp(roadW[i] * 0.88, 0, 0.88));
      }

      // 22 deg+ Slope Cliff Vertex Coloring
      const slopeBlend = smoothstep((slopeDeg - 18.0) / 8.5);
      const highCragBlend = smoothstep((y - 36.0) / 14.0) * 0.85;
      const totalRock = clamp(Math.max(slopeBlend, highCragBlend), 0, 1);

      if (totalRock > 0.02) {
        rockTmp.copy(cCliffBrown).lerp(cCliffRock, smoothstep((y - 10) / 26));
        rockTmp.lerp(cCliffDark, smoothstep((slopeDeg - 34) / 18));
        tmp.lerp(rockTmp, totalRock);
      }

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    // Shared Terrain & Water Materials (Smooth vertex normals on terrain to remove blocky hill facets!)
    if (!this._sharedTerrainMat) {
      const tex = getProceduralTextures();
      this._sharedTerrainMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: false,
        map: tex.terrain.map,
        bumpMap: tex.terrain.bumpMap,
        bumpScale: 0.16,
        roughness: 0.92,
        metalness: 0.02,
      });
      this._sharedTerrainMat.userData = { shared: true };

      this._sharedWaterMat = new THREE.MeshStandardMaterial({
        color: palette.water,
        flatShading: true,
        map: tex.water.map,
        bumpMap: tex.water.bumpMap,
        bumpScale: 0.12,
        roughness: 0.2,
        metalness: 0.18,
        transparent: true,
        opacity: 0.85,
      });
      this._sharedWaterMat.userData = { shared: true };
    }

    const terrainMesh = new THREE.Mesh(geom, this._sharedTerrainMat);
    terrainMesh.position.set(centerX, 0, centerZ);
    terrainMesh.receiveShadow = true;

    const group = new THREE.Group();
    group.add(terrainMesh);

    if (chunkHasWater) {
      const waterGeom = new THREE.PlaneGeometry(size, size, 1, 1);
      waterGeom.rotateX(-Math.PI / 2);
      const waterMesh = new THREE.Mesh(waterGeom, this._sharedWaterMat);
      waterMesh.position.set(centerX, chunkWaterY, centerZ);
      waterMesh.receiveShadow = true;
      group.add(waterMesh);
    }

    return group;
  }

  unloadChunk(key) {
    this.chunks.delete(key);
  }
}
