import { hash2D } from '../engine/terrain.js';

export const ECOSYSTEM_META = {
  waterside: {
    label: '수변/연못',
    anchorType: 'wild_den',
    zoneLevelOffset: 0,
    mapColor: 'rgba(110, 212, 232, 0.85)',
  },
  plains_forest: {
    label: '평원/숲 경계',
    anchorType: 'wild_den',
    zoneLevelOffset: 0,
    mapColor: 'rgba(164, 214, 124, 0.85)',
  },
  hill_chokepoint: {
    label: '언덕/도로 요충지',
    anchorType: 'raider_camp',
    zoneLevelOffset: 1,
    mapColor: 'rgba(242, 166, 94, 0.9)',
  },
  ancient_ruins: {
    label: '고대 유적/고지대',
    anchorType: 'ruins_site',
    zoneLevelOffset: 2,
    mapColor: 'rgba(182, 152, 245, 0.9)',
  },
};

/**
 * Classifies a valid ground position into one of the 4 ecological biome zones:
 *  1) waterside       — near rivers / misty shallow pond in low basin
 *  2) plains_forest   — rolling meadow & grove borders (feral hound territory)
 *  3) hill_chokepoint — east camp / windmill plateaus & strategic roadside hills
 *  4) ancient_ruins   — high plateaus, ruins outskirts & northern fortress approaches
 */
function classifyEcosystem(x, z, y, excl) {
  const dRuins = Math.hypot(x - 290, z - -120);
  const dWestFoothill = Math.hypot(x - -320, z - -420);
  const dNorthFort = Math.hypot(x - 40, z - -520);
  const dPond = Math.hypot(x - -290, z - 140);
  const dEastCamp = Math.hypot(x - 270, z - 190);
  const dWindmill = Math.hypot(x - -180, z - -140);

  if (
    (dRuins < 290 && y >= 10) ||
    (dWestFoothill < 280 && y >= 14) ||
    (dNorthFort < 280 && y >= 12)
  ) {
    return 'ancient_ruins';
  }

  if (dEastCamp < 260 || dWindmill < 250 || (y >= 11 && excl.distToRoad < 140)) {
    return 'hill_chokepoint';
  }

  if (y >= 23.5) {
    return 'ancient_ruins';
  }

  if ((dPond < 235 && y < 16) || (excl.distToRiver < 145 && y < 13)) {
    return 'waterside';
  }

  return 'plains_forest';
}

function chooseTemplate(ecosystem, distFromHub, roll) {
  if (ecosystem === 'waterside') {
    const level = distFromHub < 420 ? (roll < 0.55 ? 1 : 2) : 3;
    if (roll < 0.45) return { level, archetypes: ['slime', 'slime', 'slime'] };
    if (roll < 0.78) return { level, archetypes: ['slime', 'slime', 'shaman'] };
    return { level, archetypes: ['slime', 'slime', 'slime', 'slime'] };
  }

  if (ecosystem === 'plains_forest') {
    const level = distFromHub < 420 ? 2 : distFromHub < 700 ? 3 : 4;
    if (roll < 0.55) return { level, archetypes: ['feral_hound', 'feral_hound', 'feral_hound'] };
    if (roll < 0.82) return { level, archetypes: ['feral_hound', 'feral_hound', 'slime', 'slime'] };
    return { level, archetypes: ['feral_hound', 'feral_hound', 'feral_hound', 'feral_hound'] };
  }

  if (ecosystem === 'hill_chokepoint') {
    const level = distFromHub < 520 ? 4 : 5;
    if (roll < 0.55) return { level, archetypes: ['shield_raider', 'raider', 'shaman'] };
    return { level, archetypes: ['shield_raider', 'raider', 'raider', 'shaman'] };
  }

  // ancient_ruins
  const level = distFromHub < 600 ? 5 : 6;
  if (roll < 0.52) return { level, archetypes: ['ruin_construct', 'slime', 'slime'] };
  return { level, archetypes: ['ruin_construct', 'raider', 'raider'] };
}

function buildChestForCluster(id, ecosystem, cx, cz, level, yaw) {
  const chestX = Math.round((cx + Math.cos(yaw) * 2.4) * 10) / 10;
  const chestZ = Math.round((cz + Math.sin(yaw) * 2.4) * 10) / 10;

  if (ecosystem === 'ancient_ruins') {
    return {
      id: `chest_${id}`,
      name: '유적 수호 군락 보물 상자',
      x: chestX,
      z: chestZ,
      yaw: yaw + Math.PI,
      xpReward: 160 + level * 14,
      drops: { raiderMark: 5, turbidCrystal: 3, enhanceStone: 5 },
      requiresEncounterClear: id,
    };
  }
  if (ecosystem === 'hill_chokepoint') {
    return {
      id: `chest_${id}`,
      name: '약탈자 전술 군락 보물 상자',
      x: chestX,
      z: chestZ,
      yaw: yaw + Math.PI,
      xpReward: 135 + level * 12,
      drops: { raiderMark: 4, turbidCrystal: 2, enhanceStone: 4 },
      requiresEncounterClear: id,
    };
  }
  return {
    id: `chest_${id}`,
    name: '야생 군락 보물 상자',
    x: chestX,
    z: chestZ,
    yaw: yaw + Math.PI,
    xpReward: 115 + level * 10,
    drops: { turbidCrystal: 5, enhanceStone: 3 },
    requiresEncounterClear: id,
  };
}

