// Shared world constants, in metres (world space). SPEC.md fixes these; change them only with a DECISIONS.md row.
// Island disc radius (safe 12-16; trees, rocks and the waterfall are placed from it).
export const ISLAND_RADIUS = 14;
// How far from the centre Tiko may walk (keep below ISLAND_RADIUS).
export const WALKABLE_RADIUS = 13;
// Tiko's height in metres; the GLB is scaled to this (safe 1.2-2.2).
export const TIKO_HEIGHT = 1.6;
// Tiko's start spot (x, y, z).
export const START = [0, 0, 1];
// Machine centres: windmill, fountain, greenhouse. Also the centres of their restoration waves.
export const MACHINE_POSITIONS = [
  [-7.5, 0, -3],
  [6.5, 0, -4],
  [0.5, 0, 7.5],
];
// Where Tiko stands to repair each machine (same order as above).
export const WORK_SPOTS = [
  [-5.6, 0, -1.6],
  [4.6, 0, -2.9],
  [0.5, 0, 5],
];
// Heart Tree base (x, y, z): in the V between the windmill and fountain paths, just north of the junction.
export const HEART_TREE_POSITION = [0, 0, -0.6];
// Waterfall lip: angle around the island (radians from +z towards +x; the old curtain used the same angle) and
// the stream that feeds it from the pond (pond centre (3.5, 3), radius 2.4). Points (x, z) in metres; the
// stream passes east of the greenhouse and ends just past the rim (radius 14). Width = water surface, metres.
export const WATERFALL_ANGLE = 0.232;
export const STREAM_POINTS = [[3.75, 5.35], [4.25, 6.9], [4.55, 8.6], [4.35, 10.4], [3.75, 12.2], [3.236, 13.69]];
export const STREAM_WIDTH = 1.3;
// Restored (true) colours. The frozen look is derived from these in gardenMaterial.js
// (luminance + cool tint), so every material keeps its own light/dark structure when grey.
export const COLORS = {
  // Hex colours 0xRRGGBB. Any value works; mid-bright colours keep the toon light bands readable.
  frozen: 0x86c45e, // island top / meadow (name kept for API stability)
  stone: 0x8d7b69,
  path: 0xd8bb8c,
  sky: 0x99aeb8,
  grass: 0x5aa83f,
  trunk: 0x8a5b3a,
  leaf: 0x4fae52,
  metal: 0x59656b,
};
