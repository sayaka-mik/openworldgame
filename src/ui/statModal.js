import { MATERIAL_LABELS, SKILL_META, SKILL_ORDER, getSkillSpec } from '../gameplay/stats.js';

/**
 * Bonfire Modal: [스킬 성장 / 돌파 / 월드 등급]
 */
export class StatModal {
  constructor(stats, callbacks) {
    this.stats = stats;
    this.callbacks = callbacks;
    this.isOpen = false;

    this.backdrop = document.getElementById('stat-modal');
    this.closeBtn = document.getElementById('stat-close-btn');
    this.charLevelEl = document.getElementById('modal-char-level');
    this.charStatsEl = document.getElementById('modal-char-stats');
    this.xpEl = document.getElementById('modal-xp');
    this.nextLvEl = document.getElementById('modal-next-lv');
    this.rankWlEl = document.getElementById('modal-rank-wl');
    this.capInfoEl = document.getElementById('modal-cap-info');

    this.skillListEl = document.getElementById('modal-skill-list');
    this.resetSkillsBtn = document.getElementById('modal-reset-skills-btn');

    this.rankBadgeEl = document.getElementById('modal-rank-badge');
    this.invGridEl = document.getElementById('modal-inv-grid');
    this.ascendReqEl = document.getElementById('modal-ascend-req');
    this.ascendBtn = document.getElementById('modal-ascend-btn');

    this.wlBadgeEl = document.getElementById('modal-wl-badge');
    this.wlDescEl = document.getElementById('modal-wl-desc');
    this.wlDownBtn = document.getElementById('modal-wl-down-btn');
    this.wlUpBtn = document.getElementById('modal-wl-up-btn');
    this.resetSaveBtn = document.getElementById('modal-reset-save-btn');

    this.closeBtn.addEventListener('click', () => this.close());

    this.resetSkillsBtn.addEventListener('click', () => {
      const refunded = this.stats.resetSkillsFree();
      if (this.callbacks.onSkillsReset) this.callbacks.onSkillsReset(refunded);
      this.render();
    });

    this.ascendBtn.addEventListener('click', () => {
      const res = this.stats.ascend();
      if (res.ok && this.callbacks.onAscended) {
        this.callbacks.onAscended(res.newRank, res.config);
      }
      this.render();
    });

    this.wlDownBtn.addEventListener('click', () => {
      const res = this.stats.decreaseWorldLevel();
      if (res.ok && this.callbacks.onWorldLevelChanged) {
        this.callbacks.onWorldLevelChanged(res.worldLevel, -1);
      }
      this.render();
    });

    this.wlUpBtn.addEventListener('click', () => {
      const newWl = this.stats.increaseWorldLevel();
      if (this.callbacks.onWorldLevelChanged) {
        this.callbacks.onWorldLevelChanged(newWl, 1);
      }
      this.render();
    });

    this.resetSaveBtn.addEventListener('click', () => {
      if (this.callbacks.onResetSave) this.callbacks.onResetSave();
      this.render();
    });
  }

  open() {
    this.isOpen = true;
    this.backdrop.classList.remove('hidden');
    this.render();
    if (this.callbacks.onOpenChange) this.callbacks.onOpenChange(true);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.backdrop.classList.add('hidden');
    if (this.callbacks.onOpenChange) this.callbacks.onOpenChange(false);
  }

