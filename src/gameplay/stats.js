import {
  ASCENSION_RANKS,
  PLAYER_CONFIG,
  PROGRESSION_CONFIG,
  SP_CONFIG,
  getCharLevelRequiredXp,
  getWorldLevelConfig,
} from '../config/constants.js';

export const MATERIAL_LABELS = {
  turbidCrystal: '탁한 결정',
  raiderMark: '약탈자의 표식',
  giantCore: '거인의 핵',
  enhanceStone: '마력 연마석',
  protectionScroll: '파괴 방지권',
};

export const ACTIVE_SKILL_KEYS = ['flash', 'water', 'crimson'];
export const SKILL_ORDER = ['flash', 'water', 'crimson', 'judgment'];

export const SKILL_LEVEL_TABLES = {
  flash: {
    cooldown:     [10.0, 10.0,  9.0,  9.0,  8.2,  8.2,  7.5,  7.5,  7.0,  7.0],
    dmgMult:      [1.75, 2.05, 2.05, 2.35, 2.35, 2.75, 2.95, 3.35, 3.35, 3.85],
    enchantBonus: [0.35, 0.42, 0.42, 0.48, 0.48, 0.55, 0.60, 0.68, 0.68, 0.78],
    stepHints: [
      '',
      '돌진 배율 205% · 인챈트 +42%',
      '쿨타임 단축 10.0s → 9.0s',
      '★ 해금: 검인형 1기 소환 + 배율 235%',
      '쿨타임 단축 9.0s → 8.2s',
      '돌진 배율 275% · 인챈트 +55%',
      '★ 해금: 검인형 2기 + 쿨타임 7.5s',
      '돌진 배율 335% · 인챈트 +68%',
      '쿨타임 단축 7.5s → 7.0s',
      '★ 극한: 인챈트 적중 시 황금 섬광 연쇄 피해',
    ],
  },
  water: {
    cooldown:   [14.0, 14.0, 13.0, 13.0, 12.0, 12.0, 11.2, 11.2, 10.5, 10.5],
    instantPct: [0.25, 0.29, 0.29, 0.32, 0.32, 0.36, 0.38, 0.42, 0.42, 0.46],
    hotPct:     [0.05, 0.058, 0.058, 0.064, 0.064, 0.072, 0.076, 0.084, 0.084, 0.092],
    stepHints: [
      '',
      '즉시 회복 29% · 초당 5.8%',
      '쿨타임 단축 14.0s → 13.0s',
      '★ 해금: 지속 중 받는 피해 -15% + 회복 강화',
      '쿨타임 단축 13.0s → 12.0s',
      '즉시 회복 36% · 초당 7.2%',
      '★ 해금: HP 60% 이하 치유 1.4x + 쿨 11.2s',
      '즉시 회복 42% · 초당 8.4%',
      '쿨타임 단축 11.2s → 10.5s',
      '★ 극한: 시전 시 반경 6.5u 적 1.5초 빙결',
    ],
  },
  crimson: {
    cooldown:   [20.0, 20.0, 18.5, 18.5, 17.2, 17.2, 16.0, 16.0, 15.0, 15.0],
    duration:   [12.0, 12.0, 12.0, 15.0, 15.0, 15.0, 15.0, 16.5, 16.5, 18.0],
    baseBonus:  [0.35, 0.42, 0.42, 0.48, 0.48, 0.55, 0.58, 0.65, 0.65, 0.75],
    maxFanfare: [  10,   12,   12,   16,   16,   18,   20,   22,   22,   25],
    stepHints: [
      '',
      '기본 피증 +42% · 최대 열광 12스택',
      '쿨타임 단축 20.0s → 18.5s',
      '★ 해금: 지속 15s · 에충 +30% · 열광 16스택',
      '쿨타임 단축 18.5s → 17.2s',
      '기본 피증 +55% · 최대 열광 18스택',
      '★ 해금: 초기 열광 50% 즉시 부여 + 쿨 16.0s',
      '지속 16.5s · 기본 피증 +65% · 열광 22스택',
      '쿨타임 단축 16.0s → 15.0s',
      '★ 극한: 적중 시 MaxHP 비례 진홍 참격 + 자가회복',
    ],
  },
  judgment: {
    cooldown: [3.5, 3.5, 3.0, 3.0, 2.6, 2.6, 2.3, 2.3, 2.0, 2.0],
    dmgMult:  [3.6, 4.15, 4.15, 4.65, 4.65, 5.3, 5.65, 6.3, 6.3, 7.2],
    radius:   [ 10,   10,   10,   13,   13,  13,   13,  14,  14, 15.5],
    stepHints: [
      '',
      '균열 폭발 배율 415%',
      '쿨타임 단축 3.5s → 3.0s',
      '★ 해금: 반경 13u 확장 + 0.6s 2차 여진 폭발',
      '쿨타임 단축 3.0s → 2.6s',
      '균열 폭발 배율 530%',
      '★ 해금: 일반 적 1.5초 기절 + 쿨 2.3s',
      '반경 14u · 균열 배율 630%',
      '쿨타임 단축 2.3s → 2.0s',
      '★ 극한: 반경 15.5u + 방어 관통 25% 추가 피해',
    ],
  },
};

