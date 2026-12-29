export const WORLD_CONFIG = {
  CHUNK_SIZE: 160,
  REGION_SIZE: 160,
  REGION_HALF: 80,
  TERRAIN_SEGMENTS: 32, // 5.0u crisp low-poly terrain grid (~47% fewer triangles across 5x5 chunks)
  HEIGHTMAP_STEP: 2,    // 2u baked Float32Array resolution (801x801 for 1,600x1,600 world)
  ACTIVE_CHUNK_RADIUS: 2, // 5x5 grid (~350-420u radius around player)
  ACTIVE_REGION_RADIUS: 2,
  FLOATING_ORIGIN_THRESHOLD: 320,
  MAX_CLIMB_SLOPE_DEG: 45,
  GRAVITY: 28,
};

export const PLAYER_CONFIG = {
  RADIUS: 0.55,
  HEIGHT: 1.8,
  EYE_HEIGHT: 1.55,
  // Fixed responsive action-RPG movement & attack feel
  MOVE_SPEED: 7.6,
  MAX_STAMINA: 100,
  STAMINA_REGEN: 30,
  ATTACK_SPEED_MULT: 1.0,
  WEAPON_REACH: 2.85,
  KNOCKBACK_POWER: 6.2,
  JUMP_VELOCITY: 11.2,
  DODGE_DURATION: 0.42,
  DODGE_IFRAMES: 0.3, // 0.3s invulnerability frames
  DODGE_SPEED: 14.2,
  DODGE_STAMINA_COST: 25,
  DODGE_COOLDOWN: 0.12,
  ATTACK_STAMINA_COST: 14,
  ATTACK_BASE_DURATION: 0.4,
  ATTACK_WINDUP_END: 0.22,
  ATTACK_ACTIVE_END: 0.62,
  ATTACK_ARC_DEG: 125,
  STAMINA_REGEN_DELAY: 0.58,
  HURT_IFRAMES: 0.45,
  INTERACT_RANGE: 3.4,
};

export const COMBAT_CONFIG = {
  HITSTOP_DURATION: 0.05, // 50ms standard hitstop
  ULT_HITSTOP_DURATION: 0.08, // 80ms ultimate hitstop
  HIT_FLASH_DURATION: 0.11,
  LIGHT_HIT_SHAKE: 0.18,
  HEAVY_HIT_SHAKE: 0.38,
  ULT_SHAKE: 0.58,
  PLAYER_HURT_SHAKE: 0.3,
};

export const PROGRESSION_CONFIG = {
  MAX_CHAR_LEVEL: 90,
  BASE_MAX_HP: 100,
  HP_PER_LEVEL: 25,
  BASE_ATK: 20,
  ATK_PER_LEVEL: 5,
  MAX_SKILL_LEVEL: 10,
  WORLD_LEVEL_ENEMY_BONUS: 5,
  WORLD_LEVEL_REWARD_MULT: 0.5, // +50% XP & drops per WL
  WORLD_LEVEL_RARITY_BONUS: 0.25, // +25% artifact rarity & enhance mat bonus per WL (Step 16 ready)
};

export const SP_CONFIG = {
  START_SP: 1,
  SKILL_UPGRADE_COST: 1,
  ON_LEVEL_UP: 1,
  ON_STORY_QUEST: 1,
  ON_FIRST_BOSS_KILL: 2,
  ON_DAILY_ALL_CLEAR: 1,
};

export const ASCENSION_RANKS = [
  {
    rank: 0,
    label: 'Rank 0 (초기)',
    maxSingle: 4, // Allows testing any 1 skill at Lv.4 (4/1/1/1 = total 7) via free reset!
    maxTotal: 7,
    req: null,
  },
  {
    rank: 1,
    label: 'Rank 1 (초급 돌파)',
    maxSingle: 5,
    maxTotal: 14,
    req: { turbidCrystal: 30, totalKills: 40 },
  },
  {
    rank: 2,
    label: 'Rank 2 (중급 돌파)',
    maxSingle: 7,
    maxTotal: 24,
    req: { raiderMark: 50, giantCore: 5, totalKills: 150 },
  },
  {
    rank: 3,
    label: 'Rank 3 (극한 돌파)',
    maxSingle: 10,
    maxTotal: 40,
    req: { giantCore: 20, totalKills: 500 },
  },
];

export const SKILL_ENERGY_CONFIG = {
  MAX_ENERGY: 100,
  ON_NORMAL_HIT: 3.5, // Tuned down from 6 so Ultimate feels earned via full skill rotation
  ON_SKILL_USE: 11,   // Tuned down from 18
  ON_KILL: 9,         // Tuned down from 15
};

export const ENEMY_SCALING_CONFIG = {
  HP_PER_LEVEL: 0.35, // HP = baseHP * (1 + (Lv - 1) * 0.35)
  ATK_PER_LEVEL: 0.22, // ATK = baseATK * (1 + (Lv - 1) * 0.22)
};

export function getCharLevelRequiredXp(level) {
  return Math.floor(180 * Math.pow(Math.max(1, level), 1.9));
}

export function getSkillUpgradeCost() {
  return SP_CONFIG.SKILL_UPGRADE_COST;
}
