/**
 * Step 16 — 3-Slot Artifacts, 2-Piece Set Synergy, 8 Attributes with Hard Caps,
 * Infinite Enhancement (+0 ~ ∞) & Destruction Protection System.
 */

export const ARTIFACT_SLOTS = ['gloves', 'robe', 'skirt'];

export const ARTIFACT_SLOT_META = {
  gloves: { id: 'gloves', label: '장갑', icon: '🧤', glyph: '◈' },
  robe: { id: 'robe', label: '로브', icon: '🧥', glyph: '❖' },
  skirt: { id: 'skirt', label: '치마', icon: '👗', glyph: '✦' },
};

export const ARTIFACT_SETS = {
  onslaught: {
    id: 'onslaught',
    name: '맹공',
    fullName: '맹공 세트',
    color: '#ff8a6b',
    bonusDesc: '2세트: 공격력 +22% · 피해 증가 +18%',
    bonus: { atkPct: 22, dmgPct: 18 },
  },
  meteor: {
    id: 'meteor',
    name: '유성',
    fullName: '유성 세트',
    color: '#78dfff',
    bonusDesc: '2세트: 스킬 쿨타임 감소 +20% · 에너지 충전 +25%',
    bonus: { cdrPct: 20, erPct: 25 },
  },
  guardian: {
    id: 'guardian',
    name: '수호',
    fullName: '수호 세트',
    color: '#7fe6a8',
    bonusDesc: '2세트: 최대 HP +28% · 받는 피해 감소 +12%',
    bonus: { hpPct: 28, drPct: 12 },
  },
};

export const ARTIFACT_SET_KEYS = Object.keys(ARTIFACT_SETS);

export const ARTIFACT_RARITIES = {
  normal: { id: 'normal', label: '노말', color: '#c4cdd4', rank: 1, baseMult: 1.0, stepMult: 1.0, salvageCrystal: 2, salvageStone: 2 },
  rare: { id: 'rare', label: '레어', color: '#6ec6ff', rank: 2, baseMult: 1.18, stepMult: 1.14, salvageCrystal: 4, salvageStone: 4 },
  epic: { id: 'epic', label: '에픽', color: '#c78aff', rank: 3, baseMult: 1.38, stepMult: 1.28, salvageCrystal: 6, salvageStone: 6 },
  legendary: { id: 'legendary', label: '전설', color: '#ffcb59', rank: 4, baseMult: 1.62, stepMult: 1.44, salvageCrystal: 10, salvageStone: 10 },
};

export const ARTIFACT_STAT_META = {
  atkPct:  { key: 'atkPct',  label: '공퍼', unit: '%', cap: null, baseMin: 5,  baseMax: 9,  stepMin: 3,  stepMax: 6  },
  flatAtk: { key: 'flatAtk', label: '깡공', unit: '',  cap: null, baseMin: 6,  baseMax: 12, stepMin: 4,  stepMax: 8  },
  hpPct:   { key: 'hpPct',   label: '체퍼', unit: '%', cap: null, baseMin: 6,  baseMax: 11, stepMin: 4,  stepMax: 7  },
  flatHp:  { key: 'flatHp',  label: '깡체', unit: '',  cap: null, baseMin: 24, baseMax: 44, stepMin: 16, stepMax: 30 },
  dmgPct:  { key: 'dmgPct',  label: '피증', unit: '%', cap: 300,  baseMin: 5,  baseMax: 9,  stepMin: 3,  stepMax: 6  },
  erPct:   { key: 'erPct',   label: '에충', unit: '%', cap: 250,  baseMin: 6,  baseMax: 11, stepMin: 4,  stepMax: 7  },
  cdrPct:  { key: 'cdrPct',  label: '쿨감', unit: '%', cap: 80,   baseMin: 3,  baseMax: 5,  stepMin: 2,  stepMax: 3.5 },
  drPct:   { key: 'drPct',   label: '피감', unit: '%', cap: 75,   baseMin: 2.5, baseMax: 4.5, stepMin: 1.5, stepMax: 3 },
};

export const ARTIFACT_STAT_KEYS = Object.keys(ARTIFACT_STAT_META);

