/**
 * Layer 1 — Macro World Blueprint: 동부 들판 1차 슬라이스 (Eastern Plains Slice)
 * Scale: 1,600 x 1,600 u (10 x 10 chunks of 160u).
 *
 * Upgraded 3-Tier Vertical Relief (Terracing + Ridge):
 * - Tier 0 Flat Basin (0~5u): Main River Valley, Central River Town, Misty Shallow Pond
 * - Tier 1 Mid Plateau (18~28u): East Meadow Camp (19u), Windmill Ridge (22u), Riverside Ruins (20u),
 *                                North Fortress (24u), West Foothill Outcrop (27u)
 * - Tier 2 High Cliffs (40~65u): Natural rocky escarpments & crags framing the plains
 *
 * Road waypoints carry [x, z, targetY] so highways smoothly carve walkable mountain passes
 * connecting the basin (2u) up onto the 18~28u plateaus without steep road cliffs!
 */
export const EASTERN_PLAINS_MACRO = {
  id: 'eastern_plains_slice',
  name: '동부 들판',
  seed: 202604,
  palette: 'dawnMeadow',
  bounds: {
    minX: -800,
    maxX: 800,
    minZ: -800,
    maxZ: 800,
  },

  // Clumping Forest & 3~8u Boulder Outcrop PCG Rules (InstancedMesh per chunk)
  biomePcg: {
    treeCellSize: 12,
    groveNoiseScale: 0.0056,
    groveThreshold: 0.62, // High threshold -> sharp contrast between open plains & dense forest blocks!
    treeDensityInGrove: 0.72,
    loneTreeDensity: 0.008,
    treeScaleMin: 0.7,
    treeScaleMax: 1.8,
    boulderCellSize: 28,
    boulderSlopeChance: 0.42, // Craggy 3~8u boulder outcrops along slope bases
    boulderEdgeChance: 0.24,  // Sightline-breaking outcrops on grove/plain boundaries
    roadClearance: 11.0,
    riverClearance: 12.0,
    pondClearance: 11.0,
    maxTreeSlopeDeg: 24,
  },

  // Irregular-Spacing Field Monster PCG Rules (strictly filtered by terrain.isValidMonsterGround)
  fieldMonsterPcg: {
    cellSize: 145,
    jitterRatio: 0.64,
    presenceChance: 0.64,
    minPackSpacing: 95,
    hubX: 0,
    hubZ: 320,
  },

  // Macro River Splines (auto-carved riverbed + continuous water surface in the 0~5u Basin)
  rivers: [
    {
      id: 'main_eastern_river',
      name: '동부 대하',
      width: 24,
      bankWidth: 22,
      depth: 2.35,
      waterLevel: -0.9,
      points: [
        [120, -840],
        [82, -590],
        [112, -360],
        [90, -235],
        [64, -110],
        [96, 110],
        [80, 315],
        [130, 560],
        [108, 840],
      ],
    },
    {
      id: 'windmill_stream',
      name: '안개 지류',
      width: 10,
      bankWidth: 28,
      depth: 1.0,
      waterLevel: -0.9,
      points: [
        [-490, -325],
        [-342, -292],
        [-132, -248],
        [78, -175],
      ],
    },
  ],

  // Main Dirt Road Network with smooth elevation profiles [x, z, y] carving walkable passes
  roads: [
    {
      id: 'central_to_north_highway',
      width: 6.4,
      corridorWidth: 24,
      points: [
        [0, 320, 2.4],
        [-35, 165, 5.2],
        [-125, 10, 14.0],
        [-180, -140, 22.0], // Windmill Ridge Mid-Plateau
        [-154, -200, 11.5],
        [-132, -248, 1.2],  // Scenic stream ford crossing
        [-105, -310, 11.5],
        [-15, -425, 19.0],
        [40, -520, 24.0],   // North River Fortress Plateau
      ],
    },
    {
      id: 'east_bridge_loop',
      width: 5.8,
      corridorWidth: 22,
      points: [
        [0, 320, 2.4],
        [56, 315, 1.3],
        [80, 315, 1.3],     // South River Bridge
        [104, 315, 1.3],
        [165, 280, 6.8],
        [225, 240, 13.5],
        [270, 190, 19.0],   // East Meadow Camp Mid-Plateau
        [305, 50, 20.5],
        [290, -120, 20.0],  // Riverside Ancient Ruins Mid-Plateau
        [195, -205, 10.5],
        [114, -235, 1.3],
        [90, -235, 1.3],    // North River Bridge
        [66, -235, 1.3],
        [-25, -265, 7.5],
        [-105, -310, 14.5],
      ],
    },
    {
      id: 'pond_and_foothill_trail',
      width: 5.4,
      corridorWidth: 22,
      points: [
        [0, 320, 2.4],
        [-115, 275, 3.0],
        [-215, 210, 1.8],
        [-290, 140, 0.2],   // Misty Shallow Pond Basin
        [-355, -20, 7.5],
        [-350, -180, 9.0],
        [-342, -292, 1.2],  // Scenic western stream ford crossing
        [-332, -356, 14.0],
        [-320, -420, 26.5], // West Foothill High Outcrop
      ],
    },
    // Step 14: Central River Town southern village plaza roads (flat terrain & tree-clear)
    {
      id: 'central_village_spine',
      width: 7.2,
      corridorWidth: 28,
      points: [
        [0, 320, 2.4],
        [0, 355, 2.4],
        [0, 386, 2.4],
      ],
    },
    {
      id: 'central_village_plaza_cross',
      width: 6.2,
      corridorWidth: 26,
      points: [
        [-26, 355, 2.4],
        [0, 355, 2.4],
        [26, 355, 2.4],
      ],
    },
    // Step 21: West path from Central Village Plaza to the Endless Trial Colosseum
    {
      id: 'village_to_endless_colosseum',
      width: 6.0,
      corridorWidth: 22,
      points: [
        [-26, 355, 2.4],
        [-48, 342, 2.4],
        [-82, 342, 2.4],
      ],
    },
  ],

  // Walkable Arched Wooden Bridges spanning the river
  bridges: [
    {
      id: 'south_river_bridge',
      name: '중부 강변 다리',
      x: 80,
      z: 315,
      length: 36,
      width: 7.4,
      yaw: Math.PI / 2,
      deckY: 2.3,
    },
    {
      id: 'north_river_bridge',
      name: '북부 초원 다리',
      x: 90,
      z: -235,
      length: 36,
      width: 7.4,
      yaw: Math.PI / 2,
      deckY: 2.3,
    },
  ],

  // Shallow Pond in the Basin
  ponds: [
    {
      id: 'misty_shallow_pond',
      name: '안개 얕은 연못',
      x: -290,
      z: 140,
      radius: 58,
      flatRadius: 24,
      depth: 2.1,
      waterLevel: -1.15,
      waterRadius: 34,
    },
  ],

  // 7 Sparse Handcrafted Adventure POIs spanning Basin (2u) & Mid Plateaus (19~27u)
  pois: [
    {
      id: 'central_river_town',
      name: '중부 강변 마을',
      zoneRadius: 96,
      x: 0,
      z: 320,
      padRadius: 36,
      padBlend: 34,
      targetY: 2.4,
      clearRadius: 56,
      bgm: 'meadow',
      mapIcon: 'bonfire',
      bonfire: {
        id: 'bonfire_central_town',
        name: '중부 강변 화톳불',
        x: 0,
        z: 320,
        discoveredByDefault: true,
      },
      beds: [
        {
          id: 'bed_central_inn',
          name: '강변 여관 침대',
          x: -13.8,
          z: 354,
          yaw: Math.PI / 2,
        },
      ],
      trialAltars: [
        {
          id: 'altar_central_artifact_trial',
          name: '성유물 도전 제단',
          x: -11.5,
          z: 337,
          yaw: 0.4,
        },
      ],
      landmarks: [
        { id: 'central_town_arch_n', type: 'ruin_arch', x: -8, z: 296, yaw: 0.15, scale: 1.05 },
        // Step 14: Full Southern Village Expansion (Inn, Blacksmith & 5 Cozy Cottages)
        { id: 'central_town_inn', type: 'inn', x: -21, z: 354, yaw: Math.PI / 2, scale: 1.05 },
        { id: 'central_town_blacksmith', type: 'blacksmith', x: 22, z: 356, yaw: -Math.PI / 2, scale: 1.05 },
        { id: 'central_town_house_nw', type: 'cottage', x: -24, z: 330, yaw: 0.85, scale: 1.08 },
        { id: 'central_town_house_ne', type: 'cottage', x: 24, z: 332, yaw: -0.85, scale: 1.05 },
        { id: 'central_town_house_sw', type: 'cottage', x: -24, z: 380, yaw: 0.55, scale: 1.05 },
        { id: 'central_town_house_se', type: 'cottage', x: 24, z: 380, yaw: -0.55, scale: 1.08 },
        { id: 'central_town_house_s', type: 'cottage', x: 0, z: 393, yaw: Math.PI, scale: 1.08 },
      ],
      props: [
        { type: 'signpost', x: 6, z: 312 },
        { type: 'brazier', x: -11, z: 312, scale: 0.95 },
        { type: 'notice_board', x: 9.2, z: 336, yaw: -0.45, scale: 1.05 },
        { type: 'market_stall', x: -11, z: 372, yaw: 0.3, scale: 1.0 },
        { type: 'market_stall', x: 11, z: 372, yaw: -0.3, scale: 1.0 },
        { type: 'crate', x: 10, z: 328, yaw: 0.4, scale: 1.0 },
        { type: 'crate', x: -14, z: 374, yaw: 0.7, scale: 0.9 },
        // Night-glowing Village Streetlamps lining the central square
        { type: 'lamp_post', x: -8.5, z: 329, yaw: 0 },
        { type: 'lamp_post', x: 8.5, z: 329, yaw: Math.PI },
        { type: 'lamp_post', x: -8.5, z: 351, yaw: 0 },
        { type: 'lamp_post', x: 8.5, z: 351, yaw: Math.PI },
        { type: 'lamp_post', x: -8.5, z: 373, yaw: 0 },
        { type: 'lamp_post', x: 8.5, z: 373, yaw: Math.PI },
        // Low Stone Walls framing village outer perimeter
        { type: 'stone_wall', x: -33, z: 356, yaw: Math.PI / 2, scale: 1.2 },
        { type: 'stone_wall', x: 33, z: 356, yaw: Math.PI / 2, scale: 1.2 },
        { type: 'stone_wall', x: -15, z: 396, yaw: 0, scale: 1.1 },
        { type: 'stone_wall', x: 15, z: 396, yaw: 0, scale: 1.1 },
      ],
    },
    {
      id: 'misty_shallow_pond_poi',
      name: '안개 얕은 연못',
      zoneLevelOffset: 0,
      zoneRadius: 96,
      x: -290,
      z: 140,
      padRadius: 0,
      clearRadius: 46,
      bgm: 'pond',
      mapIcon: 'pond',
      bonfire: {
        id: 'bonfire_misty_pond',
        name: '안개 얕은 연못가 화톳불',
        x: -245,
        z: 190,
        discoveredByDefault: false,
      },
      landmarks: [
        {
          id: 'pond_monolith',
          type: 'spring_monolith',
          label: '안개 연못',
          compassClass: 'poi-pillar',
          x: -290,
          z: 140,
          scale: 1.15,
        },
      ],
      encounters: [
        {
          id: 'enc_shallow_pond_slimes',
          leashRadius: 40,
          enemies: [
            { archetype: 'slime', level: 1, x: -272, z: 132, yaw: 0.4 },
            { archetype: 'slime', level: 1, x: -306, z: 128, yaw: -0.6 },
            { archetype: 'slime', level: 1, x: -288, z: 162, yaw: Math.PI },
            { archetype: 'slime', level: 2, x: -268, z: 152, yaw: 2.2 },
          ],
        },
      ],
      chests: [
        {
          id: 'chest_shallow_pond',
          name: '안개 연못 보물 상자',
          x: -318,
          z: 156,
          yaw: 0.8,
          xpReward: 110,
          drops: { turbidCrystal: 5, enhanceStone: 3 },
        },
      ],
      props: [
        { type: 'pillar', x: -262, z: 158, height: 3.2, scale: 1.0 },
        { type: 'pillar', x: -316, z: 118, height: 2.5, scale: 0.95 },
        { type: 'cairn', x: -254, z: 174, scale: 1.1 },
        { type: 'camp_tent', x: -250, z: 195, yaw: 0.7, scale: 1.0 },
        { type: 'signpost', x: -242, z: 185 },
      ],
    },
    {
      id: 'east_meadow_camp',
      name: '동부 초원 야영지',
      zoneLevelOffset: 1,
      zoneRadius: 76,
      x: 270,
      z: 190,
      padRadius: 24,
      padBlend: 48,
      targetY: 19.0, // Mid-Plateau overlooking the river valley!
      clearRadius: 34,
      bgm: 'meadow',
      mapIcon: 'camp',
      bonfire: {
        id: 'bonfire_east_camp',
        name: '동부 초원 야영지 화톳불',
        x: 248,
        z: 206,
        discoveredByDefault: false,
      },
      landmarks: [
        {
          id: 'east_camp_watchtower',
          type: 'camp_watchtower',
          label: '초원 야영지',
          compassClass: 'poi-camp',
          x: 276,
          z: 178,
          yaw: -0.5,
          scale: 1.15,
          vistaProxy: true,
        },
      ],
      encounters: [
        {
          id: 'enc_east_meadow_camp',
          leashRadius: 34,
          enemies: [
            { archetype: 'shield_raider', level: 4, x: 268, z: 184, yaw: -1.4 },
            { archetype: 'raider', level: 4, x: 270, z: 193, yaw: -1.6 },
            { archetype: 'shaman', level: 4, x: 282, z: 188, yaw: -1.5 },
          ],
        },
      ],
      chests: [
        {
          id: 'chest_east_meadow',
          name: '동부 야영지 보물 상자',
          x: 284,
          z: 194,
          yaw: -Math.PI / 2,
          xpReward: 145,
          drops: { raiderMark: 4, turbidCrystal: 3, enhanceStone: 4 },
        },
      ],
      props: [
        { type: 'brazier', x: 272, z: 188, scale: 1.1 },
        { type: 'palisade', x: 264, z: 177, yaw: 0.4, scale: 1.1 },
        { type: 'palisade', x: 264, z: 200, yaw: -0.4, scale: 1.1 },
        { type: 'palisade', x: 286, z: 184, yaw: 1.4, scale: 1.1 },
        { type: 'palisade', x: 286, z: 196, yaw: 1.7, scale: 1.1 },
        { type: 'crate', x: 278, z: 198, yaw: 0.3, scale: 1.0 },
        { type: 'camp_tent', x: 242, z: 210, yaw: 0.5, scale: 1.0 },
        { type: 'signpost', x: 252, z: 204 },
      ],
    },
    {
      id: 'windmill_ridge',
      name: '바람개비 언덕',
      zoneLevelOffset: 1,
      zoneRadius: 78,
      x: -180,
      z: -140,
      padRadius: 26,
      padBlend: 40,
      targetY: 22.0, // Commanding Mid-Plateau Windmill Vista!
      clearRadius: 38,
      bgm: 'meadow',
      mapIcon: 'bonfire',
      bonfire: {
        id: 'bonfire_windmill_ridge',
        name: '바람개비 언덕 화톳불',
        x: -172,
        z: -128,
        discoveredByDefault: false,
      },
      landmarks: [
        {
          id: 'giant_windmill',
          type: 'windmill',
          label: '바람개비 언덕',
          compassClass: 'poi-camp',
          x: -186,
          z: -146,
          yaw: 0.55,
          scale: 1.25,
          vistaProxy: true,
        },
        { id: 'windmill_cottage', type: 'cottage', x: -162, z: -146, yaw: -1.1, scale: 1.0 },
      ],
      encounters: [
        {
          id: 'enc_windmill_patrol',
          leashRadius: 36,
          enemies: [
            { archetype: 'feral_hound', level: 4, x: -206, z: -124, yaw: 0.5 },
            { archetype: 'feral_hound', level: 4, x: -214, z: -136, yaw: 0.8 },
          ],
        },
      ],
      props: [
        { type: 'crate', x: -176, z: -148, yaw: 0.5, scale: 1.05 },
        { type: 'cairn', x: -158, z: -116, scale: 1.1 },
      ],
    },
    {
      id: 'riverside_ruins',
      name: '강변 고대 유적',
      zoneLevelOffset: 2,
      zoneRadius: 84,
      x: 290,
      z: -120,
      padRadius: 24,
      padBlend: 34,
      targetY: 20.0, // Mid-Plateau overlooking the river bend
      clearRadius: 34,
      bgm: 'roots',
      mapIcon: 'camp',
      bonfire: {
        id: 'bonfire_riverside_ruins',
        name: '강변 고대 유적 입구 화톳불',
        x: 244,
        z: -92,
        discoveredByDefault: false,
      },
      landmarks: [
        {
          id: 'ruins_main_arch',
          type: 'west_gate',
          label: '고대 유적',
          compassClass: 'poi-pillar',
          x: 290,
          z: -128,
          yaw: 0.25,
          scale: 1.15,
          vistaProxy: true,
        },
      ],
      encounters: [
        {
          id: 'enc_riverside_ruins',
          leashRadius: 38,
          enemies: [
            { archetype: 'ruin_construct', level: 6, x: 290, z: -116, yaw: 0 },
            { archetype: 'raider', level: 6, x: 280, z: -112, yaw: -0.3 },
            { archetype: 'shaman', level: 6, x: 296, z: -132, yaw: 0.2 },
          ],
        },
      ],
      chests: [
        {
          id: 'chest_riverside_ruins',
          name: '고대 유적 성물 상자',
          x: 296,
          z: -138,
          yaw: 0.2,
          xpReward: 185,
          drops: { raiderMark: 6, enhanceStone: 5 },
        },
      ],
      props: [
        { type: 'pillar', x: 276, z: -122, height: 5.2, scale: 1.05 },
        { type: 'pillar', x: 304, z: -120, height: 3.8, scale: 1.05 },
        { type: 'pillar', x: 280, z: -104, height: 2.8, scale: 0.95 },
        { type: 'brazier', x: 290, z: -118, scale: 1.0 },
        { type: 'camp_tent', x: 240, z: -96, yaw: 2.1, scale: 1.0 },
        { type: 'signpost', x: 248, z: -89 },
      ],
    },
    {
      id: 'west_foothill_outcrop',
      name: '서부 구릉 전망대',
      zoneLevelOffset: 2,
      zoneRadius: 84,
      x: -320,
      z: -420,
      padRadius: 24,
      padBlend: 38,
      targetY: 26.5, // High Mid-Plateau against the 45~65u Western Cliff Crags
      clearRadius: 34,
      bgm: 'cliffs',
      mapIcon: 'camp',
      bonfire: {
        id: 'bonfire_west_foothill',
        name: '서부 구릉 전망대 화톳불',
        x: -306,
        z: -374,
        discoveredByDefault: false,
      },
      landmarks: [
        {
          id: 'foothill_watch_arch',
          type: 'ruin_arch',
          x: -320,
          z: -404,
          yaw: 0.1,
          scale: 1.1,
        },
      ],
      encounters: [
        {
          id: 'enc_west_foothills',
          leashRadius: 36,
          enemies: [
            { archetype: 'ruin_construct', level: 6, x: -320, z: -422, yaw: 0 },
            { archetype: 'slime', level: 6, x: -328, z: -416, yaw: 0.2 },
            { archetype: 'slime', level: 6, x: -312, z: -416, yaw: -0.2 },
          ],
        },
      ],
      chests: [
        {
          id: 'chest_west_foothill',
          name: '구릉 전망대 보물 상자',
          x: -320,
          z: -436,
          yaw: 0,
          xpReward: 205,
          drops: { turbidCrystal: 6, raiderMark: 3, enhanceStone: 5 },
        },
      ],
      props: [
        { type: 'brazier', x: -312, z: -428, scale: 1.0 },
        { type: 'pillar', x: -334, z: -424, height: 4.5, scale: 1.0 },
        { type: 'camp_tent', x: -300, z: -376, yaw: -0.6, scale: 1.0 },
        { type: 'signpost', x: -310, z: -378 },
      ],
    },
    {
      id: 'north_river_town',
      name: '북부 강변 성채',
      zoneLevelOffset: 3,
      zoneRadius: 92,
      x: 40,
      z: -520,
      padRadius: 30,
      padBlend: 38,
      targetY: 24.0, // Elevated Northern Fortress Plateau
      clearRadius: 42,
      bgm: 'cliffs',
      mapIcon: 'boss',
      bonfire: {
        id: 'bonfire_north_town',
        name: '북부 성채 입구 화톳불',
        x: 24,
        z: -484,
        discoveredByDefault: false,
      },
      landmarks: [
        {
          id: 'north_sky_pillar',
          type: 'sky_light_pillar',
          label: '북부 빛기둥',
          compassClass: 'poi-pillar',
          x: 40,
          z: -544,
          scale: 1.35,
          vistaProxy: true,
        },
        { id: 'north_fort_arch', type: 'west_gate', x: 38, z: -498, yaw: 0, scale: 1.2 },
        { id: 'north_cottage_w', type: 'cottage', x: 10, z: -492, yaw: 0.8, scale: 1.1 },
      ],
      encounters: [
        {
          id: 'north_cliff_boss',
          leashRadius: 34,
          isBossEncounter: true,
          enemies: [{ archetype: 'boss_warden', level: 8, x: 40, z: -526, yaw: 0 }],
        },
      ],
      chests: [
        {
          id: 'chest_north_summit',
          name: '수호자의 성유물 상자',
          x: 50,
          z: -536,
          yaw: -0.5,
          xpReward: 240,
          drops: { giantCore: 2, enhanceStone: 8 },
          requiresBossDefeat: 'north_cliff_boss',
        },
      ],
      props: [
        { type: 'pillar', x: 22, z: -520, height: 5.4, scale: 1.1 },
        { type: 'pillar', x: 58, z: -520, height: 5.4, scale: 1.1 },
        { type: 'pillar', x: 22, z: -536, height: 4.2, scale: 1.05 },
        { type: 'pillar', x: 58, z: -536, height: 4.2, scale: 1.05 },
      ],
    },
    // Step 21: Endless Gauntlet Colosseum Arena (flat 60u-wide circular arena west of town)
    {
      id: 'endless_trial_colosseum',
      name: '무한 시련의 투기장',
      zoneRadius: 38,
      x: -82,
      z: 342,
      padRadius: 30,
      padBlend: 24,
      targetY: 2.4,
      clearRadius: 42,
      bgm: 'cliffs',
      mapIcon: 'boss',
      endlessObelisks: [
        {
          id: 'obelisk_endless_trial',
          name: '무한 시련의 비석',
          x: -52,
          z: 342,
          yaw: Math.PI / 2,
        },
      ],
      props: [
        // 8 symmetrical perimeter stone pillars (radius 29u around (-82, 342))
        { type: 'pillar', x: -82, z: 313, height: 6.2, scale: 1.18 },
        { type: 'pillar', x: -82, z: 371, height: 6.2, scale: 1.18 },
        { type: 'pillar', x: -111, z: 342, height: 6.2, scale: 1.18 },
        { type: 'pillar', x: -61.5, z: 321.5, height: 5.4, scale: 1.1 },
        { type: 'pillar', x: -61.5, z: 362.5, height: 5.4, scale: 1.1 },
        { type: 'pillar', x: -102.5, z: 321.5, height: 5.4, scale: 1.1 },
        { type: 'pillar', x: -102.5, z: 362.5, height: 5.4, scale: 1.1 },
        { type: 'pillar', x: -53, z: 334, height: 4.8, scale: 1.05 },
        { type: 'pillar', x: -53, z: 350, height: 4.8, scale: 1.05 },
        // Entrance braziers flanking the Trial Obelisk
        { type: 'brazier', x: -55, z: 336, scale: 1.05 },
        { type: 'brazier', x: -55, z: 348, scale: 1.05 },
      ],
    },
  ],
};
