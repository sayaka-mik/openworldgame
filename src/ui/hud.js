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

    this.interactPrompt = document.getElementById('interact-prompt');
    this.interactPromptText = document.getElementById('interact-prompt-text');
    this.deathOverlay = document.getElementById('death-overlay');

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

    this.compassCardinals = [
      { label: 'N', angle: 0, cls: 'cardinal' },
      { label: 'E', angle: Math.PI / 2, cls: 'cardinal' },
      { label: 'S', angle: Math.PI, cls: 'cardinal' },
      { label: 'W', angle: -Math.PI / 2, cls: 'cardinal' },
    ];
  }

  setPointerLocked(locked, modalOpen) {
    this.reticle.classList.toggle('active', locked && !modalOpen);
    this.pointerLockBanner.classList.toggle('hidden', locked || modalOpen);
  }

  setDeathVisible(visible) {
    this.deathOverlay.classList.toggle('hidden', !visible);
  }

  showToast(text, kind = '') {
    const el = document.createElement('div');
    el.className = `toast-item ${kind}`.trim();
    el.textContent = text;
    this.toastStack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.28s ease';
      setTimeout(() => el.remove(), 300);
    }, 2600);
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

  updatePlayer(player, stats, skillSystem) {
    this.levelEl.textContent = `LV. ${stats.level}`;
    this.wlEl.textContent = `WL ${stats.worldLevel}`;
    this.xpEl.textContent = `보유 XP ${stats.xp}`;

    if (stats.level >= PROGRESSION_CONFIG.MAX_CHAR_LEVEL) {
      this.lvXpFill.style.width = '100%';
      this.lvXpText.textContent = 'MAX LEVEL';
    } else {
      const req = stats.requiredLevelXp;
      const pct = Math.max(0, Math.min(100, (stats.levelXp / req) * 100));
      this.lvXpFill.style.width = `${pct}%`;
      this.lvXpText.textContent = `다음 레벨 ${stats.levelXp} / ${req}`;
    }

    const effAtk = Math.round(stats.baseAtk * (skillSystem ? skillSystem.getDamageMultiplier(true) : 1));
    this.atkText.textContent = effAtk > stats.baseAtk ? `ATK ${stats.baseAtk} (${effAtk})` : `ATK ${stats.baseAtk}`;

    const hpPct = Math.max(0, Math.min(100, (player.hp / stats.maxHp) * 100));
    this.hpFill.style.width = `${hpPct}%`;
    this.hpText.textContent = `${Math.ceil(player.hp)} / ${stats.maxHp}`;

    const stPct = Math.max(0, Math.min(100, (player.stamina / PLAYER_CONFIG.MAX_STAMINA) * 100));
    this.stFill.style.width = `${stPct}%`;
    this.stText.textContent = `${Math.floor(player.stamina)} / ${PLAYER_CONFIG.MAX_STAMINA}`;

    this.matCrystal.textContent = `${stats.materials.turbidCrystal}`;
    this.matMark.textContent = `${stats.materials.raiderMark}`;
    this.matCore.textContent = `${stats.materials.giantCore}`;
    this.matKills.textContent = `${stats.totalKills}`;

    // Active buff chips
    const buffs = [];
    if (skillSystem.enchantTimer > 0) {
      buffs.push(`<span class="buff-chip flash">인챈트 +35% ${skillSystem.enchantTimer.toFixed(1)}s</span>`);
    }
    if (skillSystem.waterTimer > 0) {
      const dr = stats.skills.water >= 4 ? ' · 피해-15%' : '';
      buffs.push(`<span class="buff-chip water">청수 회복${dr} ${skillSystem.waterTimer.toFixed(1)}s</span>`);
    }
    if (skillSystem.crimsonTimer > 0) {
      const bonus = 40 + stats.skills.crimson * 5;
      buffs.push(`<span class="buff-chip crimson">심홍 +${bonus}% ${skillSystem.crimsonTimer.toFixed(1)}s</span>`);
    }
    if (skillSystem.constructs.length > 0) {
      buffs.push(`<span class="buff-chip flash">검인형 ×${skillSystem.constructs.length}</span>`);
    }
    this.buffsEl.innerHTML = buffs.join('');

    // Skill bar slots dynamically mapped to [1], [2], [E], [Q]
    const bindings = stats.getActiveKeyBindings();
    for (const hk of HOTKEY_SLOTS) {
      const skillKey = bindings[hk];
      const meta = SKILL_META[skillKey];
      const slot = this.hotkeySlots[hk];

      slot.root.dataset.skill = skillKey;
      slot.lv.textContent = `Lv.${stats.skills[skillKey]}`;
      slot.glyph.textContent = meta.glyph;
      slot.glyph.className = `skill-glyph glyph-${skillKey}`;
      slot.name.textContent = meta.name;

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
    this.ultEnergyFill.style.height = `${ePct}%`;
    const ultReady = skillSystem.energy >= SKILL_ENERGY_CONFIG.MAX_ENERGY && skillSystem.cooldowns.judgment <= 0;
    this.ultEnergyText.textContent = ultReady ? 'READY!' : `${energy} / 100`;
    this.hotkeySlots.Q.root.classList.toggle('ult-ready', ultReady);
  }

  updateCompass(cameraForwardXZ, playerPos, poiMarkers) {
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

    for (const poi of poiMarkers) {
      const dx = poi.x - playerPos.x;
      const dz = poi.z - playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 6) continue;
      const bearing = Math.atan2(dx, -dz);
      const diff = wrapAngle(bearing - camBearing);
      if (Math.abs(diff) <= fovSpan * 0.52) {
        const pct = 50 + (diff / fovSpan) * 100;
        marks.push(
          `<span class="compass-mark ${poi.cls}" style="left:${pct.toFixed(1)}%">◆ ${poi.label}</span>`
        );
      }
    }

    this.compassTrack.innerHTML = marks.join('');
  }

  updateInteractPrompt(promptText) {
    if (!promptText) {
      this.interactPrompt.classList.add('hidden');
      return;
    }
    this.interactPromptText.textContent = promptText;
    this.interactPrompt.classList.remove('hidden');
  }

  updateBossBar(boss) {
    if (!boss || !boss.isEngaged()) {
      this.bossBar.classList.add('hidden');
      return;
    }
    this.bossBar.classList.remove('hidden');
    this.bossName.textContent = `Lv.${boss.level} ${boss.name}`;
    this.bossHpNum.textContent = `${Math.ceil(boss.hp)} / ${boss.maxHp}`;
    const pct = Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100));
    this.bossHpFill.style.width = `${pct}%`;
  }
}