export const ARTIFACT_HARD_CAPS = {
  dmgPct: 300,
  erPct: 250,
  cdrPct: 80,
  drPct: 75,
};

// Success rates for target enhancement level (+1..+5 = 100%, +6..∞ = decreasing down to 4% floor)
const DANGER_SUCCESS_RATES = {
  6: 0.7,
  7: 0.55,
  8: 0.42,
  9: 0.3,
  10: 0.2,
  11: 0.14,
  12: 0.09,
  13: 0.06,
};

export const DAILY_TRIALS_MAX = 3;

export function getEnhanceSuccessRate(currentLevel) {
  const nextLv = Math.max(1, Math.floor(currentLevel) + 1);
  if (nextLv <= 5) return 1.0;
  return DANGER_SUCCESS_RATES[nextLv] ?? 0.04;
}

export function isEnhanceDangerZone(currentLevel) {
  return currentLevel + 1 >= 6;
}

export function getEnhanceCost(currentLevel) {
  const nextLv = Math.max(1, Math.floor(currentLevel) + 1);
  // Step 19: Dedicated Artifact Enhance Stone (마력 연마석) + Tiered Field Materials
  if (nextLv <= 5) {
    const stoneSteps = [2, 3, 5, 7, 10];
    const crystalSteps = [4, 7, 10, 14, 18];
    return {
      enhanceStone: stoneSteps[nextLv - 1],
      turbidCrystal: crystalSteps[nextLv - 1],
    };
  }
  if (nextLv <= 9) {
    return {
      enhanceStone: 14 + (nextLv - 6) * 4,
      raiderMark: 12 + (nextLv - 6) * 6,
    };
  }
  return {
    enhanceStone: 30 + (nextLv - 10) * 5,
    giantCore: 2 + Math.floor((nextLv - 10) / 2),
  };
}

export function formatStatValue(key, val) {
  const meta = ARTIFACT_STAT_META[key];
  if (!meta) return String(val);
  const rounded = meta.unit === '%' ? Math.round(val * 10) / 10 : Math.round(val);
  return meta.unit === '%' ? `+${rounded}%` : `+${rounded}`;
}

function rollRange(min, max, rng) {
  return min + (max - min) * rng();
}

