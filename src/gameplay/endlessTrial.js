/**
 * Step 21 — Endless Gauntlet (무한 시련) Endgame Colosseum Manager
 *
 * - Unlimited round progression with permanent `bestRound` persistence.
 * - Two clear round archetypes:
 *   - Odd Rounds:  'survive'     (승리하기 — 5~10 mob waves, NO timer)
 *   - Even Rounds: 'time_attack' (타임어택 — 1~2 elites/bosses, 180s / 3 min limit)
 * - Between-round opt-in pause: clearing a round grants rewards, increments
 *   `currentRound`, and lets the player rest, upgrade artifacts, or respec before
 *   activating the Trial Obelisk for the next round.
 * - Failure (player death, fleeing >34u for 5s, or 3-min timeout) resets
 *   `currentRound` to 1 while permanently keeping `bestRound`.
 */

export const ENDLESS_ARENA_CENTER = { x: -82, z: 342 };
export const ENDLESS_ARENA_RADIUS = 34;
export const ENDLESS_OOB_GRACE_SEC = 5.0;
export const ENDLESS_TIME_ATTACK_SEC = 180;
export const ENDLESS_TRIAL_CD_MULT = 0.72;
export const ENDLESS_TRIAL_WINDUP_MULT = 0.88;

const SURVIVE_TEMPLATES = [
  {
    title: '초원 들개 무리',
    spawns: [
      'feral_hound', 'feral_hound', 'feral_hound',
      'feral_hound', 'feral_hound', 'feral_hound',
    ],
  },
  {
    title: '철벽 약탈대 팔랑크스',
    spawns: [
      'shield_raider', 'shield_raider',
      'raider', 'raider', 'raider',
      'shaman', 'shaman',
    ],
  },
  {
    title: '광란의 사냥 무리',
    spawns: [
      'feral_hound', 'feral_hound', 'feral_hound', 'feral_hound',
      'feral_hound', 'feral_hound',
      'shaman', 'shaman', 'shaman',
    ],
  },
  {
    title: '약탈자 정예 대군',
    spawns: [
      'shield_raider', 'shield_raider', 'shield_raider',
      'raider', 'raider', 'raider',
      'feral_hound', 'feral_hound',
      'shaman', 'shaman',
    ],
  },
];

const TIME_ATTACK_TEMPLATES = [
  { title: '진홍의 결투', spawns: ['crimson_duelist'] },
  { title: '심연의 기동', spawns: ['abyssal_colossus'] },
  { title: '고대 유적 쌍수호', spawns: ['ruin_construct', 'ruin_construct'] },
  { title: '진홍과 심연의 이중주', spawns: ['crimson_duelist', 'abyssal_colossus'] },
  { title: '절벽과 검객의 맹약', spawns: ['boss_warden', 'crimson_duelist'] },
  { title: '쌍검의 진홍 폭풍', spawns: ['crimson_duelist', 'crimson_duelist'] },
  { title: '심연의 쌍거신', spawns: ['abyssal_colossus', 'abyssal_colossus'] },
];

export function getRoundScaling(round) {
  const r = Math.max(1, Math.floor(round));
  return {
    round: r,
    hpMult: 3.5 * Math.pow(1.32, r - 1),
    atkMult: 1.25 + (r - 1) * 0.08,
    cdMult: ENDLESS_TRIAL_CD_MULT,
    windupMult: ENDLESS_TRIAL_WINDUP_MULT,
  };
}

export function getRoundBlueprint(round) {
  const r = Math.max(1, Math.floor(round));
  const isTimeAttack = r % 2 === 0;
  if (!isTimeAttack) {
    const idx = Math.floor((r - 1) / 2) % SURVIVE_TEMPLATES.length;
    const tpl = SURVIVE_TEMPLATES[idx];
    return {
      round: r,
      mode: 'survive',
      modeLabel: '승리하기',
      title: tpl.title,
      timeLimit: null,
      spawns: tpl.spawns,
    };
  }
  const idx = (r / 2 - 1) % TIME_ATTACK_TEMPLATES.length;
  const tpl = TIME_ATTACK_TEMPLATES[idx];
  return {
    round: r,
    mode: 'time_attack',
    modeLabel: '타임어택',
    title: tpl.title,
    timeLimit: ENDLESS_TIME_ATTACK_SEC,
    spawns: tpl.spawns,
  };
}

