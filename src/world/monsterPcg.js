import { hash2D } from '../engine/terrain.js';

/**
 * Deterministic Irregular-Spacing Field Monster Pack Generator.
 * Uses TerrainEngine.isValidMonsterGround(x, z) as the single source of truth for
 * "where monsters are allowed to stand" — guaranteeing ZERO spawns in rivers, ponds,
 * bridges, steep cliffs, main roads, or bonfire sanctuaries.
 */
export function generateFieldMonsterPacks(macro, terrain) {
  const cfg = macro.fieldMonsterPcg || {
    cellSize: 150,
    jitterRatio: 0.64,
    presenceChance: 0.6,
    minPackSpacing: 98,
    hubX: 0,
    hubZ: 320,
  };

  const seed = (macro.seed || 202604) + 7919;
  const b = macro.bounds;
  const cell = cfg.cellSize;
  const gx0 = Math.floor((b.minX + 40) / cell);
  const gx1 = Math.floor((b.maxX - 40) / cell);
  const gz0 = Math.floor((b.minZ + 40) / cell);
  const gz1 = Math.floor((b.maxZ - 40) / cell);

  const packs = [];
  let packSeq = 0;

  for (let gx = gx0; gx <= gx1; gx++) {
    for (let gz = gz0; gz <= gz1; gz++) {
      // Irregular presence roll so empty stretches & clusters alternate naturally
      const presence = hash2D(gx, gz, seed + 13);
      if (presence > cfg.presenceChance) continue;

      // Irregular jittered candidate position inside macro cell
      const jx = (hash2D(gx, gz, seed + 29) - 0.5) * cfg.jitterRatio * cell;
      const jz = (hash2D(gx, gz, seed + 47) - 0.5) * cfg.jitterRatio * cell;
      const cx = (gx + 0.5) * cell + jx;
      const cz = (gz + 0.5) * cell + jz;

      // Validate center on dry walkable monster ground
      const groundCheck = terrain.isValidMonsterGround(cx, cz);
      if (!groundCheck.valid) continue;

      // Enforce minimum spacing against already placed field packs
      let tooClose = false;
      for (let i = 0; i < packs.length; i++) {
        if (Math.hypot(cx - packs[i].centerX, cz - packs[i].centerZ) < cfg.minPackSpacing) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      // Scale level & enemy composition smoothly by distance from Central River Town
      const distFromHub = Math.hypot(cx - cfg.hubX, cz - cfg.hubZ);
      const variantRoll = hash2D(gx, gz, seed + 83);
      let baseLevel = 1;
      let archetypes = ['slime', 'slime'];

      if (distFromHub < 380) {
        baseLevel = variantRoll < 0.55 ? 1 : 2;
        archetypes = variantRoll < 0.72 ? ['slime', 'slime'] : ['slime', 'slime', 'slime'];
      } else if (distFromHub < 740) {
        baseLevel = 3 + Math.floor(variantRoll * 2); // Lv.3 ~ 4
        if (variantRoll < 0.4) archetypes = ['slime', 'slime', 'slime'];
        else if (variantRoll < 0.76) archetypes = ['raider', 'slime'];
        else archetypes = ['raider', 'raider'];
      } else {
        baseLevel = 5 + Math.floor(variantRoll * 3); // Lv.5 ~ 7
        if (variantRoll < 0.35) archetypes = ['raider', 'raider'];
        else if (variantRoll < 0.72) archetypes = ['raider', 'shaman'];
        else archetypes = ['slime', 'slime', 'raider'];
      }

      // Place each member around pack center and re-verify valid monster ground!
      const enemies = [];
      const baseAngle = hash2D(gx, gz, seed + 109) * Math.PI * 2;
      for (let m = 0; m < archetypes.length; m++) {
        const ang = baseAngle + (m / archetypes.length) * Math.PI * 2;
        const dist = m === 0 ? 0 : 4.2 + hash2D(gx + m, gz - m, seed + 137) * 2.2;
        const mx = cx + Math.cos(ang) * dist;
        const mz = cz + Math.sin(ang) * dist;

        const mCheck = m === 0 ? groundCheck : terrain.isValidMonsterGround(mx, mz);
        if (!mCheck.valid) continue;

        enemies.push({
          archetype: archetypes[m],
          level: baseLevel,
          x: Math.round(mx * 10) / 10,
          z: Math.round(mz * 10) / 10,
          yaw: Math.round((ang + Math.PI) * 100) / 100,
        });
      }

      if (enemies.length === 0) continue;

      packSeq += 1;
      packs.push({
        id: `field_pack_${packSeq}`,
        centerX: Math.round(cx * 10) / 10,
        centerZ: Math.round(cz * 10) / 10,
        level: baseLevel,
        leashRadius: 32,
        enemies,
      });
    }
  }

  return packs;
}