function pickFrom(arr, rng) {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

function rollRarityForWorldLevel(worldLevel = 0, rng = Math.random) {
  // Smoothly scales across Step 20 WL 0 ~ WL 8:
  // WL 0: Norm 56% / Rare 30% / Epic 11% / Leg 3%
  // WL 4: Norm 24% / Rare 31% / Epic 27% / Leg 18%
  // WL 8: Norm  4% / Rare 18% / Epic 36% / Leg 42%
  const wl = Math.max(0, Math.min(8, Math.floor(worldLevel || 0)));
  const leg = Math.min(0.42, 0.03 + wl * 0.04875);
  const epic = Math.min(0.36, 0.11 + wl * 0.03125);
  const rare = Math.max(0.18, 0.30 - wl * 0.015);
  const norm = Math.max(0.04, 1 - leg - epic - rare);

  const r = rng();
  if (r < leg) return 'legendary';
  if (r < leg + epic) return 'epic';
  if (r < leg + epic + rare) return 'rare';
  return norm > 0 ? 'normal' : 'rare';
}

export class ArtifactSystem {
  constructor(saved = null) {
    this.nextUid = 1;
    this.inventory = []; // Array<artifact>
    this.equipped = { gloves: null, robe: null, skirt: null }; // slot -> artifactId | null
    this.dailyTrialsRemaining = DAILY_TRIALS_MAX;
    this.dailyTrialsDay = 1;

    this._cachedTotals = null;
    this.loadState(saved, 1);
  }

  _invalidateCache() {
    this._cachedTotals = null;
  }

  loadState(saved, currentDay = 1) {
    this.inventory = [];
    this.equipped = { gloves: null, robe: null, skirt: null };
    this.nextUid = saved?.nextUid ?? 1;

    if (Array.isArray(saved?.inventory)) {
      for (const raw of saved.inventory) {
        if (!raw || !raw.id || !ARTIFACT_SLOT_META[raw.slot] || !ARTIFACT_SETS[raw.set]) continue;
        this.inventory.push({
          id: String(raw.id),
          slot: raw.slot,
          set: raw.set,
          rarity: ARTIFACT_RARITIES[raw.rarity] ? raw.rarity : 'normal',
          level: Math.max(0, Math.floor(raw.level || 0)),
          stats: Array.isArray(raw.stats)
            ? raw.stats.map((st) => ({ key: st.key, value: Number(st.value || 0) }))
            : [],
        });
      }
    }

    const idSet = new Set(this.inventory.map((a) => a.id));
    for (const slot of ARTIFACT_SLOTS) {
      const eqId = saved?.equipped?.[slot];
      this.equipped[slot] = eqId && idSet.has(eqId) ? eqId : null;
    }

    const day = Math.max(1, Math.floor(currentDay || saved?.dailyTrialsDay || 1));
    if (saved && saved.dailyTrialsDay === day && typeof saved.dailyTrialsRemaining === 'number') {
      this.dailyTrialsDay = day;
      this.dailyTrialsRemaining = Math.max(0, Math.min(DAILY_TRIALS_MAX, Math.floor(saved.dailyTrialsRemaining)));
    } else {
      this.dailyTrialsDay = day;
      this.dailyTrialsRemaining = DAILY_TRIALS_MAX;
    }

    this._invalidateCache();
  }

  serialize() {
    return {
      nextUid: this.nextUid,
      inventory: this.inventory.map((a) => ({
        id: a.id,
        slot: a.slot,
        set: a.set,
        rarity: a.rarity,
        level: a.level,
        stats: a.stats.map((st) => ({ key: st.key, value: st.value })),
      })),
      equipped: { ...this.equipped },
      dailyTrialsRemaining: this.dailyTrialsRemaining,
      dailyTrialsDay: this.dailyTrialsDay,
    };
  }

  resetAll() {
    this.nextUid = 1;
    this.inventory = [];
    this.equipped = { gloves: null, robe: null, skirt: null };
    this.dailyTrialsRemaining = DAILY_TRIALS_MAX;
    this.dailyTrialsDay = 1;
    this._invalidateCache();
  }

  onNewDay(day) {
    const d = Math.max(1, Math.floor(day));
    if (d !== this.dailyTrialsDay) {
      this.dailyTrialsDay = d;
      this.dailyTrialsRemaining = DAILY_TRIALS_MAX;
      return true;
    }
    return false;
  }

  canStartTrial() {
    return this.dailyTrialsRemaining > 0;
  }

  consumeTrialAttempt() {
    if (this.dailyTrialsRemaining <= 0) return false;
    this.dailyTrialsRemaining -= 1;
    return true;
  }

  getById(id) {
    return this.inventory.find((a) => a.id === id) || null;
  }

  isEquipped(id) {
    return Object.values(this.equipped).includes(id);
  }

  getEquippedInSlot(slot) {
    const id = this.equipped[slot];
    return id ? this.getById(id) : null;
  }

  /**
   * Generates a brand-new +0 Artifact with 2 distinct initial attributes.
   */
  generateArtifact(worldLevel = 0, opts = {}) {
    const rng = opts.rng || Math.random;
    const slot = opts.slot && ARTIFACT_SLOT_META[opts.slot] ? opts.slot : pickFrom(ARTIFACT_SLOTS, rng);
    const set = opts.set && ARTIFACT_SETS[opts.set] ? opts.set : pickFrom(ARTIFACT_SET_KEYS, rng);
    const rarity =
      opts.rarity && ARTIFACT_RARITIES[opts.rarity]
        ? opts.rarity
        : rollRarityForWorldLevel(worldLevel, rng);

    const rMeta = ARTIFACT_RARITIES[rarity];
    const pool = [...ARTIFACT_STAT_KEYS];
    const stats = [];

    for (let i = 0; i < 2; i++) {
      const pickIdx = Math.floor(rng() * pool.length) % pool.length;
      const key = pool.splice(pickIdx, 1)[0];
      const sMeta = ARTIFACT_STAT_META[key];
      const raw = rollRange(sMeta.baseMin, sMeta.baseMax, rng) * rMeta.baseMult;
      const val = sMeta.unit === '%' ? Math.round(raw * 10) / 10 : Math.round(raw);
      stats.push({ key, value: val });
    }

    const art = {
      id: `art_${this.nextUid++}`,
      slot,
      set,
      rarity,
      level: 0,
      stats,
    };
    this.inventory.push(art);
    return art;
  }

  equip(id) {
    const art = this.getById(id);
    if (!art) return false;
    this.equipped[art.slot] = art.id;
    this._invalidateCache();
    return true;
  }

  unequip(slot) {
    if (!ARTIFACT_SLOT_META[slot] || !this.equipped[slot]) return false;
    this.equipped[slot] = null;
    this._invalidateCache();
    return true;
  }

  salvage(id, playerStats) {
    const idx = this.inventory.findIndex((a) => a.id === id);
    if (idx < 0 || this.isEquipped(id)) return { ok: false, reason: 'equipped_or_missing' };
    const art = this.inventory[idx];
    const rMeta = ARTIFACT_RARITIES[art.rarity] || ARTIFACT_RARITIES.normal;
    const stones = (rMeta.salvageStone || 2) + Math.floor(art.level * 2);
    const crystals = rMeta.salvageCrystal + Math.floor(art.level * 1.5);
    this.inventory.splice(idx, 1);
    if (playerStats) {
      playerStats.materials.enhanceStone = (playerStats.materials.enhanceStone || 0) + stones;
      playerStats.materials.turbidCrystal += crystals;
    }
    return { ok: true, stones, crystals, artifact: art };
  }

  /**
   * Attempts infinite enhancement (+0 -> +1 -> ... -> ∞).
   * - +1~+5: 100% safe; +3 unlocks a 3rd distinct stat.
   * - +6+: Decreasing success rate down to 4% floor; fail destroys artifact unless useProtectionScroll=true!
   */
  enhance(id, playerStats, useProtectionScroll = false, rng = Math.random) {
    const art = this.getById(id);
    if (!art || !playerStats) return { ok: false, reason: 'missing' };

    const cost = getEnhanceCost(art.level);
    for (const [matKey, need] of Object.entries(cost)) {
      if ((playerStats.materials[matKey] || 0) < need) {
        return { ok: false, reason: 'materials', cost };
      }
    }

    const danger = isEnhanceDangerZone(art.level);
    const willProtect = Boolean(danger && useProtectionScroll);
    if (willProtect && (playerStats.materials.protectionScroll || 0) < 1) {
      return { ok: false, reason: 'no_scroll' };
    }

    // Consume materials (and protection scroll if checked in danger zone)
    for (const [matKey, need] of Object.entries(cost)) {
      playerStats.materials[matKey] = Math.max(0, (playerStats.materials[matKey] || 0) - need);
    }
    if (willProtect) {
      playerStats.materials.protectionScroll = Math.max(
        0,
        (playerStats.materials.protectionScroll || 0) - 1
      );
    }

    const rate = getEnhanceSuccessRate(art.level);
    const success = rate >= 1.0 ? true : rng() < rate;

    if (!success) {
      if (willProtect) {
        return {
          ok: true,
          outcome: 'protected',
          level: art.level,
          rate,
          artifact: art,
        };
      }
      // Destruction!
      if (this.equipped[art.slot] === art.id) {
        this.equipped[art.slot] = null;
      }
      const idx = this.inventory.findIndex((a) => a.id === art.id);
      if (idx >= 0) this.inventory.splice(idx, 1);
      this._invalidateCache();
      return {
        ok: true,
        outcome: 'destroyed',
        prevLevel: art.level,
        rate,
        artifact: art,
      };
    }

    // Enhancement Success!
    art.level += 1;
    const rMeta = ARTIFACT_RARITIES[art.rarity] || ARTIFACT_RARITIES.normal;
    let unlockedStat = null;
    let boostedStat = null;

    if (art.level === 3 && art.stats.length < 3) {
      const existingKeys = new Set(art.stats.map((s) => s.key));
      const candidates = ARTIFACT_STAT_KEYS.filter((k) => !existingKeys.has(k));
      const newKey = pickFrom(candidates, rng);
      const sMeta = ARTIFACT_STAT_META[newKey];
      const raw = rollRange(sMeta.baseMin, sMeta.baseMax, rng) * rMeta.baseMult;
      const val = sMeta.unit === '%' ? Math.round(raw * 10) / 10 : Math.round(raw);
      unlockedStat = { key: newKey, value: val };
      art.stats.push(unlockedStat);
    } else if (art.stats.length > 0) {
      const picked = pickFrom(art.stats, rng);
      const sMeta = ARTIFACT_STAT_META[picked.key];
      const deltaRaw = rollRange(sMeta.stepMin, sMeta.stepMax, rng) * rMeta.stepMult;
      const delta = sMeta.unit === '%' ? Math.round(deltaRaw * 10) / 10 : Math.round(deltaRaw);
      picked.value =
        sMeta.unit === '%'
          ? Math.round((picked.value + delta) * 10) / 10
          : Math.round(picked.value + delta);
      boostedStat = { key: picked.key, delta, newValue: picked.value };
    }

    this._invalidateCache();
    return {
      ok: true,
      outcome: 'success',
      level: art.level,
      rate,
      unlockedStat,
      boostedStat,
      artifact: art,
    };
  }

  /**
   * Computes total equipped artifact + 2-piece set synergy bonuses with strict Hard Caps.
   */
  getTotals() {
    if (this._cachedTotals) return this._cachedTotals;

    const raw = {
      atkPct: 0,
      flatAtk: 0,
      hpPct: 0,
      flatHp: 0,
      dmgPct: 0,
      erPct: 0,
      cdrPct: 0,
      drPct: 0,
    };
    const setCounts = { onslaught: 0, meteor: 0, guardian: 0 };

    for (const slot of ARTIFACT_SLOTS) {
      const art = this.getEquippedInSlot(slot);
      if (!art) continue;
      if (setCounts[art.set] !== undefined) setCounts[art.set] += 1;
      for (const st of art.stats) {
        if (st.key in raw) raw[st.key] += st.value;
      }
    }

    let activeSet = null;
    for (const [setKey, count] of Object.entries(setCounts)) {
      if (count >= 2) {
        activeSet = ARTIFACT_SETS[setKey];
        for (const [k, v] of Object.entries(activeSet.bonus)) {
          raw[k] += v;
        }
        break;
      }
    }

    const capped = {
      atkPct: Math.round(raw.atkPct * 10) / 10,
      flatAtk: Math.round(raw.flatAtk),
      hpPct: Math.round(raw.hpPct * 10) / 10,
      flatHp: Math.round(raw.flatHp),
      dmgPct: Math.min(ARTIFACT_HARD_CAPS.dmgPct, Math.round(raw.dmgPct * 10) / 10),
      erPct: Math.min(ARTIFACT_HARD_CAPS.erPct, Math.round(raw.erPct * 10) / 10),
      cdrPct: Math.min(ARTIFACT_HARD_CAPS.cdrPct, Math.round(raw.cdrPct * 10) / 10),
      drPct: Math.min(ARTIFACT_HARD_CAPS.drPct, Math.round(raw.drPct * 10) / 10),
    };

    const cappedFlags = {
      dmgPct: raw.dmgPct >= ARTIFACT_HARD_CAPS.dmgPct,
      erPct: raw.erPct >= ARTIFACT_HARD_CAPS.erPct,
      cdrPct: raw.cdrPct >= ARTIFACT_HARD_CAPS.cdrPct,
      drPct: raw.drPct >= ARTIFACT_HARD_CAPS.drPct,
    };

    this._cachedTotals = {
      ...capped,
      raw,
      setCounts,
      activeSet,
      cappedFlags,
    };
    return this._cachedTotals;
  }

  getDisplayName(art) {
    if (!art) return '';
    const s = ARTIFACT_SETS[art.set]?.name || art.set;
    const sl = ARTIFACT_SLOT_META[art.slot]?.label || art.slot;
    return `${s}의 ${sl}`;
  }
}