export class EndlessTrialManager {
  constructor(deps) {
    this.enemiesList = deps.enemiesList;
    this.createEnemy = deps.createEnemy;
    this.getPlayerLevel = deps.getPlayerLevel;
    this.getWorldLevel = deps.getWorldLevel;
    this.onRoundStarted = deps.onRoundStarted;
    this.onRoundCleared = deps.onRoundCleared;
    this.onRunFailed = deps.onRunFailed;

    this.bestRound = 0;
    this.currentRound = 1;
    this.active = false;
    this.mode = null; // 'survive' | 'time_attack'
    this.modeLabel = '';
    this.roundTitle = '';
    this.timeLeft = 0;
    this.oobTimer = 0;
    this.totalEnemies = 0;
    this.trialEnemies = [];
    this._uidCounter = 1;
  }

  loadState(saved) {
    this.bestRound = Math.max(0, Math.floor(saved?.bestRound || 0));
    this.currentRound = Math.max(1, Math.floor(saved?.currentRound || 1));
    this.active = false;
    this.mode = null;
    this.timeLeft = 0;
    this.oobTimer = 0;
    this.totalEnemies = 0;
    this._cleanupEnemies();
  }

  serialize() {
    return {
      bestRound: this.bestRound,
      currentRound: this.currentRound,
    };
  }

  resetAll() {
    this._cleanupEnemies();
    this.bestRound = 0;
    this.currentRound = 1;
    this.active = false;
    this.mode = null;
    this.timeLeft = 0;
    this.oobTimer = 0;
    this.totalEnemies = 0;
  }

  getPreviewInfo() {
    const bp = getRoundBlueprint(this.currentRound);
    return {
      active: this.active,
      currentRound: this.currentRound,
      bestRound: this.bestRound,
      nextMode: bp.mode,
      nextModeLabel: bp.modeLabel,
      nextTitle: bp.title,
      enemyCount: bp.spawns.length,
    };
  }

  getAliveCount() {
    let alive = 0;
    for (const e of this.trialEnemies) {
      if (!e.dead) alive++;
    }
    return alive;
  }

  getActiveBossTarget() {
    if (!this.active || this.mode !== 'time_attack') return null;
    let best = null;
    for (const e of this.trialEnemies) {
      if (e.dead) continue;
      if (!best || e.maxHp > best.maxHp) best = e;
    }
    return best;
  }

  getHudState() {
    if (!this.active) return null;
    return {
      round: this.currentRound,
      bestRound: this.bestRound,
      mode: this.mode,
      modeLabel: this.modeLabel,
      title: this.roundTitle,
      timeLeft: this.timeLeft,
      aliveCount: this.getAliveCount(),
      totalEnemies: this.totalEnemies,
      oobTimer: this.oobTimer,
      oobMax: ENDLESS_OOB_GRACE_SEC,
    };
  }

  startNextRound() {
    if (this.active) return false;
    this._cleanupEnemies();

    const round = this.currentRound;
    const bp = getRoundBlueprint(round);
    const scaling = getRoundScaling(round);
    const pLv = Math.max(1, Math.floor(this.getPlayerLevel()));
    const wl = Math.max(0, Math.floor(this.getWorldLevel()));
    const forcedLevel = Math.min(99, pLv + 2);

    const count = bp.spawns.length;
    for (let i = 0; i < count; i++) {
      const archetype = bp.spawns[i];
      // Deterministic ring / duo placement centered inside the colosseum
      let sx = ENDLESS_ARENA_CENTER.x;
      let sz = ENDLESS_ARENA_CENTER.z;
      if (count === 1) {
        sx = ENDLESS_ARENA_CENTER.x - 6;
        sz = ENDLESS_ARENA_CENTER.z;
      } else if (count === 2) {
        sx = ENDLESS_ARENA_CENTER.x - 6;
        sz = ENDLESS_ARENA_CENTER.z + (i === 0 ? -7.5 : 7.5);
      } else {
        const angle = (i / count) * Math.PI * 2 + (round % 3) * 0.25;
        const radius = count >= 8 ? 14.5 : 11.5;
        sx = ENDLESS_ARENA_CENTER.x + Math.cos(angle) * radius;
        sz = ENDLESS_ARENA_CENTER.z + Math.sin(angle) * radius;
      }

      const enemy = this.createEnemy(
        {
          archetype,
          x: sx,
          z: sz,
          yaw: Math.PI / 2,
          level: forcedLevel,
        },
        {
          uid: `endless_r${round}_${i}_${this._uidCounter++}`,
          encounterId: `endless_round_${round}`,
          leashRadius: 46,
          zoneLevelOffset: 2,
        }
      );
      if (!enemy) continue;

      enemy.isEndlessTrial = true;
      enemy.aggroRadius = 56;
      enemy.leashRadius = 56;
      enemy.applyScaling(wl, pLv, true, {
        forcedLevel,
        hpMult: scaling.hpMult,
        atkMult: scaling.atkMult,
        rewardMult: 1.0,
      });
      if (enemy.applyTrialTempo) {
        enemy.applyTrialTempo(scaling.cdMult, scaling.windupMult);
      }
      enemy.state = 'CHASE';
      enemy.aiTier = 'active';
      enemy.root.visible = true;

      this.trialEnemies.push(enemy);
      this.enemiesList.push(enemy);
    }

    this.active = true;
    this.mode = bp.mode;
    this.modeLabel = bp.modeLabel;
    this.roundTitle = bp.title;
    this.timeLeft = bp.timeLimit || 0;
    this.oobTimer = 0;
    this.totalEnemies = this.trialEnemies.length;

    if (this.onRoundStarted) {
      this.onRoundStarted({
        round,
        mode: bp.mode,
        modeLabel: bp.modeLabel,
        title: bp.title,
        enemyCount: this.totalEnemies,
        scaling,
      });
    }
    return true;
  }