  render() {
    const s = this.stats;
    const rc = s.rankConfig;

    this.charLevelEl.textContent = `Lv.${s.level}`;
    this.charStatsEl.textContent = `MaxHP ${s.maxHp} · BaseATK ${s.baseAtk}`;
    this.xpEl.textContent = `${s.skillPoints} SP`;
    this.nextLvEl.textContent = `다음 레벨: ${s.levelXp} / ${s.requiredLevelXp} XP (레벨업 시 +1 SP)`;
    this.rankWlEl.textContent = `Rank ${s.ascensionRank} · WL ${s.worldLevel}`;
    this.capInfoEl.textContent = `개별 상한 Lv.${rc.maxSingle} · 총합 ${s.totalSkillLevels} / ${rc.maxTotal}`;

    // Render 4 skill upgrade cards with live hotkey & E-shortcut selection
    this.skillListEl.innerHTML = '';
    for (const key of SKILL_ORDER) {
      const meta = SKILL_META[key];
      const lv = s.skills[key];
      const check = s.canUpgradeSkill(key);
      const cost = s.getSkillCost(key);
      const hotkey = s.getSkillHotkey(key);
      const isBoundToE = s.eSkill === key;

      const card = document.createElement('div');
      card.className = 'skill-card';

      let btnLabel = `강화 (${cost} SP)`;
      if (check.reason === 'max') btnLabel = 'MAX';
      else if (check.reason === 'single_cap') btnLabel = `상한 Lv.${rc.maxSingle} (돌파 필요)`;
      else if (check.reason === 'total_cap') btnLabel = `총합 상한 ${rc.maxTotal} (돌파 필요)`;
      else if (check.reason === 'sp') btnLabel = `SP 부족 (1 SP)`;

      const eShortcutBtnHtml = meta.isUltimate
        ? ''
        : `<button type="button" class="e-bind-btn ${isBoundToE ? 'bound' : ''}" ${isBoundToE ? 'disabled' : ''}>${
            isBoundToE ? '✓ E 숏컷' : 'E 등록'
          }</button>`;

      const spec = getSkillSpec(key, lv);
      const nextPreviewHtml =
        lv < 10
          ? `<div class="skill-next-hint">다음 Lv.${lv + 1}: ${spec.nextHint}</div>`
          : `<div class="skill-next-hint maxed">★ 최고 레벨 (Lv.10 극한 해금 완료)</div>`;

      card.innerHTML = `
        <div class="skill-card-top">
          <div class="skill-card-title">
            <span class="keycap">${hotkey}</span>
            <span>${meta.name}</span>
            <span class="skill-lv-pill">Lv.${lv} / 10 · CD ${spec.cooldown}s</span>
          </div>
          <div class="skill-card-actions">
            ${eShortcutBtnHtml}
            <button type="button" class="skill-up-btn" ${check.ok ? '' : 'disabled'}>${btnLabel}</button>
          </div>
        </div>
        <div class="skill-card-desc">${meta.summary}</div>
        ${nextPreviewHtml}
        <div class="milestone-list">
          <div class="milestone-tag ${lv >= 4 ? 'unlocked' : ''}">${lv >= 4 ? '✓ ' : '○ '}${meta.lv4}</div>
          <div class="milestone-tag ${lv >= 7 ? 'unlocked' : ''}">${lv >= 7 ? '✓ ' : '○ '}${meta.lv7}</div>
          <div class="milestone-tag ${lv >= 10 ? 'unlocked' : ''}">${lv >= 10 ? '✓ ' : '○ '}${meta.lv10}</div>
        </div>
      `;

      const bindBtn = card.querySelector('.e-bind-btn');
      if (bindBtn && !isBoundToE) {
        bindBtn.addEventListener('click', () => {
          if (s.setESkill(key) && this.callbacks.onESkillChanged) {
            this.callbacks.onESkillChanged(key);
          }
          this.render();
        });
      }

      const upBtn = card.querySelector('.skill-up-btn');
      upBtn.addEventListener('click', () => {
        const res = s.upgradeSkill(key);
        if (res.ok && this.callbacks.onSkillUpgraded) {
          this.callbacks.onSkillUpgraded(key, res.newLevel);
        }
        this.render();
      });

      this.skillListEl.appendChild(card);
    }

    // Free reset button enabled when any skill is above Lv.1
    this.resetSkillsBtn.disabled = s.totalSkillLevels <= SKILL_ORDER.length;

    // Ascension Rank & Drop Inventory
    this.rankBadgeEl.textContent = `Rank ${s.ascensionRank}`;
    this.invGridEl.innerHTML = `
      <div class="inv-cell"><span>탁한 결정</span><strong>${s.materials.turbidCrystal}</strong></div>
      <div class="inv-cell"><span>약탈자의 표식</span><strong>${s.materials.raiderMark}</strong></div>
      <div class="inv-cell"><span>거인의 핵</span><strong>${s.materials.giantCore}</strong></div>
      <div class="inv-cell"><span>파괴 방지권</span><strong>${s.materials.protectionScroll || 0}</strong></div>
    `;

    const nextRank = s.nextRankConfig;
    if (!nextRank) {
      this.ascendReqEl.innerHTML = '<div>최종 돌파 단계(Rank 3)에 도달했습니다. (개별 Lv.10 / 총합 40)</div>';
      this.ascendBtn.disabled = true;
      this.ascendBtn.textContent = '최대 돌파 완료';
    } else {
      const rows = [];
      rows.push(
        `<div style="margin-bottom:4px;color:#9fd7e6;font-weight:700;">다음 해금: ${nextRank.label} (개별 Lv.${nextRank.maxSingle} / 총합 ${nextRank.maxTotal})</div>`
      );
      for (const [reqKey, need] of Object.entries(nextRank.req)) {
        const have = reqKey === 'totalKills' ? s.totalKills : s.materials[reqKey] || 0;
        const label = reqKey === 'totalKills' ? '누적 처치 수' : MATERIAL_LABELS[reqKey];
        const met = have >= need;
        rows.push(
          `<div class="req-row ${met ? 'met' : 'unmet'}"><span>${label}</span><strong>${have} / ${need}</strong></div>`
        );
      }
      this.ascendReqEl.innerHTML = rows.join('');
      const ascendCheck = s.canAscend();
      this.ascendBtn.disabled = !ascendCheck.ok;
      this.ascendBtn.textContent = ascendCheck.ok
        ? `Rank ${nextRank.rank} 돌파 실행`
        : '돌파 조건 미달';
    }

    // World Level panel
    this.wlBadgeEl.textContent = `WL ${s.worldLevel}`;
    this.wlDownBtn.disabled = s.worldLevel <= 0;
    const rewardPct = Math.round(s.rewardMultiplier * 100);
    this.wlDescEl.innerHTML =
      `플레이어 Lv 연동 적 <strong>+${s.enemyLevelBonus}</strong> · XP/드랍 <strong>${rewardPct}%</strong> · 희귀도 <strong>+${s.rarityBonusPct}%</strong><br>` +
      `<span style="color:#a6b4bf;">1단계마다 적 레벨 ±5, 보상 ±50%, 성유물 희귀도 ±25% (즉시 반영)</span>`;
  }
}
