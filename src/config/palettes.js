/**
 * Biome color palettes & FogExp2 atmosphere settings.
 * Tuned for low-saturation readability: clear terrain elevation, gray cliffs, soft blue-gray fog.
 */
export const PALETTES = {
  dawnMeadow: {
    name: 'Dawn Meadow',
    sky: 0xa6b9c8,
    fogColor: 0xa2b5c4,
    fogDensity: 0.0023, // Spacious horizon mist (~450-650u open sightlines)
    ambientLight: 0xdbe6ef,
    ambientIntensity: 0.74,
    hemiSky: 0xc5d8e6,
    hemiGround: 0x576353,
    hemiIntensity: 0.6,
    sunColor: 0xfff1dc,
    sunIntensity: 1.28,
    // Terrain vertex colors
    grassLow: 0x5d7056,
    grassMid: 0x718565,
    grassHigh: 0x829273,
    cliffRock: 0x6b7178,
    cliffDark: 0x53595f,
    roadDirt: 0x9b907b,
    shoreSand: 0x93927d,
    water: 0x52889b,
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