  update(dt, playerPos) {
    if (!this.active) return;

    // 1. Out-of-bounds flee check (radius > 34u for 5.0s -> fail)
    const dist = Math.hypot(
      playerPos.x - ENDLESS_ARENA_CENTER.x,
      playerPos.z - ENDLESS_ARENA_CENTER.z
    );
    if (dist > ENDLESS_ARENA_RADIUS) {
      this.oobTimer += dt;
      if (this.oobTimer >= ENDLESS_OOB_GRACE_SEC) {
        this.failRun('flee');
        return;
      }
    } else {
      this.oobTimer = 0;
    }

    // 2. Time Attack countdown (3-min limit)
    if (this.mode === 'time_attack') {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft <= 0) {
        this.failRun('timeout');
        return;
      }
    }
  }

  onEnemyKilled(enemy) {
    if (!this.active || !enemy?.isEndlessTrial) return false;
    if (this.getAliveCount() <= 0) {
      this.clearRound();
    }
    return true;
  }

  clearRound() {
    const clearedRound = this.currentRound;
    const clearedMode = this.mode;
    const clearedTitle = this.roundTitle;

    this._cleanupEnemies();
    this.active = false;
    this.mode = null;
    this.oobTimer = 0;
    this.timeLeft = 0;

    const isNewRecord = clearedRound > this.bestRound;
    if (isNewRecord) {
      this.bestRound = clearedRound;
    }
    this.currentRound = clearedRound + 1;

    // Compute Round Clear Rewards (per-round mats + even-round Artifact + new-record Protection Scroll!)
    const enhanceStone = 3 + Math.min(8, Math.floor(clearedRound * 0.85)) + (isNewRecord ? 6 : 0);
    const drops = {
      enhanceStone,
      turbidCrystal: 2 + Math.floor(clearedRound * 0.6),
      raiderMark: 2 + Math.floor(clearedRound * 0.5),
    };
    if (clearedRound % 2 === 0) {
      drops.giantCore = 1 + Math.floor(clearedRound / 6);
    }
    if (isNewRecord) {
      drops.protectionScroll = 1;
    }

    const xpReward = Math.round(145 * (1 + clearedRound * 0.35));
    const grantArtifact = clearedRound % 2 === 0;
    const effectiveArtWl = Math.min(
      8,
      Math.max(this.getWorldLevel(), Math.floor(clearedRound / 2) + 2)
    );

    if (this.onRoundCleared) {
      this.onRoundCleared({
        clearedRound,
        nextRound: this.currentRound,
        bestRound: this.bestRound,
        isNewRecord,
        mode: clearedMode,
        title: clearedTitle,
        xpReward,
        drops,
        grantArtifact,
        effectiveArtWl,
      });
    }
  }

  failRun(reason = 'death') {
    if (!this.active) return;
    const failedRound = this.currentRound;
    this._cleanupEnemies();
    this.active = false;
    this.mode = null;
    this.oobTimer = 0;
    this.timeLeft = 0;
    this.currentRound = 1; // Reset active run to R1 while preserving bestRound!

    if (this.onRunFailed) {
      this.onRunFailed({
        reason,
        failedRound,
        bestRound: this.bestRound,
      });
    }
  }

  _cleanupEnemies() {
    for (const e of this.trialEnemies) {
      e.dispose();
      const idx = this.enemiesList.indexOf(e);
      if (idx >= 0) this.enemiesList.splice(idx, 1);
    }
    this.trialEnemies = [];
  }
}
