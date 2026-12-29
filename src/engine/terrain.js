import * as THREE from 'three';
import { WORLD_CONFIG } from '../config/constants.js';
import { getPalette } from '../config/palettes.js';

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

export function chunkCoordKey(cx, cz) {
  return `${cx},${cz}`;
}

export function worldToChunkCoord(x, z) {
  const s = WORLD_CONFIG.CHUNK_SIZE;
  return [Math.floor((x + s * 0.5) / s), Math.floor((z + s * 0.5) / s)];
}

/**
 * Layer 2 — Deterministic Macro Terrain Synthesizer.
 * Synthesizes wide rolling open-world plains from Macro Blueprint:
 * - Long-wavelength deterministic fBm rolling hills + macro foothill/coast slope
 * - Automatic River Spline riverbed carving + continuous chunk water surface
 * - Automatic Pond depression carving
 * - Automatic Road spline grading + dirt path vertex colors
 * - Automatic POI pad flattening
 * - Walkable arched Bridge decks spanning rivers
 */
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

export class TerrainEngine {
  constructor() {
    this.macro = null;
    this.chunks = new Map(); // chunkKey -> { heights, segments, minX, minZ, size }
    this._normalTmp = new THREE.Vector3();
  }

  setWorldMacro(macro) {
    this.macro = macro;
    this.seed = macro.seed || 202604;
    // Precompute padded AABBs for fast-path spatial culling in sampleAnalytic
    this._riverBounds = (macro.rivers || []).map((r) =>
      computePolylineBounds(r.points, r.width * 0.5 + (r.bankWidth || 20) + 18)
    );
    this._roadBounds = (macro.roads || []).map((r) =>
      computePolylineBounds(r.points, r.width * 0.5 + 18)
    );
  }