export function getSkillSpec(skillKey, level = 1) {
  const tbl = SKILL_LEVEL_TABLES[skillKey];
  const idx = Math.max(0, Math.min(9, Math.floor(level) - 1));
  if (!tbl) return { cooldown: 10, nextHint: '' };
  const out = { level: idx + 1, nextHint: tbl.stepHints[idx + 1] || '최고 레벨 달성' };
  for (const [k, arr] of Object.entries(tbl)) {
    if (k !== 'stepHints') out[k] = arr[idx];
  }
  return out;
}

export const SKILL_META = {
  flash: {
    key: 'flash',
    glyph: '✦',
    name: '섬광 재단',
    shortName: '섬광',
    cooldown: 10,
    accent: '#ffd859',
    summary: '전방 12u 돌진 베기 + 6초 황금 오러 인챈트 (레벨별 효과·쿨감 교대 강화)',
    lv4: 'Lv.4: 타격 위치에 검인형 1기 소환(12초, 2초마다 자동 참격)',
    lv7: 'Lv.7: 검인형 2기 소환(16초, 피해 강화) + 쿨 7.5s',
    lv10: 'Lv.10: 인챈트 적중 시 황금 섬광 연쇄 추가 피해',
  },
  water: {
    key: 'water',
    glyph: '◈',
    name: '청수의 막간',
    shortName: '청수',
    cooldown: 14,
    accent: '#6cc8e0',
    summary: '즉시 회복 + 6초간 지속 회복 (레벨별 치유·쿨감 교대 강화)',
    lv4: 'Lv.4: 지속 중 받는 피해 15% 감소',
    lv7: 'Lv.7: 시전 시 HP 60% 이하면 치유량 1.4배 + 쿨 11.2s',
    lv10: 'Lv.10: 시전 순간 주변 반경 6.5u 적 1.5초 빙결',
  },
  crimson: {
    key: 'crimson',
    glyph: '❖',
    name: '심홍의 갈채',
    shortName: '심홍',
    cooldown: 20,
    accent: '#e86868',
    summary: '지속 중 HP 자해/회복 시 열광 스택 누적(스택당 피증 +2.5%) · 레벨별 교대 강화',
    lv4: 'Lv.4: 지속 15초 연장 + 에충 +30% + 최대 열광 16스택',
    lv7: 'Lv.7: 시전 즉시 열광 50% 부여 + 자해 하한 40% + 쿨 16s',
    lv10: 'Lv.10: 적중 시 MaxHP 비례 광역 진홍 참격 + 자가 회복',
  },
  judgment: {
    key: 'judgment',
    glyph: '⬡',
    name: '단층의 심판',
    shortName: '심판',
    cooldown: 3.5,
    isUltimate: true,
    accent: '#f0c46c',
    summary: '에너지 100 소모 · 방사형 균열 광역 폭딜 + 80ms 히트스톱',
    lv4: 'Lv.4: 범위 13u 확장 + 0.6초 후 2차 여진 폭발',
    lv7: 'Lv.7: 일반 적 1.5초 기절 추가 + 쿨 2.3s',
    lv10: 'Lv.10: 범위 15.5u + 방어 관통 25% 추가 피해',
  },
};

