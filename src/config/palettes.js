/**
 * Biome color palettes & FogExp2 atmosphere settings.
 * Tuned for low-saturation readability: clear terrain elevation, gray cliffs, soft blue-gray fog.
 */
export const PALETTES = {
  dawnMeadow: {
    name: 'Dawn Meadow',
    sky: 0x5ca4eb,
    skyZenith: 0x1e60bf,
    skyMid: 0x569ee8,
    skyHorizon: 0xb4daf6,
    sunGlowColor: 0xfff0cc,
    fogColor: 0xadd5f2,
    fogDensity: 0.00285, // Synced with camera.far=650 & 5x5 chunk streaming (~380-420u fade)
    // High-contrast warm sun vs cool sky/deep earth shadow fill (ACESFilmic tuned)
    ambientLight: 0xd4e6fa,
    ambientIntensity: 0.28,
    hemiSky: 0x8cc9fb,
    hemiGround: 0x324034,
    hemiIntensity: 0.74,
    sunColor: 0xffe8c6,
    sunIntensity: 1.92,
    // Terrain vertex colors
    grassLow: 0x5a6f52,
    grassMid: 0x6f8461,
    grassHigh: 0x82946f,
    cliffBrown: 0x7a6f62, // Warm weathered brown-gray cliff rock (>22 deg)
    cliffRock: 0x686e75,  // Cool slate cliff rock
    cliffDark: 0x4c5158,  // Steep crag shadow face
    roadDirt: 0x9d917a,
    shoreSand: 0x93927d,
    water: 0x4d889e,
    // Prop & landmark colors
    stoneLight: 0x9ca3a8,
    stoneMid: 0x777e84,
    stoneDark: 0x565c62,
    woodDark: 0x5d4c3e,
    woodMid: 0x7a644e,
    foliageDark: 0x475c48,
    foliageMid: 0x5a7057,
    bonfireEmber: 0xeb8d3b,
    bonfireCore: 0xffd584,
    pillarStone: 0x8d959c,
    pillarGlow: 0x9ce7f5,
    chestWood: 0x6f533b,
    chestTrim: 0xc7a75e,
  },
};

export function getPalette(key = 'dawnMeadow') {
  return PALETTES[key] || PALETTES.dawnMeadow;
}
