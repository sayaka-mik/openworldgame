import * as THREE from 'three';
import { PLAYER_CONFIG, PROGRESSION_CONFIG, SKILL_ENERGY_CONFIG } from '../config/constants.js';
import { SKILL_META } from '../gameplay/stats.js';

const HOTKEY_SLOTS = ['1', '2', 'E', 'Q'];

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class HUD {
  constructor() {
    this.levelEl = document.getElementById('hud-level');
    this.wlEl = document.getElementById('hud-wl');
    this.xpEl = document.getElementById('hud-xp');
    this.lvXpFill = document.getElementById('hud-lv-xp-fill');
    this.lvXpText = document.getElementById('hud-lv-xp-text');
    this.atkText = document.getElementById('hud-atk-text');

    this.hpFill = document.getElementById('hud-hp-fill');
    this.hpText = document.getElementById('hud-hp-text');
    this.stFill = document.getElementById('hud-st-fill');
    this.stText = document.getElementById('hud-st-text');
    this.buffsEl = document.getElementById('hud-buffs');
    this.overheadHud = document.getElementById('player-overhead-hud');
    this._overheadProjTmp = new THREE.Vector3();

    this.matCrystal = document.getElementById('hud-mat-crystal');
    this.matMark = document.getElementById('hud-mat-mark');
    this.matCore = document.getElementById('hud-mat-core');
    this.matKills = document.getElementById('hud-mat-kills');

    this.compassTrack = document.getElementById('hud-compass-track');
    this.zoneBanner = document.getElementById('zone-banner');
    this.zoneBannerSub = document.getElementById('zone-banner-sub');
    this.zoneBannerTitle = document.getElementById('zone-banner-title');

    this.reticle = document.getElementById('hud-reticle');
    this.pointerLockBanner = document.getElementById('pointer-lock-banner');
    this.toastStack = document.getElementById('toast-stack');

    this.bossBar = document.getElementById('boss-bar');
    this.bossName = document.getElementById('boss-name');
    this.bossHpNum = document.getElementById('boss-hp-num');
    this.bossHpFill = document.getElementById('boss-hp-fill');

    // Step 21: Endless Gauntlet Top-Center Bar & Out-of-Bounds Warning
    this.endlessBar = document.getElementById('endless-bar');
    this.endlessRoundBadge = document.getElementById('endless-round-badge');
    this.endlessModeText = document.getElementById('endless-mode-text');
    this.endlessRemainText = document.getElementById('endless-remain-text');
    this.endlessBestText = document.getElementById('endless-best-text');
    this.endlessOobWarn = document.getElementById('endless-oob-warn');
    this.lastEndlessKey = '';

    this.interactPrompt = document.getElementById('interact-prompt');
    this.interactPromptText = document.getElementById('interact-prompt-text');
    this.deathOverlay = document.getElementById('death-overlay');

    this.questTrackerEl = document.getElementById('quest-tracker');
    this.questTitleEl = document.getElementById('qt-title');
    this.questGoalEl = document.getElementById('qt-goal');
    this.lastQuestKey = '';

    // Step 14: Day/Time Clock & Sleep Overlay
    this.dayChipEl = document.getElementById('hud-day-chip');
    this.dayIconEl = document.getElementById('hud-day-icon');
    this.dayTextEl = document.getElementById('hud-day-text');
    this.dailyPillEl = document.getElementById('hud-daily-pill');
    this.sleepOverlayEl = document.getElementById('sleep-overlay');
    this.sleepTitleEl = document.getElementById('sleep-title');
    this.sleepSubEl = document.getElementById('sleep-sub');
    this.lastDayKey = '';

    // Skill bar slots keyed by hotkey [1, 2, E, Q]
    this.hotkeySlots = {};
    for (const hk of HOTKEY_SLOTS) {
      this.hotkeySlots[hk] = {
        root: document.getElementById(`slot-key-${hk}`),
        lv: document.getElementById(`slot-key-${hk}-lv`),
        glyph: document.getElementById(`slot-key-${hk}-glyph`),
        name: document.getElementById(`slot-key-${hk}-name`),
        cdOverlay: document.getElementById(`slot-key-${hk}-cd`),
        cdText: document.getElementById(`slot-key-${hk}-cd-text`),
      };
    }
    this.ultEnergyFill = document.getElementById('slot-judgment-energy-fill');
    this.ultEnergyText = document.getElementById('slot-judgment-energy-text');

    this.currentZoneId = null;
    this.zoneBannerTimer = 0;
    this.lastBuffsHtml = '';
    this.lastCompassHtml = '';
    this.lastPromptText = null;
    this.compassTimer = 0;
    this.uiTickTimer = 0;

    this.compassCardinals = [
      { label: 'N', angle: 0, cls: 'cardinal' },
      { label: 'E', angle: Math.PI / 2, cls: 'cardinal' },
      { label: 'S', angle: Math.PI, cls: 'cardinal' },
      { label: 'W', angle: -Math.PI / 2, cls: 'cardinal' },
    ];
  }

  setPointerLocked(locked, modalOpen, touchMode = false) {
    this.reticle.classList.toggle('active', !touchMode && locked && !modalOpen);
    this.pointerLockBanner.classList.toggle('hidden', touchMode || locked || modalOpen);
  }

  setDeathVisible(visible) {
    this.deathOverlay.classList.toggle('hidden', !visible);
  }

  showToast(text, kind = '') {
    // Step 18: Keep combat screen uncluttered — max 2 slim toasts, fast 1.55s auto-dismiss
    while (this.toastStack.children.length >= 2) {
      this.toastStack.firstElementChild.remove();
    }
    const el = document.createElement('div');
    el.className = `toast-item ${kind}`.trim();
    el.textContent = text;
    this.toastStack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.24s ease';
      setTimeout(() => el.remove(), 250);
    }, 1550);
  }

  showZoneBanner(regionName, zoneName) {
    this.zoneBannerSub.textContent = regionName;
    this.zoneBannerTitle.textContent = zoneName;
    this.zoneBanner.classList.add('visible');
    this.zoneBannerTimer = 2.8;
  }

  updateZone(zoneInfo, dt) {
    if (this.zoneBannerTimer > 0) {
      this.zoneBannerTimer = Math.max(0, this.zoneBannerTimer - dt);
      if (this.zoneBannerTimer === 0) {
        this.zoneBanner.classList.remove('visible');
      }
    }

    if (!zoneInfo || !zoneInfo.zone) return;
    if (zoneInfo.zone.id !== this.currentZoneId) {
      this.currentZoneId = zoneInfo.zone.id;
      this.showZoneBanner(zoneInfo.region.name, zoneInfo.zone.name);
    }
  }

  updateOverheadPosition(player, camera, renderOrigin, hide = false) {
    if (!this.overheadHud) return;
    if (hide || player.dead) {
      this.overheadHud.style.opacity = '0';
      return;
    }

    const ox = renderOrigin ? renderOrigin.x : 0;
    const oz = renderOrigin ? renderOrigin.z : 0;
    // Anchor cleanly right above the character's hood (~2.32u above feet)
    this._overheadProjTmp.set(
      player.position.x - ox,
      player.position.y + 2.34,
      player.position.z - oz
    );
    this._overheadProjTmp.project(camera);

    if (this._overheadProjTmp.z > 1 || this._overheadProjTmp.z < -1) {
      this.overheadHud.style.opacity = '0';
      return;
    }

    const sx = (this._overheadProjTmp.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-this._overheadProjTmp.y * 0.5 + 0.5) * window.innerHeight;
    this.overheadHud.style.opacity = '1';
    this.overheadHud.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
  }

  updatePlayer(player, stats, skillSystem, dt = 0.016, mobileControls = null) {
    // Throttle DOM mutations to ~15 Hz to eliminate 60 FPS layout/GC thrashing
    this.uiTickTimer += dt;
    if (this.uiTickTimer < 0.065) return;
    this.uiTickTimer = 0;

    this.levelEl.textContent = `LV. ${stats.level}`;
    this.wlEl.textContent = `WL ${stats.worldLevel}`;
    this.xpEl.textContent = `SP ${stats.skillPoints}`;

    if (stats.level >= PROGRESSION_CONFIG.MAX_CHAR_LEVEL) {
      this.lvXpFill.style.width = '100%';
      if (this.lvXpText) this.lvXpText.textContent = 'MAX LEVEL';
    } else {
      const req = stats.requiredLevelXp;
      const pct = Math.max(0, Math.min(100, (stats.levelXp / req) * 100));
      this.lvXpFill.style.width = `${pct.toFixed(1)}%`;
      if (this.lvXpText) this.lvXpText.textContent = `다음 레벨 ${stats.levelXp} / ${req}`;
    }

    if (this.atkText) {
      const effAtk = Math.round(stats.baseAtk * (skillSystem ? skillSystem.getDamageMultiplier(true) : 1));
      this.atkText.textContent = effAtk > stats.baseAtk ? `ATK ${stats.baseAtk} (${effAtk})` : `ATK ${stats.baseAtk}`;
    }

    const hpPct = Math.max(0, Math.min(100, (player.hp / stats.maxHp) * 100));
    this.hpFill.style.width = `${hpPct.toFixed(1)}%`;
    this.hpText.textContent = `${Math.ceil(player.hp)} / ${stats.maxHp}`;

    const stPct = Math.max(0, Math.min(100, (player.stamina / PLAYER_CONFIG.MAX_STAMINA) * 100));
    this.stFill.style.width = `${stPct.toFixed(1)}%`;
    this.stText.textContent = `${Math.floor(player.stamina)} / ${PLAYER_CONFIG.MAX_STAMINA}`;

    if (this.matCrystal) this.matCrystal.textContent = `${stats.materials.turbidCrystal}`;
    if (this.matMark) this.matMark.textContent = `${stats.materials.raiderMark}`;
    if (this.matCore) this.matCore.textContent = `${stats.materials.giantCore}`;
    if (this.matKills) this.matKills.textContent = `${stats.totalKills}`;

    // Active buff chips (only touch DOM when changed)
    const buffs = [];
    if (skillSystem.enchantTimer > 0) {
      buffs.push(
        `<span class="buff-chip flash">황금 오러 +${skillSystem.getEnchantBonusPct()}% ${skillSystem.enchantTimer.toFixed(1)}s</span>`
      );
    }
    if (skillSystem.waterTimer > 0) {
      const dr = stats.skills.water >= 4 ? ' · 피해-15%' : '';
      buffs.push(`<span class="buff-chip water">청수 회복${dr} ${skillSystem.waterTimer.toFixed(1)}s</span>`);
    }
    if (skillSystem.crimsonTimer > 0) {
      const bonus = skillSystem.getCrimsonBonusPct();
      buffs.push(
        `<span class="buff-chip crimson">심홍 +${bonus}% (열광 ${skillSystem.fanfareStacks}/${skillSystem.maxFanfareStacks}) ${skillSystem.crimsonTimer.toFixed(1)}s</span>`
      );
    }
    if (skillSystem.constructs.length > 0) {
      buffs.push(`<span class="buff-chip flash">검인형 ×${skillSystem.constructs.length}</span>`);
    }
    const buffsHtml = buffs.join('');
    if (buffsHtml !== this.lastBuffsHtml) {
      this.lastBuffsHtml = buffsHtml;
      this.buffsEl.innerHTML = buffsHtml;
    }

    // Skill bar slots dynamically mapped to [1], [2], [E], [Q]
    const bindings = stats.getActiveKeyBindings();
    for (const hk of HOTKEY_SLOTS) {
      const skillKey = bindings[hk];
      const meta = SKILL_META[skillKey];
      const slot = this.hotkeySlots[hk];

      if (slot.root.dataset.skill !== skillKey) {
        slot.root.dataset.skill = skillKey;
        slot.glyph.textContent = meta.glyph;
        slot.glyph.className = `skill-glyph glyph-${skillKey}`;
        slot.name.textContent = meta.name;
      }
      const lvStr = `Lv.${stats.skills[skillKey]}`;
      if (slot.lv.textContent !== lvStr) slot.lv.textContent = lvStr;

      const cd = skillSystem.cooldowns[skillKey];
      if (cd > 0.05) {
        slot.cdOverlay.classList.remove('hidden');
        slot.cdText.textContent = cd >= 10 ? Math.ceil(cd) : cd.toFixed(1);
      } else {
        slot.cdOverlay.classList.add('hidden');
      }

      const isActiveBuff =
        (skillKey === 'flash' && skillSystem.enchantTimer > 0) ||
        (skillKey === 'water' && skillSystem.waterTimer > 0) ||
        (skillKey === 'crimson' && skillSystem.crimsonTimer > 0);
      slot.root.classList.toggle('active-buff', isActiveBuff);
    }

    const energy = Math.floor(skillSystem.energy);
    const ePct = Math.max(0, Math.min(100, (skillSystem.energy / SKILL_ENERGY_CONFIG.MAX_ENERGY) * 100));
    this.ultEnergyFill.style.height = `${ePct.toFixed(1)}%`;
    const ultReady = skillSystem.energy >= SKILL_ENERGY_CONFIG.MAX_ENERGY && skillSystem.cooldowns.judgment <= 0;
    this.ultEnergyText.textContent = ultReady ? 'READY!' : `${energy} / 100`;
    this.hotkeySlots.Q.root.classList.toggle('ult-ready', ultReady);

    if (mobileControls) {
      mobileControls.syncSkills(stats, skillSystem);
    }
  }

  updateQuestTracker(tracked) {
    if (!this.questTrackerEl) return;
    if (!tracked) {
      if (this.lastQuestKey !== '') {
        this.lastQuestKey = '';
        this.questTrackerEl.classList.add('hidden');
      }
      return;
    }
    const key = `${tracked.questId}:${tracked.status}:${tracked.lineText}`;
    if (key === this.lastQuestKey) return;
    this.lastQuestKey = key;
    this.questTrackerEl.classList.remove('hidden');
    this.questTrackerEl.classList.toggle('ready', tracked.status === 'ready');
    this.questTitleEl.textContent = tracked.title;
    this.questGoalEl.textContent = tracked.lineText;
  }

  updateCompass(cameraForwardXZ, playerPos, poiMarkers, dt = 0.016, trackedQuest = null) {
    this.compassTimer += dt;
    if (this.compassTimer < 0.08) return;
    this.compassTimer = 0;

    const camBearing = Math.atan2(cameraForwardXZ.x, -cameraForwardXZ.z);
    const fovSpan = Math.PI * 0.92;
    const marks = [];

    for (const c of this.compassCardinals) {
      const diff = wrapAngle(c.angle - camBearing);
      if (Math.abs(diff) <= fovSpan * 0.55) {
        const pct = 50 + (diff / fovSpan) * 100;
        marks.push(`<span class="compass-mark ${c.cls}" style="left:${pct.toFixed(1)}%">${c.label}</span>`);
      }
    }

    const placedPct = [];

    // Gold Quest Objective Pin takes top priority on compass!
    if (trackedQuest && typeof trackedQuest.pinX === 'number') {
      const qdx = trackedQuest.pinX - playerPos.x;
      const qdz = trackedQuest.pinZ - playerPos.z;
      const qDist = Math.round(Math.hypot(qdx, qdz));
      const qBearing = Math.atan2(qdx, -qdz);
      const qDiff = wrapAngle(qBearing - camBearing);
      const clampedPct = Math.max(24, Math.min(76, 50 + (qDiff / fovSpan) * 100));
      placedPct.push(clampedPct);
      const dirHint = qDiff < -fovSpan * 0.48 ? '◀ ' : qDiff > fovSpan * 0.48 ? ' ▶' : '';
      const shortLabel = trackedQuest.status === 'ready' ? trackedQuest.pinLabel : trackedQuest.title;
      marks.push(
        `<span class="compass-mark poi-quest" style="left:${clampedPct.toFixed(1)}%">${dirHint === '◀ ' ? '◀ ' : ''}★ ${shortLabel} (${qDist}u)${dirHint === ' ▶' ? ' ▶' : ''}</span>`
      );
    }

    // Sort POIs by distance & prevent overlapping labels
    const visiblePois = [];
    for (const poi of poiMarkers) {
      const dx = poi.x - playerPos.x;
      const dz = poi.z - playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 14) continue;
      const bearing = Math.atan2(dx, -dz);
      const diff = wrapAngle(bearing - camBearing);
      if (Math.abs(diff) <= fovSpan * 0.48) {
        visiblePois.push({ poi, dist, pct: 50 + (diff / fovSpan) * 100 });
      }
    }
    visiblePois.sort((a, b) => a.dist - b.dist);

    for (const item of visiblePois) {
      const tooClose = placedPct.some((p) => Math.abs(p - item.pct) < 30);
      if (tooClose) continue;
      placedPct.push(item.pct);
      marks.push(
        `<span class="compass-mark ${item.poi.cls}" style="left:${item.pct.toFixed(1)}%">◆ ${item.poi.label}</span>`
      );
      if (placedPct.length >= 2) break;
    }

    const html = marks.join('');
    if (html !== this.lastCompassHtml) {
      this.lastCompassHtml = html;
      this.compassTrack.innerHTML = html;
    }
  }

  updateInteractPrompt(promptText) {
    if (promptText === this.lastPromptText) return;
    this.lastPromptText = promptText;
    if (!promptText) {
      this.interactPrompt.classList.add('hidden');
      return;
    }
    this.interactPromptText.textContent = promptText;
    this.interactPrompt.classList.remove('hidden');
  }

  updateBossBar(boss) {
    if (!boss || (!boss.isEndlessTrial && !boss.isEngaged()) || boss.dead) {
      this.bossBar.classList.add('hidden');
      document.body.classList.remove('boss-active');
      return;
    }
    this.bossBar.classList.remove('hidden');
    document.body.classList.add('boss-active');
    this.bossName.textContent = `Lv.${boss.level} ${boss.name}`;
    this.bossHpNum.textContent = `${Math.ceil(boss.hp)} / ${boss.maxHp}`;
    const pct = Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100));
    this.bossHpFill.style.width = `${pct}%`;
  }

  updateEndlessBar(state) {
    if (!this.endlessBar) return;
    if (!state) {
      if (this.lastEndlessKey !== 'off') {
        this.lastEndlessKey = 'off';
        this.endlessBar.classList.add('hidden');
        if (this.endlessOobWarn) this.endlessOobWarn.classList.add('hidden');
        document.body.classList.remove('endless-active');
      }
      return;
    }

    const secInt = Math.ceil(state.timeLeft || 0);
    const oobRem = state.oobTimer > 0.05 ? Math.max(0, state.oobMax - state.oobTimer).toFixed(1) : '';
    const key = `${state.round}:${state.mode}:${secInt}:${state.aliveCount}/${state.totalEnemies}:${state.bestRound}:${oobRem}`;
    if (key === this.lastEndlessKey) return;
    this.lastEndlessKey = key;

    document.body.classList.add('endless-active');
    this.endlessBar.classList.remove('hidden');
    this.endlessRoundBadge.textContent = `⚔ 무한 시련 R${state.round}`;

    if (state.mode === 'time_attack') {
      const mm = String(Math.floor(secInt / 60)).padStart(2, '0');
      const ss = String(secInt % 60).padStart(2, '0');
      this.endlessModeText.textContent = `타임어택 ${mm}:${ss}`;
      this.endlessModeText.classList.add('is-timer');
      this.endlessModeText.classList.toggle('urgent', secInt <= 30);
    } else {
      this.endlessModeText.textContent = '승리하기';
      this.endlessModeText.classList.remove('is-timer', 'urgent');
    }

    this.endlessRemainText.textContent = `남은 적 ${state.aliveCount}/${state.totalEnemies}`;
    this.endlessBestText.textContent = `최고 R${state.bestRound}`;

    if (this.endlessOobWarn) {
      if (oobRem) {
        this.endlessOobWarn.textContent = `⚠ 시련 구역 이탈! ${oobRem}초 내 복귀하세요`;
        this.endlessOobWarn.classList.remove('hidden');
      } else {
        this.endlessOobWarn.classList.add('hidden');
      }
    }
  }

  updateDayNight(phaseInfo, dailySummary) {
    if (!this.dayChipEl || !phaseInfo) return;
    const dComp = dailySummary ? dailySummary.completed : 0;
    const dTot = dailySummary ? dailySummary.total : 3;
    const key = `${phaseInfo.day}:${phaseInfo.phase}:${phaseInfo.clockStr}:${dComp}/${dTot}`;
    if (key === this.lastDayKey) return;
    this.lastDayKey = key;

    this.dayIconEl.textContent = phaseInfo.icon;
    this.dayTextEl.textContent = `Day ${phaseInfo.day} · ${phaseInfo.label} ${phaseInfo.clockStr}`;
    this.dayChipEl.className = `day-time-chip phase-${phaseInfo.phase}`;

    if (this.dailyPillEl) {
      const doneAll = dComp >= dTot;
      this.dailyPillEl.textContent = doneAll ? `일일 완료 ${dComp}/${dTot} ★` : `일일 의뢰 ${dComp}/${dTot}`;
      this.dailyPillEl.classList.toggle('all-clear', doneAll);
    }
  }

  setSleepOverlay(active, title = '편안히 잠들었습니다...', sub = '체력과 스태미나를 모두 회복합니다') {
    if (!this.sleepOverlayEl) return;
    if (this.sleepTitleEl) this.sleepTitleEl.textContent = title;
    if (this.sleepSubEl) this.sleepSubEl.textContent = sub;
    this.sleepOverlayEl.classList.toggle('active', Boolean(active));
  }
}
