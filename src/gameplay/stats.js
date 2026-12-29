import {
  ASCENSION_RANKS,
  PLAYER_CONFIG,
  PROGRESSION_CONFIG,
  getCharLevelRequiredXp,
  getSkillUpgradeCost,
} from '../config/constants.js';

export const MATERIAL_LABELS = {
  turbidCrystal: '탁한 결정',
  raiderMark: '약탈자의 표식',
  giantCore: '거인의 핵',
};

export const ACTIVE_SKILL_KEYS = ['flash', 'water', 'crimson'];
export const SKILL_ORDER = ['flash', 'water', 'crimson', 'judgment'];

export const SKILL_META = {
  flash: {
    key: 'flash',
    glyph: '✦',
    name: '섬광 재단',
    shortName: '섬광',
    cooldown: 10,
    accent: '#8fe6f5',
    summary: '전방 12u 돌진 베기 + 6초 무기 인챈트(평타 +35%)',
    lv4: 'Lv.4: 타격 위치에 검인형 1기 소환(12초, 2초마다 자동 참격)',
    lv7: 'Lv.7: 검인형 2기 소환(16초, 피해량 대폭 강화)',
  },
  water: {
    key: 'water',
    glyph: '◈',
    name: '청수의 막간',
    shortName: '청수',
    cooldown: 14,
    accent: '#6cc8e0',
    summary: '즉시 MaxHP 25% 회복 + 6초간 초당 5% 지속 회복',
    lv4: 'Lv.4: 지속 중 받는 피해 15% 감소',
    lv7: 'Lv.7: 시전 시 HP 60% 이하면 치유량 1.4배',
  },
  crimson: {
    key: 'crimson',
    glyph: '❖',
    name: '심홍의 갈채',
    shortName: '심홍',
    cooldown: 20,
    accent: '#e86868',
    summary: '12초간 적중 시 MaxHP 4% 자해(하한 50%), 모든 피해 +(40+Lv×5)%',
    lv4: 'Lv.4: 지속 15초 연장 + 버프 중 궁극기 에너지 획득 +30%',
    lv7: 'Lv.7: 쿨타임 16초로 단축',
  },
  judgment: {
    key: 'judgment',
    glyph: '⬡',
    name: '단층의 심판',
    shortName: '심판',
    cooldown: 3,
    isUltimate: true,
    accent: '#f0c46c',
    summary: '에너지 100 소모 · 반경 10u 방사형 균열 광역 폭딜 + 80ms 히트스톱',
    lv4: 'Lv.4: 범위 13u 확장 + 0.6초 후 2차 여진 폭발',
    lv7: 'Lv.7: 일반 적 1.5초 기절 추가',
  },
};

/**
 * Character Auto-Leveling, Skill Upgrade/Lock, Drop Inventory & World Level State.
 */
export class PlayerStats {
  constructor(saved = null) {
    this.level = saved?.level ?? 1;
    this.levelXp = saved?.levelXp ?? 0;
    this.xp = saved?.xp ?? 0; // Spendable XP for skill upgrades
    this.ascensionRank = saved?.ascensionRank ?? 0;
    this.worldLevel = saved?.worldLevel ?? 0;
    this.totalKills = saved?.totalKills ?? 0;

    this.materials = {
      turbidCrystal: saved?.materials?.turbidCrystal ?? 0,
      raiderMark: saved?.materials?.raiderMark ?? 0,
      giantCore: saved?.materials?.giantCore ?? 0,
    };

    this.skills = {
      flash: saved?.skills?.flash ?? 1,
      water: saved?.skills?.water ?? 1,
      crimson: saved?.skills?.crimson ?? 1,
      judgment: saved?.skills?.judgment ?? 1,
    };

    // Active skill assigned to E shortcut; remaining 2 active skills map to 1 and 2
    this.eSkill = ACTIVE_SKILL_KEYS.includes(saved?.eSkill) ? saved.eSkill : 'flash';
  }

  setESkill(skillKey) {
    if (!ACTIVE_SKILL_KEYS.includes(skillKey)) return false;
    this.eSkill = skillKey;
    return true;
  }

  getActiveKeyBindings() {
    const others = ACTIVE_SKILL_KEYS.filter((k) => k !== this.eSkill);
    return {
      1: others[0],
      2: others[1],
      E: this.eSkill,
      Q: 'judgment',
    };
  }

  getSkillHotkey(skillKey) {
    if (skillKey === 'judgment') return 'Q';
    if (skillKey === this.eSkill) return 'E';
    const bindings = this.getActiveKeyBindings();
    return bindings[1] === skillKey ? '1' : '2';
  }

  get maxHp() {
    return PROGRESSION_CONFIG.BASE_MAX_HP + (this.level - 1) * PROGRESSION_CONFIG.HP_PER_LEVEL;
  }

  get baseAtk() {
    return PROGRESSION_CONFIG.BASE_ATK + (this.level - 1) * PROGRESSION_CONFIG.ATK_PER_LEVEL;
  }

  get requiredLevelXp() {
    return getCharLevelRequiredXp(this.level);
  }

  get rankConfig() {
    return ASCENSION_RANKS[Math.min(this.ascensionRank, ASCENSION_RANKS.length - 1)];
  }

  get nextRankConfig() {
    return ASCENSION_RANKS[this.ascensionRank + 1] || null;
  }

  get totalSkillLevels() {
    return SKILL_ORDER.reduce((sum, key) => sum + (this.skills[key] || 1), 0);
  }

  get rewardMultiplier() {
    return 1 + this.worldLevel * PROGRESSION_CONFIG.WORLD_LEVEL_REWARD_MULT;
  }

