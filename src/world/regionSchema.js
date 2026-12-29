import { WORLD_CONFIG } from '../config/constants.js';

/**
 * Normalizes and validates a Region Blueprint.
 * Region blueprints author coordinates in local region space [-80, +80],
 * and this helper produces world-space coordinates for seamless horizontal expansion.
 */
export function getRegionKey(rx, rz) {
  return `${rx},${rz}`;
}

export function worldToRegionCoord(x, z) {
  const size = WORLD_CONFIG.REGION_SIZE;
  return [Math.floor((x + size * 0.5) / size), Math.floor((z + size * 0.5) / size)];
}

export function regionCoordToCenter(rx, rz) {
  return {
    cx: rx * WORLD_CONFIG.REGION_SIZE,
    cz: rz * WORLD_CONFIG.REGION_SIZE,
  };
}

export function normalizeRegion(raw) {
  if (!raw || !raw.id || !Array.isArray(raw.coord) || raw.coord.length !== 2) {
    throw new Error(`Invalid region blueprint: missing id or coord`);
  }

  const [rx, rz] = raw.coord;
  const { cx, cz } = regionCoordToCenter(rx, rz);
  const half = WORLD_CONFIG.REGION_HALF;

  const toWorldPoint = ([lx, lz]) => [cx + lx, cz + lz];

  const terrainFeatures = (raw.terrainFeatures || []).map((f) => {
    const copy = { ...f };
    if (typeof f.x === 'number') copy.x = cx + f.x;
    if (typeof f.z === 'number') copy.z = cz + f.z;
    if (Array.isArray(f.from)) copy.from = toWorldPoint(f.from);
    if (Array.isArray(f.to)) copy.to = toWorldPoint(f.to);
    if (Array.isArray(f.points)) copy.points = f.points.map(toWorldPoint);
    return copy;
  });

  const zones = (raw.zones || []).map((z) => ({
    ...z,
    x: cx + z.x,
    z: cz + z.z,
  }));

  const landmarks = (raw.landmarks || []).map((lm) => ({
    ...lm,
    x: cx + lm.x,
    z: cz + lm.z,
  }));

  const encounters = (raw.encounters || []).map((enc) => ({
    ...enc,
    centerX: cx + (enc.centerX ?? 0),
    centerZ: cz + (enc.centerZ ?? 0),
    enemies: (enc.enemies || []).map((e, idx) => ({
      ...e,
      uid: `${raw.id}:${enc.id}:${idx}`,
      x: cx + e.x,
      z: cz + e.z,
      yaw: e.yaw ?? 0,
    })),
  }));

  const interactables = (raw.interactables || []).map((it) => ({
    ...it,
    x: cx + it.x,
    z: cz + it.z,
  }));

  const props = (raw.props || []).map((p) => ({
    ...p,
    x: cx + p.x,
    z: cz + p.z,
  }));

  return {
    ...raw,
    key: getRegionKey(rx, rz),
    rx,
    rz,
    cx,
    cz,
    bounds: {
      minX: cx - half,
      maxX: cx + half,
      minZ: cz - half,
      maxZ: cz + half,
    },
    baseHeight: raw.baseHeight ?? 0,
    anchors: raw.anchors || {},
    terrainFeatures,
    zones,
    landmarks,
    encounters,
    interactables,
    props,
  };
}
