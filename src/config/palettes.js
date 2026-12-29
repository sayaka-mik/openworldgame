/**
 * Biome color palettes & FogExp2 atmosphere settings.
 * Tuned for low-saturation readability: clear terrain elevation, gray cliffs, soft blue-gray fog.
 */
export const PALETTES = {
  dawnMeadow: {
    name: 'Dawn Meadow',
    sky: 0x5ca4eb,
    skyZenith: 0x266ecc,
    skyMid: 0x58a0e8,
    skyHorizon: 0x9cd0f5,
    fogColor: 0xa2d1f4,
    fogDensity: 0.00115, // Clear atmospheric haze revealing distant 90-180u mountain skyline ring
    ambientLight: 0xdceafb,
    ambientIntensity: 0.72,
    hemiSky: 0x94ccf8,
    hemiGround: 0x576752,
    hemiIntensity: 0.65,
    sunColor: 0xfff5e4,
    sunIntensity: 1.38,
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
