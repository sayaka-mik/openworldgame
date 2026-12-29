import { WORLD_CONFIG } from '../config/constants.js';
import { chunkCoordKey, worldToChunkCoord } from './terrain.js';

/**
 * Handles terrain slope gating (natural cliff blocking), world boundary clamping,
 * and static circular/box prop obstacle collision.
 */
export class CollisionSystem {
  constructor(terrain) {
    this.terrain = terrain;
    this.regionColliders = new Map(); // regionKey -> Array<collider>
    this.worldBounds = {
      minX: -WORLD_CONFIG.REGION_HALF + 2,
      maxX: WORLD_CONFIG.REGION_HALF - 2,
      minZ: -WORLD_CONFIG.REGION_HALF + 2,
      maxZ: WORLD_CONFIG.REGION_HALF - 2,
    };
  }

  setRegionColliders(regionKey, colliders) {
    this.regionColliders.set(regionKey, colliders);
  }

  removeRegionColliders(regionKey) {
    this.regionColliders.delete(regionKey);
  }

  setWorldBounds(bounds) {
    if (!bounds) return;
    const margin = 4.0;
    this.worldBounds = {
      minX: bounds.minX + margin,
      maxX: bounds.maxX - margin,
      minZ: bounds.minZ + margin,
      maxZ: bounds.maxZ - margin,
    };
  }

  recomputeWorldBounds(regions) {
    if (!regions || regions.length === 0) return;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const r of regions) {
      minX = Math.min(minX, r.bounds.minX);
      maxX = Math.max(maxX, r.bounds.maxX);
      minZ = Math.min(minZ, r.bounds.minZ);
      maxZ = Math.max(maxZ, r.bounds.maxZ);
    }
    const margin = 2.0;
    this.worldBounds = {
      minX: minX + margin,
      maxX: maxX - margin,
      minZ: minZ + margin,
      maxZ: maxZ - margin,
    };
  }

  /**
   * Moves an actor horizontally from (x, z) by (dx, dz), clamping to world outer bounds
   * and resolving static building/rock/pillar/prop colliders.
   * Step 17: All terrain slope/step movement blocking removed so every hill & cliff is freely climbable!
   */
  resolveHorizontalMove(x, z, dx, dz, radius) {
    let nx = x + dx;
    let nz = z + dz;

    // Clamp to loaded/registered world envelope
    nx = Math.max(this.worldBounds.minX, Math.min(this.worldBounds.maxX, nx));
    nz = Math.max(this.worldBounds.minZ, Math.min(this.worldBounds.maxZ, nz));

    // Resolve static prop colliders ONLY in actor's local 3x3 chunk neighborhood (fast spatial lookup!)
    const [acx, acz] = worldToChunkCoord(nx, nz);
    for (let iter = 0; iter < 2; iter++) {
      for (let oxChunk = -1; oxChunk <= 1; oxChunk++) {
        for (let ozChunk = -1; ozChunk <= 1; ozChunk++) {
          const colliders = this.regionColliders.get(chunkCoordKey(acx + oxChunk, acz + ozChunk));
          if (!colliders) continue;
          for (let i = 0; i < colliders.length; i++) {
            const c = colliders[i];
            if (c.type === 'circle') {
              const ox = nx - c.x;
              const oz = nz - c.z;
              const minDist = radius + c.radius;
              const distSq = ox * ox + oz * oz;
              if (distSq < minDist * minDist) {
                const dist = Math.sqrt(distSq) || 0.0001;
                const push = minDist - dist;
                nx += (ox / dist) * push;
                nz += (oz / dist) * push;
              }
            } else if (c.type === 'box') {
              const yaw = c.yaw || 0;
              const cos = Math.cos(yaw);
              const sin = Math.sin(yaw);
              const relX = nx - c.x;
              const relZ = nz - c.z;
              const lx = relX * cos - relZ * sin;
              const lz = relX * sin + relZ * cos;

              const clampedX = Math.max(-c.halfW, Math.min(c.halfW, lx));
              const clampedZ = Math.max(-c.halfD, Math.min(c.halfD, lz));
              const diffX = lx - clampedX;
              const diffZ = lz - clampedZ;
              const distSq = diffX * diffX + diffZ * diffZ;
              if (distSq < radius * radius) {
                let pushLX = 0;
                let pushLZ = 0;
                if (distSq > 1e-6) {
                  const dist = Math.sqrt(distSq);
                  const pen = radius - dist;
                  pushLX = (diffX / dist) * pen;
                  pushLZ = (diffZ / dist) * pen;
                } else {
                  const penX = c.halfW - Math.abs(lx) + radius;
                  const penZ = c.halfD - Math.abs(lz) + radius;
                  if (penX < penZ) pushLX = lx >= 0 ? penX : -penX;
                  else pushLZ = lz >= 0 ? penZ : -penZ;
                }
                nx += pushLX * cos + pushLZ * sin;
                nz += -pushLX * sin + pushLZ * cos;
              }
            }
          }
        }
      }
    }

    return {
      x: Math.max(this.worldBounds.minX, Math.min(this.worldBounds.maxX, nx)),
      z: Math.max(this.worldBounds.minZ, Math.min(this.worldBounds.maxZ, nz)),
    };
  }
}
