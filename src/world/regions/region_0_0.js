import { normalizeRegion } from '../regionSchema.js';

/**
 * Region (0, 0) — 여명의 분지 (Dawn Basin)
 * Phase 1 Vertical Slice implementing need.md's 4 iconic handcrafted zones
 * plus outer horizon ridges and 4 cardinal border anchors for seamless horizontal expansion.
 *
 * Coordinate convention:
 *   +X = East, -X = West, +Z = South, -Z = North, +Y = Up
 */
export const region_0_0 = normalizeRegion({
  id: 'dawn_basin',
  coord: [0, 0],
  name: '여명의 분지',
  palette: 'dawnMeadow',
  baseHeight: 0,

  // Border handoff anchors for future Region (0,-1), (1,0), (0,1), (-1,0)
  anchors: {
    north: { offset: 0, y: 10.5, width: 14, type: 'boss_gate' },
    east: { offset: 0, y: 1.5, width: 16, type: 'open' },
    south: { offset: 0, y: 0.2, width: 16, type: 'open' },
    west: { offset: 0, y: 0.2, width: 16, type: 'pass' },
  },

  terrainFeatures: [
    // 1) Central Sanctuary Mound (0, 0)
    { type: 'plateau', x: 0, z: 0, flatRadius: 8.5, radius: 17, height: 0.65 },

    // 2) South Lowland Spring Basin (0, +40) — shallow walkable wading spring
    {
      type: 'basin',
      x: 0,
      z: 40,
      flatRadius: 8.5,
      radius: 23,
      depth: 2.05,
      waterLevel: -1.42,
      waterRadius: 14.5,
    },

    // 3) East Gentle Hill Camp (+45, 0)
    { type: 'hill', x: 45, z: 0, flatRadius: 12.5, radius: 28, height: 4.8, power: 1.35 },

    // Scenic West Lookout Rise (balances west sightline without blocking west pass)
    { type: 'hill', x: -42, z: -20, flatRadius: 5, radius: 20, height: 3.8, power: 1.4 },
    { type: 'hill', x: -38, z: 28, flatRadius: 4, radius: 19, height: 2.9, power: 1.4 },

    // Outer corner ridges framing the valley naturally (leaving cardinal border anchors open)
    {
      type: 'ridge',
      points: [
        [-72, -32],
        [-58, -56],
        [-30, -68],
      ],
      width: 24,
      height: 11.5,
      flatTop: 3,
    },
    {
      type: 'ridge',
      points: [
        [30, -68],
        [56, -54],
        [72, -28],
      ],
      width: 24,
      height: 10.5,
      flatTop: 3,
    },
    {
      type: 'ridge',
      points: [
        [66, 26],
        [52, 54],
        [24, 70],
      ],
      width: 22,
      height: 6.5,
    },
    {
      type: 'ridge',
      points: [
        [-24, 70],
        [-54, 56],
        [-68, 28],
      ],
      width: 22,
      height: 6.0,
    },

    // 4) North Elevated Boss Cliff Plateau (0, -60)
    {
      type: 'plateau',
      x: 0,
      z: -60,
      flatRadius: 14.5,
      radius: 24,
      height: 10.5,
      rockyRim: true,
    },

    // 4b) North Narrow Cliff Ascent Ramp (carves walkable ~20.6 deg climb + flanking steep cliff walls)
    {
      type: 'ramp',
      from: [0, -20],
      to: [0, -47],
      width: 7.4,
      shoulderWidth: 2.8,
      startY: 0.7,
      endY: 10.5,
      wallHeight: 5.8,
      wallWidth: 9.5,
    },

    // Handcrafted Trails radiating from the Central Bonfire
    {
      type: 'road',
      width: 3.6,
      points: [
        [0, 6],
        [-1.5, 16],
        [0, 26],
      ],
    },
    {
      type: 'road',
      width: 3.8,
      points: [
        [7, 0],
        [20, 3.2],
        [32, 1.8],
        [43, 0],
      ],
    },
    {
      type: 'road',
      width: 4.0,
      points: [
        [0, -7],
        [0, -20],
      ],
    },
    {
      type: 'road',
      width: 3.6,
      points: [
        [-7, 0],
        [-26, -2.5],
        [-48, 0.5],
        [-74, 0],
      ],
    },
  ],

  // Named Zones for Discovery Banner & F3 Debug HUD
  zones: [
    { id: 'bonfire_sanctuary', name: '여명의 화톳불', x: 0, z: 0, radius: 14 },
    { id: 'south_spring', name: '고요한 저지대 샘물', x: 0, z: 40, radius: 22 },
    { id: 'east_hill_camp', name: '바람언덕 야영지', x: 45, z: 0, radius: 21 },
    { id: 'north_ascent', name: '좁은 절벽 오르막', x: 0, z: -34, radius: 14 },
    { id: 'north_boss_summit', name: '승천의 절벽 정상', x: 0, z: -60, radius: 19 },
    { id: 'west_horizon_pass', name: '서쪽 폐허 관문', x: -64, z: 0, radius: 16 },
  ],

  // Landmarks (vistaProxy: true stays visible even from distant regions)
  landmarks: [
    {
      id: 'north_sky_pillar',
      type: 'sky_light_pillar',
      label: '빛기둥',
      compassClass: 'poi-pillar',
      x: 0,
      z: -71.5,
      scale: 1.05,
      vistaProxy: true,
    },
    { id: 'north_arch_entry', type: 'ruin_arch', x: 0, z: -21, yaw: 0, scale: 1.0 },
    { id: 'north_arch_mid', type: 'ruin_arch', x: 0, z: -35, yaw: 0, scale: 0.92 },
    {
      id: 'east_watchtower',
      type: 'camp_watchtower',
      label: '야영지',
      compassClass: 'poi-camp',
      x: 49,
      z: -9.5,
      yaw: -0.4,
      scale: 1.0,
      vistaProxy: false,
    },
    { id: 'south_spring_monolith', type: 'spring_monolith', x: 0, z: 40, scale: 1.0 },
    {
      id: 'west_expansion_gate',
      type: 'west_gate',
      x: -71,
      z: 0,
      yaw: Math.PI / 2,
      scale: 1.05,
      vistaProxy: true,
    },
  ],

  // Handcrafted Tactical Encounters (with explicit enemy levels for scaling & World Level)
  encounters: [
    {
      id: 'south_spring_slimes',
      zoneId: 'south_spring',
      centerX: 0,
      centerZ: 40,
      leashRadius: 24,
      enemies: [
        { archetype: 'slime', level: 1, x: -7.5, z: 32.0, yaw: 0.3 },
        { archetype: 'slime', level: 1, x: 8.5, z: 34.5, yaw: -0.5 },
        { archetype: 'slime', level: 1, x: 0.5, z: 49.5, yaw: Math.PI },
      ],
    },
    {
      id: 'east_hill_camp_squad',
      zoneId: 'east_hill_camp',
      centerX: 45,
      centerZ: 0,
      leashRadius: 26,
      rewardChestId: 'chest_east_camp',
      enemies: [
        { archetype: 'raider', level: 4, x: 38.5, z: -3.5, yaw: -Math.PI / 2 },
        { archetype: 'raider', level: 4, x: 40.5, z: 4.5, yaw: -Math.PI / 2 },
        { archetype: 'shaman', level: 4, x: 49.5, z: -1.5, yaw: -Math.PI / 2 },
      ],
    },
    {
      id: 'north_cliff_boss',
      zoneId: 'north_boss_summit',
      centerX: 0,
      centerZ: -60,
      leashRadius: 24,
      isBossEncounter: true,
      enemies: [{ archetype: 'boss_warden', level: 8, x: 0, z: -61.5, yaw: 0 }],
    },
  ],

  // Interactables: Bonfire & Reward Chests
  interactables: [
    {
      id: 'bonfire_dawn_center',
      type: 'bonfire',
      name: '여명의 화톳불',
      x: 0,
      z: 0,
    },
    {
      id: 'chest_east_camp',
      type: 'chest',
      name: '바람언덕 보물 상자',
      x: 53.5,
      z: 1.8,
      yaw: -Math.PI / 2,
      xpReward: 140,
      drops: { raiderMark: 4, turbidCrystal: 4 },
    },
    {
      id: 'chest_north_summit',
      type: 'chest',
      name: '수호자의 성유물 상자',
      x: 6.2,
      z: -67.5,
      yaw: -0.5,
      xpReward: 210,
      drops: { giantCore: 2 },
      requiresBossDefeat: 'north_cliff_boss',
    },
  ],

  // Intentionally Placed Environmental Props (zero Math.random)
  props: [
    // Central Bonfire Crossroads
    { type: 'signpost', x: 3.4, z: -3.6 },
    { type: 'cairn', x: -6.2, z: -5.8, scale: 1.0 },
    { type: 'cairn', x: 6.5, z: 5.5, scale: 0.9 },
    { type: 'pine', x: -12.5, z: -10.5, scale: 1.15, yaw: 0.4 },
    { type: 'pine', x: 13.5, z: -11.0, scale: 1.05, yaw: 1.2 },
    { type: 'pine', x: -13.0, z: 12.5, scale: 1.0, yaw: 2.1 },
    { type: 'boulder', x: 11.5, z: 10.5, scale: 1.2, yaw: 0.7 },

    // Trail & South Spring Basin framing
    { type: 'cairn', x: -3.6, z: 18.0, scale: 0.9 },
    { type: 'boulder', x: -14.5, z: 34.0, scale: 1.6, yaw: 0.4 },
    { type: 'boulder', x: 15.5, z: 33.5, scale: 1.45, yaw: 1.8 },
    { type: 'boulder', x: -12.0, z: 50.5, scale: 1.8, yaw: 2.5, dark: true },
    { type: 'boulder', x: 13.5, z: 49.5, scale: 1.5, yaw: 1.1 },
    { type: 'pine', x: -19.5, z: 28.5, scale: 1.25, yaw: 0.3 },
    { type: 'pine', x: 20.5, z: 29.0, scale: 1.15, yaw: 1.7 },
    { type: 'pine', x: -17.5, z: 55.0, scale: 1.3, yaw: 2.3 },
    { type: 'pine', x: 18.0, z: 56.0, scale: 1.2, yaw: 0.9 },
    { type: 'pillar', x: -8.5, z: 26.5, height: 3.1, scale: 0.95, yaw: 0.2 },
    { type: 'pillar', x: 8.5, z: 26.5, height: 2.6, scale: 0.95, yaw: 1.1 },

    // East Gentle Hill Camp structures & perimeter
    { type: 'cairn', x: 22.0, z: 6.2, scale: 0.9 },
    { type: 'brazier', x: 44.5, z: 0.4, scale: 1.05 },
    { type: 'palisade', x: 37.5, z: -8.5, yaw: 0.45, scale: 1.05 },
    { type: 'palisade', x: 42.5, z: -10.5, yaw: 0.08, scale: 1.05 },
    { type: 'palisade', x: 37.5, z: 9.2, yaw: -0.42, scale: 1.05 },
    { type: 'palisade', x: 43.0, z: 10.8, yaw: -0.1, scale: 1.05 },
    { type: 'palisade', x: 56.5, z: -5.2, yaw: 1.35, scale: 1.05 },
    { type: 'palisade', x: 56.8, z: 5.5, yaw: 1.75, scale: 1.05 },
    { type: 'crate', x: 51.0, z: 4.8, yaw: 0.35, scale: 1.0 },
    { type: 'crate', x: 46.5, z: -6.2, yaw: 1.1, scale: 0.95 },
    { type: 'boulder', x: 33.5, z: -11.5, scale: 1.5, yaw: 0.8 },
    { type: 'pine', x: 30.0, z: -16.5, scale: 1.25, yaw: 0.5 },
    { type: 'pine', x: 58.0, z: -14.0, scale: 1.35, yaw: 2.0 },
    { type: 'pine', x: 57.5, z: 14.5, scale: 1.2, yaw: 1.3 },
    { type: 'pine', x: 31.5, z: 16.5, scale: 1.15, yaw: 2.6 },

    // North Cliff Ascent & Boss Summit framing
    { type: 'cairn', x: -4.5, z: -14.5, scale: 1.0 },
    { type: 'cairn', x: 4.5, z: -14.5, scale: 1.0 },
    { type: 'boulder', x: -7.5, z: -26.0, scale: 1.85, yaw: 0.3, dark: true },
    { type: 'boulder', x: 7.5, z: -27.5, scale: 1.95, yaw: 1.9, dark: true },
    { type: 'boulder', x: -8.0, z: -41.0, scale: 2.1, yaw: 1.2, dark: true },
    { type: 'boulder', x: 8.2, z: -42.5, scale: 2.0, yaw: 2.4, dark: true },
    { type: 'pillar', x: -11.5, z: -54.0, height: 4.8, scale: 1.05 },
    { type: 'pillar', x: 11.5, z: -54.0, height: 4.8, scale: 1.05 },
    { type: 'pillar', x: -12.5, z: -65.5, height: 3.6, scale: 1.0 },
    { type: 'pillar', x: 12.5, z: -65.5, height: 3.6, scale: 1.0 },

    // West Ruins Trail (gives adventure sightline & leads to West Horizon Gate)
    { type: 'pillar', x: -22.0, z: -6.5, height: 3.4, scale: 0.95 },
    { type: 'pillar', x: -24.5, z: 5.2, height: 2.3, scale: 0.95 },
    { type: 'pillar', x: -46.0, z: -5.5, height: 4.1, scale: 1.0 },
    { type: 'pillar', x: -48.0, z: 6.8, height: 3.2, scale: 1.0 },
    { type: 'boulder', x: -35.0, z: -14.0, scale: 1.7, yaw: 0.9 },
    { type: 'pine', x: -30.0, z: -22.0, scale: 1.3, yaw: 0.6 },
    { type: 'pine', x: -50.0, z: -20.0, scale: 1.25, yaw: 1.8 },
    { type: 'pine', x: -34.0, z: 22.0, scale: 1.2, yaw: 2.4 },
    { type: 'pine', x: -55.0, z: 18.0, scale: 1.35, yaw: 1.1 },
    { type: 'cairn', x: -60.0, z: -3.8, scale: 1.0 },
  ],
});