/**
 * Step 08: Ecosystem-Driven Tactical Cluster Generator.
 * Replaces generic random-ish scatter with 4 ecological zone templates,
 * visual ground anchors, encounter-clear reward chests (7 total),
 * and strict monster budget control (65~80 total across POI + field).
 */
export function generateFieldMonsterPacks(macro, terrain) {
  const cfg = macro.fieldMonsterPcg || {
    cellSize: 165,
    jitterRatio: 0.56,
    presenceChance: 0.56,
    minPackSpacing: 118,
    hubX: 0,
    hubZ: 320,
  };

  const seed = (macro.seed || 202604) + 8821;
  const b = macro.bounds;
  const packs = [];

  // Step 19: Expanded Ecological Spawn Zones (45~55 lightweight coordinate zones outside town!)
  // Proximity Dynamic Spawner only materializes zones within 95u of player -> richer world at steady 60 FPS!
  const MAX_FIELD_PACKS = 50;
  const MAX_FIELD_MONSTERS = 180;
  let totalFieldMonsters = 0;

  const groundOpts = {
    roadClearance: 12.0,
    bonfireClearance: 54,
    poiClearance: 48,
    maxSlopeDeg: 22,
  };

  const tryPlacePack = ({
    id,
    cx,
    cz,
    ecosystem,
    level,
    archetypes,
    seedBias,
    withChest = false,
    chestName = null,
    chestDrops = null,
  }) => {
    const centerCheck = terrain.isValidMonsterGround(cx, cz, groundOpts);
    if (!centerCheck.valid) return false;

    const enemies = [];
    const baseAngle = hash2D(Math.round(cx), Math.round(cz), seed + seedBias) * Math.PI * 2;
    for (let m = 0; m < archetypes.length; m++) {
      const ang = baseAngle + (m / archetypes.length) * Math.PI * 2;
      // Leave room at exact center (cx, cz) for visual camp anchor / chest
      const dist = 4.6 + hash2D(Math.round(cx) + m * 7, Math.round(cz) - m * 5, seed + 137) * 2.4;
      const mx = cx + Math.cos(ang) * dist;
      const mz = cz + Math.sin(ang) * dist;

      const mCheck = terrain.isValidMonsterGround(mx, mz, groundOpts);
      if (!mCheck.valid) continue;

      enemies.push({
        archetype: archetypes[m],
        level,
        x: Math.round(mx * 10) / 10,
        z: Math.round(mz * 10) / 10,
        yaw: Math.round((ang + Math.PI) * 100) / 100,
      });
    }

    if (enemies.length < 2) return false;
    if (totalFieldMonsters + enemies.length > MAX_FIELD_MONSTERS) return false;

    const ecoMeta = ECOSYSTEM_META[ecosystem] || ECOSYSTEM_META.plains_forest;
    for (const e of enemies) {
      e.zoneLevelOffset = ecoMeta.zoneLevelOffset ?? 0;
    }
    const rewardChest = withChest
      ? {
          ...buildChestForCluster(id, ecosystem, cx, cz, level, baseAngle),
          ...(chestName ? { name: chestName } : {}),
          ...(chestDrops ? { drops: chestDrops } : {}),
        }
      : null;

    packs.push({
      id,
      ecosystem,
      ecosystemLabel: ecoMeta.label,
      anchorType: ecoMeta.anchorType,
      centerX: Math.round(cx * 10) / 10,
      centerZ: Math.round(cz * 10) / 10,
      anchorYaw: Math.round(baseAngle * 100) / 100,
      level,
      leashRadius: 34,
      enemies,
      rewardChest,
    });
    totalFieldMonsters += enemies.length;
    return true;
  };

  // 1. Pinned Strategic & Step 09 Quest-Linked Ecological Clusters (3 guaranteed anchors)
  const pinnedClusters = [
    {
      id: 'cluster_pond_west_hounds',
      cx: -410,
      cz: 145,
      ecosystem: 'plains_forest',
      level: 2,
      archetypes: ['feral_hound', 'feral_hound', 'feral_hound', 'feral_hound'],
      seedBias: 17,
      withChest: true,
      chestName: '연못 서쪽 들개 소굴 상자',
      chestDrops: { turbidCrystal: 5, enhanceStone: 3 },
    },
    {
      id: 'cluster_east_hill_vanguard',
      cx: 250,
      cz: 70,
      ecosystem: 'hill_chokepoint',
      level: 4,
      archetypes: ['shield_raider', 'raider', 'raider', 'raider', 'shaman'],
      seedBias: 31,
      withChest: true,
      chestName: '동부 언덕 약탈자 보급 상자',
      chestDrops: { raiderMark: 5, turbidCrystal: 2, enhanceStone: 4 },
    },
    {
      id: 'cluster_west_highland_ruin',
      cx: -170,
      cz: -370,
      ecosystem: 'ancient_ruins',
      level: 6,
      archetypes: ['ruin_construct', 'raider', 'raider'],
      seedBias: 47,
      withChest: true,
      chestName: '서부 고지대 유적 보물 상자',
      chestDrops: { raiderMark: 6, enhanceStone: 5 },
    },
  ];

  for (const pin of pinnedClusters) {
    tryPlacePack(pin);
  }

  // 2. Deterministic Cell-Scanned Ecological Spawn Zones across Eastern Plains (outside Central River Town!)
  const cell = 112;
  const gx0 = Math.floor((b.minX + 44) / cell);
  const gx1 = Math.floor((b.maxX - 44) / cell);
  const gz0 = Math.floor((b.minZ + 44) / cell);
  const gz1 = Math.floor((b.maxZ - 44) / cell);

  const candidates = [];
  for (let gx = gx0; gx <= gx1; gx++) {
    for (let gz = gz0; gz <= gz1; gz++) {
      const presence = hash2D(gx, gz, seed + 13);
      if (presence > 0.82) continue;

      const jx = (hash2D(gx, gz, seed + 29) - 0.5) * 0.62 * cell;
      const jz = (hash2D(gx, gz, seed + 47) - 0.5) * 0.62 * cell;
      const cx = (gx + 0.5) * cell + jx;
      const cz = (gz + 0.5) * cell + jz;

      // Strictly outside Central River Town village sanctuary (z=320~400, x=-42~42)
      if (Math.hypot(cx - 0, cz - 355) < 88) continue;

      const chk = terrain.isValidMonsterGround(cx, cz, groundOpts);
      if (!chk.valid) continue;

      const excl = terrain.getExclusionInfo(cx, cz);
      const ecosystem = classifyEcosystem(cx, cz, chk.y, excl);
      const roll = hash2D(gx, gz, seed + 83);
      candidates.push({ gx, gz, cx, cz, y: chk.y, ecosystem, roll, priority: hash2D(gx, gz, seed + 199) });
    }
  }

  // Deterministic ordering that balances all 4 ecosystems cleanly
  candidates.sort((a, bCand) => a.priority - bCand.priority);

  let seq = 0;
  let extraChestCount = 0;
  const MAX_EXTRA_CHESTS = 6; // 3 pinned chests + 6 tactical/ruin chests = 9 total daily re-farmable cluster chests!
  const ecoCounts = {
    waterside: 0,
    plains_forest: 1, // pinned cluster_pond_west_hounds
    hill_chokepoint: 1, // pinned cluster_east_hill_vanguard
    ancient_ruins: 1, // pinned cluster_west_highland_ruin
  };
  const ECO_CAPS = {
    waterside: 13,
    plains_forest: 15,
    hill_chokepoint: 13,
    ancient_ruins: 9,
  };

  for (const cand of candidates) {
    if (packs.length >= MAX_FIELD_PACKS || totalFieldMonsters >= MAX_FIELD_MONSTERS - 2) break;
    if ((ecoCounts[cand.ecosystem] || 0) >= (ECO_CAPS[cand.ecosystem] ?? 12)) continue;

    // Enforce comfortable spacing between spawn zones (78u)
    let tooClose = false;
    for (let i = 0; i < packs.length; i++) {
      if (Math.hypot(cand.cx - packs[i].centerX, cand.cz - packs[i].centerZ) < 78) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const distFromHub = Math.hypot(cand.cx - (cfg.hubX ?? 0), cand.cz - (cfg.hubZ ?? 320));
    const tpl = chooseTemplate(cand.ecosystem, distFromHub, cand.roll);
    const eligibleChest =
      extraChestCount < MAX_EXTRA_CHESTS &&
      (cand.ecosystem === 'ancient_ruins' || cand.ecosystem === 'hill_chokepoint');

    seq += 1;
    const placed = tryPlacePack({
      id: `eco_${cand.ecosystem}_${seq}`,
      cx: cand.cx,
      cz: cand.cz,
      ecosystem: cand.ecosystem,
      level: tpl.level,
      archetypes: tpl.archetypes,
      seedBias: 109 + seq * 7,
      withChest: eligibleChest,
    });

    if (placed) {
      ecoCounts[cand.ecosystem] = (ecoCounts[cand.ecosystem] || 0) + 1;
      if (eligibleChest) extraChestCount += 1;
    }
  }

  return packs;
}