/**
 * Character Auto-Leveling, Skill Upgrade/Lock, Drop Inventory & World Level State.
 */
export class PlayerStats {
  constructor(saved = null) {
    this.level = saved?.level ?? 1;
    this.levelXp = saved?.levelXp ?? 0;
    this.xp = saved?.xp ?? 0; // Cumulative XP counter (display/telemetry)
    this.ascensionRank = saved?.ascensionRank ?? 0;
    // Step 20: Safe migration — clamp legacy WL > 8 (e.g. WL 40) cleanly to MAX_WORLD_LEVEL (8)
    this.worldLevel = Math.max(
      0,
      Math.min(PROGRESSION_CONFIG.MAX_WORLD_LEVEL, Math.floor(saved?.worldLevel ?? 0))
    );
    this.totalKills = saved?.totalKills ?? 0;

    this.materials = {
      turbidCrystal: saved?.materials?.turbidCrystal ?? 0,
      raiderMark: saved?.materials?.raiderMark ?? 0,
      giantCore: saved?.materials?.giantCore ?? 0,
      enhanceStone: saved?.materials?.enhanceStone ?? 0,
      protectionScroll: saved?.materials?.protectionScroll ?? 0,
    };

    this.skills = {
      flash: saved?.skills?.flash ?? 1,
      water: saved?.skills?.water ?? 1,
      crimson: saved?.skills?.crimson ?? 1,
      judgment: saved?.skills?.judgment ?? 1,
    };

    // Step 15: Integer Skill Points (SP) with automatic migration for pre-Step 15 saves
    if (saved && typeof saved.skillPoints === 'number' && Number.isFinite(saved.skillPoints)) {
      this.skillPoints = Math.max(0, Math.floor(saved.skillPoints));
    } else if (saved) {
      const spent = Math.max(0, this.totalSkillLevels - SKILL_ORDER.length);
      const earnedFromLv = SP_CONFIG.START_SP + Math.max(0, this.level - 1) * SP_CONFIG.ON_LEVEL_UP;
      this.skillPoints = Math.max(1, earnedFromLv - spent);
    } else {
      this.skillPoints = SP_CONFIG.START_SP;
    }

    // Active skill assigned to E shortcut; remaining 2 active skills map to 1 and 2
    this.eSkill = ACTIVE_SKILL_KEYS.includes(saved?.eSkill) ? saved.eSkill : 'flash';
    this.artifactSystem = null;
  }

  setArtifactSystem(artifactSystem) {
    this.artifactSystem = artifactSystem;
  }

