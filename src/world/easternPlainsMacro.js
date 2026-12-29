/**
 * Layer 1 — Macro World Blueprint: 동부 들판 1차 슬라이스 (Eastern Plains Slice)
 * Scale: 1,600 x 1,600 u (10 x 10 chunks of 160u), embedded inside the 6,000u continental grid.
 *
 * Director-level authoring ONLY:
 * - Macro river & road splines, bridges, shallow pond, and 7 sparse POIs (spaced 260~420u apart).
 * - ZERO manual tree/boulder coordinates — all rolling topography and low-density nature are
 *   synthesized deterministically by TerrainEngine (Layer 2) and BiomePCG (Layer 3).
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

  // Deterministic Low-Density Biome PCG Rules (Engine executes per chunk via InstancedMesh)
  biomePcg: {
    treeCellSize: 22,
    groveNoiseScale: 0.0085,
    groveThreshold: 0.56, // ~70% open rolling meadow, ~30% sparse natural pine groves
    treeDensityInGrove: 0.52,
    loneTreeDensity: 0.035,
    boulderCellSize: 34,
    boulderDensity: 0.14,
    foothillBoulderBoost: 0.24,
    roadClearance: 10.5,
    riverClearance: 11.5,
    pondClearance: 10.0,
    maxTreeSlopeDeg: 26,
  },

  // Irregular-Spacing Field Monster PCG Rules (strictly filtered by terrain.isValidMonsterGround)
  fieldMonsterPcg: {
    cellSize: 150,
    jitterRatio: 0.64,
    presenceChance: 0.6,
    minPackSpacing: 98,
    hubX: 0,
    hubZ: 320,
  },

  // Macro River Splines (auto-carved riverbed + continuous water ribbon)
  rivers: [
    {
      id: 'main_eastern_river',
      name: '동부 대하',
      width: 24,
      bankWidth: 18,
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
      width: 11,
      bankWidth: 26,
      depth: 1.35,
      waterLevel: -0.9,
      points: [
        [-490, -325],
        [-310, -285],
        [-115, -245],
        [78, -175],
      ],
    },
  ],

  // Main Dirt Road Network (auto-leveled cross slope + warm dirt trail coloring)
  roads: [
    {
      id: 'central_to_north_highway',
      width: 6.2,
      points: [
        [0, 320],
        [-35, 165],
        [-125, 10],
        [-180, -140],
        [-105, -310],
        [-15, -425],
        [40, -520],
      ],
    },
    {
      id: 'east_bridge_loop',
      width: 5.6,
      points: [
        [0, 320],
        [56, 315],
        [80, 315],
        [104, 315],
        [165, 280],
        [225, 240],
        [270, 190],
        [305, 50],
        [290, -120],
        [195, -205],
        [114, -235],
        [90, -235],
        [66, -235],
        [-25, -265],
        [-105, -310],
      ],
    },
    {
      id: 'pond_and_foothill_trail',
      width: 5.2,
      points: [
        [0, 320],
        [-115, 275],
        [-215, 210],
        [-290, 140],
        [-355, -20],
        [-345, -230],
        [-320, -420],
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
      yaw: Math.PI / 2, // Spans East-West across the North-South river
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

  // Shallow Ponds / Springs (auto-carved depression + shimmering water plane + BGM zone)
  ponds: [
    {
      id: 'misty_shallow_pond',
      name: '안개 얕은 연못',
      x: -290,
      z: 140,
      radius: 56,
      flatRadius: 24,
      depth: 2.1,
      waterLevel: -1.15,
      waterRadius: 34,
    },
  ],

  // 7 Sparse Handcrafted Adventure POIs (spaced 260~420u apart for true open-world breathing room)
  pois: [
    {
      id: 'central_river_town',
      name: '중부 강변 마을',
      zoneRadius: 68,
      x: 0,
      z: 320,
      padRadius: 26,
      padBlend: 24,
      targetY: 2.2,
      clearRadius: 34,
      bgm: 'meadow',
      mapIcon: 'bonfire',
      bonfire: {
        id: 'bonfire_central_town',
        name: '중부 강변 화톳불',
        x: 0,
        z: 320,
        discoveredByDefault: true,
      },
      landmarks: [
        { id: 'central_town_arch_n', type: 'ruin_arch', x: -8, z: 296, yaw: 0.15, scale: 1.05 },
        { id: 'central_town_house_w', type: 'cottage', x: -17, z: 328, yaw: 0.9, scale: 1.15 },
        { id: 'central_town_house_s', type: 'cottage', x: 15, z: 338, yaw: -0.6, scale: 1.05 },
      ],
      props: [
        { type: 'signpost', x: 6, z: 312 },
        { type: 'brazier', x: -11, z: 312, scale: 0.95 },
        { type: 'crate', x: 10, z: 328, yaw: 0.4, scale: 1.0 },
      ],
    },
    {
      id: 'misty_shallow_pond_poi',
      name: '안개 얕은 연못',
      zoneRadius: 82,
      x: -290,
      z: 140,
      padRadius: 0, // Pond basin handles elevation
      clearRadius: 46,
      bgm: 'pond',
      mapIcon: 'pond',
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
          drops: { turbidCrystal: 5 },
        },
      ],
      props: [
        { type: 'pillar', x: -262, z: 158, height: 3.2, scale: 1.0 },
        { type: 'pillar', x: -316, z: 118, height: 2.5, scale: 0.95 },
        { type: 'cairn', x: -254, z: 174, scale: 1.1 },
      ],
    },
    {
      id: 'east_meadow_camp',
      name: '동부 초원 야영지',
      zoneRadius: 68,
      x: 270,
      z: 190,
      padRadius: 22,
      padBlend: 24,
      targetY: 7.8,
      clearRadius: 34,
      bgm: 'meadow',
      mapIcon: 'camp',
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
          leashRadius: 36,
          enemies: [
            { archetype: 'raider', level: 4, x: 262, z: 186, yaw: -1.4 },
            { archetype: 'raider', level: 4, x: 264, z: 196, yaw: -1.6 },
            { archetype: 'shaman', level: 4, x: 277, z: 190, yaw: -1.5 },
          ],
        },
      ],
      chests: [
        {
          id: 'chest_east_meadow',
          name: '동부 야영지 보물 상자',
          x: 282,
          z: 194,
          yaw: -Math.PI / 2,
          xpReward: 145,
          drops: { raiderMark: 4, turbidCrystal: 3 },
        },
      ],
      props: [
        { type: 'brazier', x: 270, z: 190, scale: 1.1 },
        { type: 'palisade', x: 262, z: 179, yaw: 0.4, scale: 1.1 },
        { type: 'palisade', x: 262, z: 201, yaw: -0.4, scale: 1.1 },
        { type: 'palisade', x: 285, z: 185, yaw: 1.4, scale: 1.1 },
        { type: 'palisade', x: 285, z: 196, yaw: 1.7, scale: 1.1 },
        { type: 'crate', x: 278, z: 198, yaw: 0.3, scale: 1.0 },
      ],
    },
    {
      id: 'windmill_ridge',
      name: '바람개비 언덕',
      zoneRadius: 78,
      x: -180,
      z: -140,
      padRadius: 24,
      padBlend: 44,
      targetY: 13.5,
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
            { archetype: 'raider', level: 5, x: -206, z: -124, yaw: 0.5 },
            { archetype: 'slime', level: 4, x: -214, z: -136, yaw: 0.8 },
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
      zoneRadius: 72,
      x: 290,
      z: -120,
      padRadius: 22,
      padBlend: 24,
      targetY: 7.2,
      clearRadius: 34,
      bgm: 'roots',
      mapIcon: 'camp',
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
            { archetype: 'raider', level: 6, x: 282, z: -116, yaw: -0.3 },
            { archetype: 'raider', level: 6, x: 298, z: -114, yaw: 0.4 },
            { archetype: 'shaman', level: 6, x: 292, z: -134, yaw: 0 },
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
          drops: { raiderMark: 6 },
        },
      ],
      props: [
        { type: 'pillar', x: 276, z: -122, height: 5.2, scale: 1.05 },
        { type: 'pillar', x: 304, z: -120, height: 3.8, scale: 1.05 },
        { type: 'pillar', x: 280, z: -104, height: 2.8, scale: 0.95 },
        { type: 'brazier', x: 290, z: -118, scale: 1.0 },
      ],
    },
    {
      id: 'west_foothill_outcrop',
      name: '서부 구릉 전망대',
      zoneRadius: 72,
      x: -320,
      z: -420,
      padRadius: 22,
      padBlend: 38,
      targetY: 16.0,
      clearRadius: 34,
      bgm: 'cliffs',
      mapIcon: 'camp',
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
            { archetype: 'slime', level: 6, x: -328, z: -418, yaw: 0.2 },
            { archetype: 'slime', level: 6, x: -312, z: -416, yaw: -0.2 },
            { archetype: 'shaman', level: 7, x: -320, z: -430, yaw: 0 },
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
          drops: { turbidCrystal: 6, raiderMark: 3 },
        },
      ],
      props: [
        { type: 'brazier', x: -312, z: -428, scale: 1.0 },
        { type: 'pillar', x: -334, z: -424, height: 4.5, scale: 1.0 },
      ],
    },
    {
      id: 'north_river_town',
      name: '북부 강변 성채',
      zoneRadius: 92,
      x: 40,
      z: -520,
      padRadius: 28,
      padBlend: 34,
      targetY: 11.0,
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
          drops: { giantCore: 2 },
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
  ],
};
