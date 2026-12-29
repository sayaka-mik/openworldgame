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
   * Moves an actor horizontally from (x, z) by (dx, dz), respecting slope limits,
   * airborne jump clearance (`actorY`), and static colliders.
   */
  resolveHorizontalMove(
    x,
    z,
    dx,
    dz,
    radius,
    maxSlopeDeg = WORLD_CONFIG.MAX_CLIMB_SLOPE_DEG,
    actorY = null
  ) {
    let nx = x + dx;
    let nz = z + dz;

    // Clamp to loaded/registered world envelope
    nx = Math.max(this.worldBounds.minX, Math.min(this.worldBounds.maxX, nx));
    nz = Math.max(this.worldBounds.minZ, Math.min(this.worldBounds.maxZ, nz));

    // Slope gating: respect airborne actorY so jumping / dashing over ledges works cleanly!
    const stepDist = Math.hypot(nx - x, nz - z);
    if (stepDist > 1e-4) {
      const curY = this.terrain.getHeight(x, z);
      const nextY = this.terrain.getHeight(nx, nz);
      const effectiveY = actorY !== null ? Math.max(curY, actorY) : curY;
      const isAirborne = actorY !== null && actorY > curY + 0.12;
      const rise = nextY - effectiveY;

      // Allow stepping cleanly over small lips when airborne (up to 0.65u above feet)
      const clearByJump = isAirborne && rise <= 0.65;
      if (rise > 0.02 && !clearByJump) {
        const slopeDeg = this.terrain.getSlopeDeg(nx, nz);
        const dirSlopeDeg = (Math.atan2(rise, stepDist) * 180) / Math.PI;
        if (slopeDeg > maxSlopeDeg && dirSlopeDeg > maxSlopeDeg * 0.78) {
          // Project move vector onto downhill/contour tangent
          const normal = this.terrain.getNormal(nx, nz);
          const uphillX = -normal.x;
          const uphillZ = -normal.z;
          const uLen = Math.hypot(uphillX, uphillZ) || 1;
          const ux = uphillX / uLen;
          const uz = uphillZ / uLen;
          const intoWall = (nx - x) * ux + (nz - z) * uz;
          if (intoWall > 0) {
            nx -= ux * intoWall * 1.05;
            nz -= uz * intoWall * 1.05;
          }
          // Re-check if still climbing an extreme cliff
          const retryY = this.terrain.getHeight(nx, nz);
          if (retryY - effectiveY > 0.08 && this.terrain.getSlopeDeg(nx, nz) > maxSlopeDeg + 6) {
            nx = x;
            nz = z;
          }
        }
      }
    }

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