  get artifactTotals() {
    if (this.artifactSystem) return this.artifactSystem.getTotals();
    return {
      atkPct: 0,
      flatAtk: 0,
      hpPct: 0,
      flatHp: 0,
      dmgPct: 0,
      erPct: 0,
      cdrPct: 0,
      drPct: 0,
      activeSet: null,
      cappedFlags: {},
    };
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

  get rawMaxHp() {
    return PROGRESSION_CONFIG.BASE_MAX_HP + (this.level - 1) * PROGRESSION_CONFIG.HP_PER_LEVEL;
  }

  get rawBaseAtk() {
    return PROGRESSION_CONFIG.BASE_ATK + (this.level - 1) * PROGRESSION_CONFIG.ATK_PER_LEVEL;
  }

  get maxHp() {
    const art = this.artifactTotals;
    return Math.max(1, Math.round(this.rawMaxHp * (1 + art.hpPct / 100) + art.flatHp));
  }

  get baseAtk() {
    const art = this.artifactTotals;
    return Math.max(1, Math.round(this.rawBaseAtk * (1 + art.atkPct / 100) + art.flatAtk));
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

  get worldLevelConfig() {
    return getWorldLevelConfig(this.worldLevel);
  }

  get rewardMultiplier() {
    return this.worldLevelConfig.rewardMult;
  }

  get rarityBonusPct() {
    return this.worldLevelConfig.rarityBonusPct;
  }

  get enemyLevelBonus() {
    return this.worldLevelConfig.lvBonus;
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
   * Grants XP to auto-leveling progress; each level up grants MaxHP, BaseATK & +1 integer SP!
   * Returns { levelsGained, newLevel, hpDelta, spGained }.
   */
  addXp(rawAmount) {
    const amount = Math.max(0, Math.round(rawAmount));
    if (amount <= 0) return { levelsGained: 0, newLevel: this.level, hpDelta: 0, spGained: 0 };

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

    const spGained = levelsGained * SP_CONFIG.ON_LEVEL_UP;
    if (spGained > 0) this.skillPoints += spGained;

    return {
      levelsGained,
      newLevel: this.level,
      hpDelta: this.maxHp - prevHp,
      spGained,
    };
  }

  addSkillPoints(amount) {
    const delta = Math.max(0, Math.floor(amount || 0));
    if (delta <= 0) return 0;
    this.skillPoints += delta;
    return delta;
  }

  addDrops(dropsObj, applyWorldMult = true) {
    const gained = {};
    if (!dropsObj) return gained;
    const mult = applyWorldMult ? this.rewardMultiplier : 1;
    for (const [matKey, baseQty] of Object.entries(dropsObj)) {
      if (!(matKey in this.materials) || baseQty <= 0) continue;
      const qty = Math.max(1, Math.round(baseQty * mult));
      this.materials[matKey] += qty;
      gained[matKey] = qty;
    }
    return gained;
  }

  recordKill() {
    this.totalKills += 1;
  }

  getSkillCost() {
    return SP_CONFIG.SKILL_UPGRADE_COST;
  }

  canUpgradeSkill(skillKey) {
    if (!SKILL_ORDER.includes(skillKey)) return { ok: false, reason: 'invalid' };
    const lv = this.skills[skillKey];
    const rc = this.rankConfig;
    if (lv >= PROGRESSION_CONFIG.MAX_SKILL_LEVEL) return { ok: false, reason: 'max' };
    if (lv >= rc.maxSingle) return { ok: false, reason: 'single_cap' };
    if (this.totalSkillLevels >= rc.maxTotal) return { ok: false, reason: 'total_cap' };
    const cost = this.getSkillCost(skillKey);
    if (this.skillPoints < cost) return { ok: false, reason: 'sp' };
    return { ok: true, cost };
  }

  upgradeSkill(skillKey) {
    const check = this.canUpgradeSkill(skillKey);
    if (!check.ok) return check;
    this.skillPoints -= check.cost;
    this.skills[skillKey] += 1;
    return { ok: true, newLevel: this.skills[skillKey], cost: check.cost };
  }

  resetSkillsFree() {
    let refundedSp = 0;
    for (const key of SKILL_ORDER) {
      const lv = this.skills[key];
      refundedSp += Math.max(0, lv - 1) * SP_CONFIG.SKILL_UPGRADE_COST;
      this.skills[key] = 1;
    }
    this.skillPoints += refundedSp;
    return refundedSp;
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
    if (this.worldLevel >= PROGRESSION_CONFIG.MAX_WORLD_LEVEL) {
      return { ok: false, worldLevel: this.worldLevel };
    }
    this.worldLevel += 1;
    return { ok: true, worldLevel: this.worldLevel };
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
    this.skillPoints = SP_CONFIG.START_SP;
    this.ascensionRank = 0;
    this.worldLevel = 0;
    this.totalKills = 0;
    this.materials = { turbidCrystal: 0, raiderMark: 0, giantCore: 0, enhanceStone: 0, protectionScroll: 0 };
    this.skills = { flash: 1, water: 1, crimson: 1, judgment: 1 };
    this.eSkill = 'flash';
  }

  serialize() {
    return {
      level: this.level,
      levelXp: this.levelXp,
      xp: this.xp,
      skillPoints: this.skillPoints,
      ascensionRank: this.ascensionRank,
      worldLevel: this.worldLevel,
      totalKills: this.totalKills,
      materials: { ...this.materials },
      skills: { ...this.skills },
      eSkill: this.eSkill,
    };
  }
}
