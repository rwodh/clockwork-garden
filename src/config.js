export const ISLAND_RADIUS = 14;
export const WALKABLE_RADIUS = 13;
export const TIKO_HEIGHT = 1.6;
export const START = [0, 0, 1];
export const MACHINE_POSITIONS = [
  [-7.5, 0, -3],
  [6.5, 0, -4],
  [0.5, 0, 7.5],
];
export const WORK_SPOTS = [
  [-5.6, 0, -1.6],
  [4.6, 0, -2.9],
  [0.5, 0, 5],
];
// Restored (true) colours. The frozen look is derived from these in gardenMaterial.js
// (luminance + cool tint), so every material keeps its own light/dark structure when grey.
export const COLORS = {
  frozen: 0x86c45e, // island top / meadow (name kept for API stability)
  stone: 0x8d7b69,
  path: 0xd8bb8c,
  sky: 0x99aeb8,
  grass: 0x5aa83f,
  trunk: 0x8a5b3a,
  leaf: 0x4fae52,
  metal: 0x59656b,
};