  /**
   * Computes exact analytic ground elevation & surface weights at world (x, z).
   */
  sampleAnalytic(x, z) {
    const macro = this.macro;
    const seed = this.seed || 202604;

    // 1. Wide rolling plains topography (always above river waterLevel=-0.9 outside carved waterways!)
    const broadHills = (fbm2D(x * 0.0038, z * 0.0038, seed) * 0.5 + 0.5) * 8.8;
    const midRoll = valueNoise2D(x * 0.0105, z * 0.0105, seed + 401) * 2.1;

    // Macro regional elevation slope matching map.png:
    // rises gently toward Western mountains (x < -280) and Northern highlands (z < -380),
    // softens toward Eastern coastal lowlands (x > 460)
    const westRise = smoothstep((-x - 260) / 560) * 14.5;
    const northRise = smoothstep((-z - 380) / 480) * 7.5;
    const eastCoastDip = smoothstep((x - 460) / 380) * -0.9;

    let h = 1.4 + broadHills + midRoll + westRise + northRise + eastCoastDip;
    let roadWeight = 0;
    let riverWeight = 0;
    let shoreWeight = 0;
    let rockWeight = smoothstep((-x - 440) / 360) * 0.55;
    let hasWater = false;
    let waterLevel = -Infinity;

    if (!macro) {
      return { height: h, roadWeight, riverWeight, shoreWeight, rockWeight, hasWater, waterLevel };
    }

    // 2. Auto-flatten POI pads (so towns, windmill, camps & boss arena sit cleanly)
    for (const poi of macro.pois || []) {
      if (!poi.padRadius || typeof poi.targetY !== 'number') continue;
      const d = Math.hypot(x - poi.x, z - poi.z);
      const outer = poi.padRadius + (poi.padBlend || 24);
      if (d >= outer) continue;
      const t = d <= poi.padRadius ? 1 : smoothstep(1 - (d - poi.padRadius) / Math.max(1, outer - poi.padRadius));
      h = lerp(h, poi.targetY, t);
    }

    // 3. Auto-carve shallow ponds
    for (const pond of macro.ponds || []) {
      const d = Math.hypot(x - pond.x, z - pond.z);
      if (d >= pond.radius) continue;
      const flat = pond.flatRadius || 16;
      const t = d <= flat ? 1 : smoothstep(1 - (d - flat) / Math.max(1, pond.radius - flat));
      const floorY = (pond.waterLevel ?? -1.1) - 0.55;
      h = lerp(h, floorY, t);
      shoreWeight = Math.max(shoreWeight, t);
      if (d <= (pond.waterRadius || pond.radius * 0.65)) {
        hasWater = true;
        waterLevel = Math.max(waterLevel, pond.waterLevel ?? -1.1);
      }
    }

    // 4. Auto-carve river splines & gentle riverbanks (AABB-culled fast path)
    const rivers = macro.rivers || [];
    for (let ri = 0; ri < rivers.length; ri++) {
      const rb = this._riverBounds[ri];
      if (x < rb.minX || x > rb.maxX || z < rb.minZ || z > rb.maxZ) continue;
      const river = rivers[ri];
      const d = pointToPolyline(x, z, river.points);
      const halfW = river.width * 0.5;
      const outer = halfW + (river.bankWidth || 16);
      if (d >= outer) continue;

      const bedY = (river.waterLevel ?? -0.9) - (river.depth ?? 2.2) * 0.52;
      if (d <= halfW) {
        const innerT = smoothstep(1 - d / Math.max(1, halfW));
        h = lerp(h, bedY, 0.72 + innerT * 0.28);
        riverWeight = Math.max(riverWeight, 1);
        shoreWeight = Math.max(shoreWeight, 1);
        hasWater = true;
        waterLevel = Math.max(waterLevel, river.waterLevel ?? -0.9);
      } else {
        const bankT = smoothstep(1 - (d - halfW) / Math.max(1, outer - halfW));
        const bankTarget = (river.waterLevel ?? -0.9) + 1.8;
        h = lerp(h, Math.min(h, bankTarget), bankT * 0.75);
        shoreWeight = Math.max(shoreWeight, bankT * 0.82);
        if (d <= halfW + 4) {
          hasWater = true;
          waterLevel = Math.max(waterLevel, river.waterLevel ?? -0.9);
        }
      }
    }

    // 5. Smooth bridge approach embankments (flush zero-step ramp onto each wooden bridge!)
    for (const b of macro.bridges || []) {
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
        const zT = absZ <= halfL + 2
          ? smoothstep((absZ - (halfL - 3)) / 5)
          : smoothstep(1 - (absZ - (halfL + 2)) / 14);
        const xT = absX <= halfW + 1 ? 1 : smoothstep(1 - (absX - (halfW + 1)) / 9);
        h = lerp(h, endY, zT * xT);
      }
    }

    // 6. Auto-grade dirt roads (AABB-culled fast path)
    const roads = macro.roads || [];
    for (let ri = 0; ri < roads.length; ri++) {
      const rb = this._roadBounds[ri];
      if (x < rb.minX || x > rb.maxX || z < rb.minZ || z > rb.maxZ) continue;
      const road = roads[ri];
      const d = pointToPolyline(x, z, road.points);
      const halfW = road.width * 0.5;
      const edge = 2.4;
      if (d >= halfW + edge) continue;
      const t = d <= halfW ? 1 : smoothstep(1 - (d - halfW) / edge);
      if (riverWeight < 0.7) {
        roadWeight = Math.max(roadWeight, t);
        h -= midRoll * t * 0.45;
      }
    }