  get enemyLevelBonus() {
    return this.worldLevel * PROGRESSION_CONFIG.WORLD_LEVEL_ENEMY_BONUS;
  }

  getDerived() {
    return {
      maxHp: this.maxHp,
      baseAtk: this.baseAtk,
      maxStamina: PLAYER_CONFIG.MAX_STAMINA,
      staminaRegen: PLAYER_CONFIG.STAMINA_REGEN,
      knockbackPower: PLAYER_CONFIG.KNOCKBACK_POWER,
      moveSpeed: PLAYER_CONFIG.MOVE_SPEED,
      attackSpeedMult: PLAYER_CONFIG.ATTACK_SPEED_MULT,
      weaponReach: PLAYER_CONFIG.WEAPON_REACH,
    };
  }

  /**
   * Grants XP to both auto-leveling progress and spendable skill XP pool.
   * Returns { levelsGained, newLevel, hpDelta }.
   */
  addXp(rawAmount) {
    const amount = Math.max(0, Math.round(rawAmount));
    if (amount <= 0) return { levelsGained: 0, newLevel: this.level, hpDelta: 0 };

    const prevHp = this.maxHp;
    this.xp += amount;

    let levelsGained = 0;
    if (this.level < PROGRESSION_CONFIG.MAX_CHAR_LEVEL) {
      this.levelXp += amount;
      while (
        this.level < PROGRESSION_CONFIG.MAX_CHAR_LEVEL &&
        this.levelXp >= getCharLevelRequiredXp(this.level)
      ) {
        this.levelXp -= getCharLevelRequiredXp(this.level);
        this.level += 1;
        levelsGained += 1;
      }
      if (this.level >= PROGRESSION_CONFIG.MAX_CHAR_LEVEL) {
        this.levelXp = 0;
      }
    }

    return {
      levelsGained,
      newLevel: this.level,
      hpDelta: this.maxHp - prevHp,
    };
  }

  addDrops(dropsObj) {
    const gained = {};
    if (!dropsObj) return gained;
    for (const [matKey, baseQty] of Object.entries(dropsObj)) {
      if (!(matKey in this.materials) || baseQty <= 0) continue;
      const qty = Math.max(1, Math.round(baseQty * this.rewardMultiplier));
      this.materials[matKey] += qty;
      gained[matKey] = qty;
    }
    return gained;
  }

  recordKill() {
    this.totalKills += 1;
  }

  getSkillCost(skillKey) {
    return getSkillUpgradeCost(this.skills[skillKey] || 1);
  }

  canUpgradeSkill(skillKey) {
    if (!SKILL_ORDER.includes(skillKey)) return { ok: false, reason: 'invalid' };
    const lv = this.skills[skillKey];
    const rc = this.rankConfig;
    if (lv >= PROGRESSION_CONFIG.MAX_SKILL_LEVEL) return { ok: false, reason: 'max' };
    if (lv >= rc.maxSingle) return { ok: false, reason: 'single_cap' };
    if (this.totalSkillLevels >= rc.maxTotal) return { ok: false, reason: 'total_cap' };
    const cost = this.getSkillCost(skillKey);
    if (this.xp < cost) return { ok: false, reason: 'xp' };
    return { ok: true, cost };
  }

  upgradeSkill(skillKey) {
    const check = this.canUpgradeSkill(skillKey);
    if (!check.ok) return check;
    this.xp -= check.cost;
    this.skills[skillKey] += 1;
    return { ok: true, newLevel: this.skills[skillKey], cost: check.cost };
  }

  resetSkillsFree() {
    let refunded = 0;
    for (const key of SKILL_ORDER) {
      const lv = this.skills[key];
      for (let i = 1; i < lv; i++) {
        refunded += getSkillUpgradeCost(i);
      }
      this.skills[key] = 1;
    }
    this.xp += refunded;
    return refunded;
  }

  canAscend() {
    const next = this.nextRankConfig;
    if (!next || !next.req) return { ok: false, reason: 'max_rank' };
    for (const [k, need] of Object.entries(next.req)) {
      if (k === 'totalKills') {
        if (this.totalKills < need) return { ok: false, reason: 'kills' };
      } else if ((this.materials[k] || 0) < need) {
        return { ok: false, reason: 'materials' };
      }
    }
    return { ok: true, next };
  }

  ascend() {
    const check = this.canAscend();
    if (!check.ok) return check;
    const req = check.next.req;
    for (const [k, need] of Object.entries(req)) {
      if (k !== 'totalKills') {
        this.materials[k] = Math.max(0, (this.materials[k] || 0) - need);
      }
    }
    this.ascensionRank += 1;
    return { ok: true, newRank: this.ascensionRank, config: this.rankConfig };
  }

  increaseWorldLevel() {
    this.worldLevel += 1;
    return this.worldLevel;
  }

  decreaseWorldLevel() {
    if (this.worldLevel <= 0) return { ok: false, worldLevel: 0 };
    this.worldLevel -= 1;
    return { ok: true, worldLevel: this.worldLevel };
  }

  resetAll() {
    this.level = 1;
    this.levelXp = 0;
    this.xp = 0;
    this.ascensionRank = 0;
    this.worldLevel = 0;
    this.totalKills = 0;
    this.materials = { turbidCrystal: 0, raiderMark: 0, giantCore: 0 };
    this.skills = { flash: 1, water: 1, crimson: 1, judgment: 1 };
    this.eSkill = 'flash';
  }

  serialize() {
    return {
      level: this.level,
      levelXp: this.levelXp,
      xp: this.xp,
      ascensionRank: this.ascensionRank,
      worldLevel: this.worldLevel,
      totalKills: this.totalKills,
      materials: { ...this.materials },
      skills: { ...this.skills },
      eSkill: this.eSkill,
    };
  }
}