    return { height: h, roadWeight, riverWeight, shoreWeight, rockWeight, hasWater, waterLevel };
  }

  /**
   * Returns bridge deck height if (x, z) lies on a walkable bridge, else -Infinity.
   */
  getBridgeDeckHeight(x, z) {
    if (!this.macro?.bridges) return -Infinity;
    let best = -Infinity;
    for (const b of this.macro.bridges) {
      const yaw = b.yaw || 0;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const relX = x - b.x;
      const relZ = z - b.z;
      // Local Z runs along bridge length, local X across bridge width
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
   * Raw triangle-matched terrain ground height (without bridge override).
   */
  getGroundHeight(x, z) {
    const [cx, cz] = worldToChunkCoord(x, z);
    const chunk = this.chunks.get(chunkCoordKey(cx, cz));
    if (!chunk) {
      return this.sampleAnalytic(x, z).height;
    }

    const { heights, segments, minX, minZ, size } = chunk;
    const gx = clamp(((x - minX) / size) * segments, 0, segments - 1e-5);
    const gz = clamp(((z - minZ) / size) * segments, 0, segments - 1e-5);
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;
    const stride = segments + 1;

    const hA = heights[iz * stride + ix];
    const hB = heights[(iz + 1) * stride + ix];
    const hC = heights[(iz + 1) * stride + (ix + 1)];
    const hD = heights[iz * stride + (ix + 1)];

    if (fx + fz <= 1) {
      return hA + fx * (hD - hA) + fz * (hB - hA);
    }
    return hC + (1 - fx) * (hB - hC) + (1 - fz) * (hD - hC);
  }

  /**
   * Walkable surface height (terrain ground + arched bridge decks).
   */
  getHeight(x, z) {
    const ground = this.getGroundHeight(x, z);
    const bridge = this.getBridgeDeckHeight(x, z);
    return bridge > ground ? bridge : ground;
  }

  getNormal(x, z, target = this._normalTmp) {
    const eps = 0.85;
    const hL = this.getHeight(x - eps, z);
    const hR = this.getHeight(x + eps, z);
    const hD = this.getHeight(x, z - eps);
    const hU = this.getHeight(x, z + eps);
    target.set(hL - hR, 2 * eps, hD - hU).normalize();
    return target;
  }

  getSlopeDeg(x, z) {
    const n = this.getNormal(x, z, this._normalTmp);
    return (Math.acos(clamp(n.y, -1, 1)) * 180) / Math.PI;
  }

  /**
   * Explicit "Valid Monster Ground" predicate:
   * Guarantees roaming/PCG monsters ONLY spawn on dry, gentle, walkable meadow ground —
   * never inside rivers, ponds, bridges, steep cliffs, main roads, bonfire sanctuaries, or handcrafted POIs.
   */
  isValidMonsterGround(x, z, opts = {}) {
    const macro = this.macro;
    if (!macro) return { valid: false, reason: 'no_macro' };

    const margin = opts.edgeMargin ?? 36;
    const b = macro.bounds;
    if (x < b.minX + margin || x > b.maxX - margin || z < b.minZ + margin || z > b.maxZ - margin) {
      return { valid: false, reason: 'out_of_bounds' };
    }

    const s = this.sampleAnalytic(x, z);
    if (s.hasWater || s.riverWeight > 0.02 || s.height < 0.45) {
      return { valid: false, reason: 'water_or_low' };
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

    // Keep Bonfire sanctuaries & handcrafted POIs clear of random field packs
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
    if (slopeDeg > (opts.maxSlopeDeg ?? 23)) {
      return { valid: false, reason: 'too_steep' };
    }

    return { valid: true, y: s.height, slopeDeg };
  }

  /**
   * Exclusion query for Layer 3 BiomePCG (keeps roads, rivers, ponds & POIs crisp and uncluttered).
   */
  getExclusionInfo(x, z) {
    const macro = this.macro;
    let distToRoad = Infinity;
    let distToRiver = Infinity;
    let distToPond = Infinity;
    let inPoiClear = false;

    if (!macro) return { distToRoad, distToRiver, distToPond, inPoiClear };

    for (const road of macro.roads || []) {
      const d = pointToPolyline(x, z, road.points) - road.width * 0.5;
      if (d < distToRoad) distToRoad = d;
    }
    for (const river of macro.rivers || []) {
      const d = pointToPolyline(x, z, river.points) - river.width * 0.5;
      if (d < distToRiver) distToRiver = d;
    }
    for (const pond of macro.ponds || []) {
      const d = Math.hypot(x - pond.x, z - pond.z) - (pond.waterRadius || 30);
      if (d < distToPond) distToPond = d;
    }
    for (const poi of macro.pois || []) {
      const clearR = poi.clearRadius ?? 30;
      if (Math.hypot(x - poi.x, z - poi.z) < clearR) {
        inPoiClear = true;
        break;
      }
    }
    for (const b of macro.bridges || []) {
      if (Math.hypot(x - b.x, z - b.z) < b.length * 0.7) {
        inPoiClear = true;
        break;
      }
    }

    return { distToRoad, distToRiver, distToPond, inPoiClear };
  }

  /**
   * Builds a flat-shaded vertex-colored 160x160 terrain chunk + chunk river/pond water surface.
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
    const samples = new Array(count);
    let chunkHasWater = false;
    let chunkWaterY = -0.9;

    for (let i = 0; i < count; i++) {
      const wx = centerX + pos.getX(i);
      const wz = centerZ + pos.getZ(i);
      const s = this.sampleAnalytic(wx, wz);
      pos.setY(i, s.height);
      heights[i] = s.height;
      samples[i] = s;
      if (s.hasWater) {
        chunkHasWater = true;
        chunkWaterY = Math.max(chunkWaterY, s.waterLevel);
      }
    }

    this.chunks.set(key, {
      heights,
      segments,
      minX: centerX - size * 0.5,
      minZ: centerZ - size * 0.5,
      size,
    });

    geom.computeVertexNormals();
    const normals = geom.attributes.normal;

    const colors = new Float32Array(count * 3);
    const cGrassLow = new THREE.Color(palette.grassLow);
    const cGrassMid = new THREE.Color(palette.grassMid);
    const cGrassHigh = new THREE.Color(palette.grassHigh);
    const cCliff = new THREE.Color(palette.cliffRock);
    const cCliffDark = new THREE.Color(palette.cliffDark);
    const cRoad = new THREE.Color(palette.roadDirt);
    const cShore = new THREE.Color(palette.shoreSand);
    const tmp = new THREE.Color();
    const rockTmp = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const y = heights[i];
      const ny = normals.getY(i);
      const slope = 1 - clamp(ny, 0, 1);
      const s = samples[i];

      if (y < 2.0) {
        tmp.copy(cGrassLow).lerp(cGrassMid, smoothstep((y + 1.5) / 3.5));
      } else {
        tmp.copy(cGrassMid).lerp(cGrassHigh, smoothstep((y - 2.0) / 14.0));
      }

      if (s.shoreWeight > 0.05) {
        tmp.lerp(cShore, clamp(s.shoreWeight * 0.78, 0, 0.78));
      }

      if (s.roadWeight > 0.02) {
        tmp.lerp(cRoad, clamp(s.roadWeight * 0.88, 0, 0.88));
      }

      const slopeRock = smoothstep((slope - 0.11) / 0.16);
      const totalRock = clamp(Math.max(slopeRock, s.rockWeight * smoothstep((y - 11) / 10)), 0, 1);
      if (totalRock > 0.02) {
        rockTmp.copy(cCliff).lerp(cCliffDark, smoothstep((slope - 0.24) / 0.25));
        tmp.lerp(rockTmp, totalRock);
      }

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const terrainMesh = new THREE.Mesh(
      geom,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.94,
        metalness: 0.02,
      })
    );
    terrainMesh.position.set(centerX, 0, centerZ);
    terrainMesh.receiveShadow = true;

    const group = new THREE.Group();
    group.add(terrainMesh);

    // If river or pond flows through this chunk, add a clean flat water plane at waterLevel
    if (chunkHasWater) {
      const waterGeom = new THREE.PlaneGeometry(size, size, 1, 1);
      waterGeom.rotateX(-Math.PI / 2);
      const waterMat = new THREE.MeshStandardMaterial({
        color: palette.water,
        flatShading: true,
        roughness: 0.25,
        metalness: 0.12,
        transparent: true,
        opacity: 0.84,
      });
      const waterMesh = new THREE.Mesh(waterGeom, waterMat);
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
