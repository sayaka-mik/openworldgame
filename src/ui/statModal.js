import { PROGRESSION_CONFIG } from '../config/constants.js';
import { MATERIAL_LABELS, SKILL_META, SKILL_ORDER, getSkillSpec } from '../gameplay/stats.js';
import {
  ARTIFACT_HARD_CAPS,
  ARTIFACT_RARITIES,
  ARTIFACT_SETS,
  ARTIFACT_SLOTS,
  ARTIFACT_SLOT_META,
  ARTIFACT_STAT_KEYS,
  ARTIFACT_STAT_META,
  DAILY_TRIALS_MAX,
  formatStatValue,
  getEnhanceCost,
  getEnhanceSuccessRate,
  isEnhanceDangerZone,
} from '../gameplay/artifacts.js';

/**
 * Adventurer Growth Modal:
 *  - Tab 1: [스킬 · 돌파 · 월드 등급]
 *  - Tab 2: [성유물 · 무한 강화] (Step 16)
 */
export class StatModal {
  constructor(stats, callbacks = {}) {
    this.stats = stats;
    this.callbacks = callbacks;
    this.artifactSystem = callbacks.artifactSystem || stats.artifactSystem || null;
    this.isOpen = false;
    this.activeTab = 'skills'; // 'skills' | 'artifacts'
    this.selectedArtifactId = null;
    this.useProtectionScroll = false;
    this.lastForgeBanner = null; // { kind: 'ok'|'warn'|'danger', text: string }

    this.backdrop = document.getElementById('stat-modal');
    this.closeBtn = document.getElementById('stat-close-btn');
    this.charLevelEl = document.getElementById('modal-char-level');
    this.charStatsEl = document.getElementById('modal-char-stats');
    this.xpEl = document.getElementById('modal-xp');
    this.nextLvEl = document.getElementById('modal-next-lv');
    this.rankWlEl = document.getElementById('modal-rank-wl');
    this.capInfoEl = document.getElementById('modal-cap-info');

    // Tab elements
    this.tabSkillsBtn = document.getElementById('tab-btn-skills');
    this.tabArtifactsBtn = document.getElementById('tab-btn-artifacts');
    this.tabArtCountEl = document.getElementById('tab-art-count');
    this.panelSkills = document.getElementById('panel-tab-skills');
    this.panelArtifacts = document.getElementById('panel-tab-artifacts');

    // Skill tab elements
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

    // Artifact tab elements
    this.artTrialsBadgeEl = document.getElementById('art-trials-badge');
    this.artEquippedSlotsEl = document.getElementById('art-equipped-slots');
    this.artSetSynergyEl = document.getElementById('art-set-synergy');
    this.artBagCountEl = document.getElementById('art-bag-count');
    this.artBagListEl = document.getElementById('art-bag-list');
    this.artForgePanelEl = document.getElementById('art-forge-panel');
    this.artTotalsGridEl = document.getElementById('art-totals-grid');

    this.closeBtn.addEventListener('click', () => this.close());
    if (this.tabSkillsBtn) {
      this.tabSkillsBtn.addEventListener('click', () => this.setTab('skills'));
    }
    if (this.tabArtifactsBtn) {
      this.tabArtifactsBtn.addEventListener('click', () => this.setTab('artifacts'));
    }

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
      const res = this.stats.increaseWorldLevel();
      if (res.ok && this.callbacks.onWorldLevelChanged) {
        this.callbacks.onWorldLevelChanged(res.worldLevel, 1);
      }
      this.render();
    });

    this.resetSaveBtn.addEventListener('click', () => {
      if (this.callbacks.onResetSave) this.callbacks.onResetSave();
      this.selectedArtifactId = null;
      this.lastForgeBanner = null;
      this.render();
    });
  }

  setTab(tab) {
    this.activeTab = tab === 'artifacts' ? 'artifacts' : 'skills';
    if (this.tabSkillsBtn) this.tabSkillsBtn.classList.toggle('active', this.activeTab === 'skills');
    if (this.tabArtifactsBtn) this.tabArtifactsBtn.classList.toggle('active', this.activeTab === 'artifacts');
    if (this.panelSkills) this.panelSkills.classList.toggle('hidden', this.activeTab !== 'skills');
    if (this.panelArtifacts) this.panelArtifacts.classList.toggle('hidden', this.activeTab !== 'artifacts');
    if (this.isOpen) this.render();
  }

  open(initialTab = null) {
    if (initialTab) this.setTab(initialTab);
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
    this.charStatsEl.textContent = `HP ${s.maxHp} · ATK ${s.baseAtk}`;
    this.xpEl.textContent = `${s.skillPoints} SP`;
    this.nextLvEl.textContent = `XP ${s.levelXp}/${s.requiredLevelXp}`;
    this.rankWlEl.textContent = `Rank ${s.ascensionRank} · WL ${s.worldLevel}`;
    this.capInfoEl.textContent = `상한 Lv.${rc.maxSingle} · 총합 ${s.totalSkillLevels}/${rc.maxTotal}`;

    if (this.tabArtCountEl && this.artifactSystem) {
      const eqCount = ARTIFACT_SLOTS.filter((sl) => Boolean(this.artifactSystem.equipped[sl])).length;
      this.tabArtCountEl.textContent = `${eqCount}/3`;
    }

    if (this.activeTab === 'artifacts') {
      this._renderArtifactsTab();
    } else {
      this._renderSkillsTab();
    }
  }

  _renderSkillsTab() {
    const s = this.stats;
    const rc = s.rankConfig;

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

    this.resetSkillsBtn.disabled = s.totalSkillLevels <= SKILL_ORDER.length;

    // Ascension Rank & Drop Inventory
    this.rankBadgeEl.textContent = `Rank ${s.ascensionRank}`;
    this.invGridEl.innerHTML = `
      <div class="inv-cell"><span>탁한 결정</span><strong>${s.materials.turbidCrystal}</strong></div>
      <div class="inv-cell"><span>약탈자의 표식</span><strong>${s.materials.raiderMark}</strong></div>
      <div class="inv-cell"><span>거인의 핵</span><strong>${s.materials.giantCore}</strong></div>
      <div class="inv-cell"><span>마력 연마석</span><strong>${s.materials.enhanceStone || 0}</strong></div>
      <div class="inv-cell"><span>파괴 방지권</span><strong>${s.materials.protectionScroll || 0}</strong></div>
      <div class="inv-cell"><span>누적 처치</span><strong>${s.totalKills}</strong></div>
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

    // World Level panel (Step 20: WL 0 ~ 8 Same-Level Difficulty & Farming Dial)
    const maxWl = PROGRESSION_CONFIG.MAX_WORLD_LEVEL;
    const wlCfg = s.worldLevelConfig;
    this.wlBadgeEl.textContent = s.worldLevel >= maxWl ? `WL ${s.worldLevel} / ${maxWl} (MAX)` : `WL ${s.worldLevel} / ${maxWl}`;
    this.wlDownBtn.disabled = s.worldLevel <= 0;
    this.wlUpBtn.disabled = s.worldLevel >= maxWl;
    this.wlUpBtn.textContent = s.worldLevel >= maxWl ? '최대 등급 (MAX)' : '등급 올리기 (+1)';
    const rewardPct = Math.round(wlCfg.rewardMult * 100);
    this.wlDescEl.innerHTML =
      `동렙 보정 <strong>+${wlCfg.lvBonus}</strong> · 적 HP <strong>×${wlCfg.hpMult}</strong> · ATK <strong>×${wlCfg.atkMult.toFixed(1)}</strong> · 보상 <strong>${rewardPct}%</strong> · 희귀도 <strong>+${wlCfg.rarityBonusPct}%</strong><br>` +
      `<span style="color:#a6b4bf;">권장 세팅: ${wlCfg.rec} (성유물 파괴 시 WL을 낮춰 즉시 재기 가능)</span>`;
  }

  _renderArtifactsTab() {
    const artSys = this.artifactSystem;
    if (!artSys) return;

    // Ensure selected artifact still exists (or pick first equipped / inventory item)
    if (this.selectedArtifactId && !artSys.getById(this.selectedArtifactId)) {
      this.selectedArtifactId = null;
    }
    if (!this.selectedArtifactId) {
      const firstEq = ARTIFACT_SLOTS.map((sl) => artSys.equipped[sl]).find(Boolean);
      this.selectedArtifactId = firstEq || artSys.inventory[0]?.id || null;
    }

    if (this.artTrialsBadgeEl) {
      this.artTrialsBadgeEl.textContent = `일일 도전 ${artSys.dailyTrialsRemaining} / ${DAILY_TRIALS_MAX}`;
    }

    // 1. Equipped 3 Slots
    this.artEquippedSlotsEl.innerHTML = '';
    for (const slot of ARTIFACT_SLOTS) {
      const slMeta = ARTIFACT_SLOT_META[slot];
      const eq = artSys.getEquippedInSlot(slot);
      const card = document.createElement('div');
      card.className = `art-slot-card ${eq ? `rarity-${eq.rarity}` : 'empty'} ${
        eq && eq.id === this.selectedArtifactId ? 'selected' : ''
      }`;

      if (!eq) {
        card.innerHTML = `
          <div class="art-slot-head"><span>${slMeta.glyph} ${slMeta.label}</span><span class="art-empty-tag">미장착</span></div>
          <div class="art-slot-empty">가방에서 ${slMeta.label} 장착</div>
        `;
      } else {
        const rMeta = ARTIFACT_RARITIES[eq.rarity];
        const setMeta = ARTIFACT_SETS[eq.set];
        const statsHtml = eq.stats
          .map((st) => `<span>${ARTIFACT_STAT_META[st.key].label} ${formatStatValue(st.key, st.value)}</span>`)
          .join('');
        card.innerHTML = `
          <div class="art-slot-head">
            <span style="color:${rMeta.color};font-weight:800;">+${eq.level} ${setMeta.name} ${slMeta.label}</span>
            <button type="button" class="art-mini-btn unequip-btn">해제</button>
          </div>
          <div class="art-slot-sub"><span class="rarity-pill rarity-${eq.rarity}">${rMeta.label}</span></div>
          <div class="art-mini-stats">${statsHtml}</div>
        `;
        card.addEventListener('click', (e) => {
          if (e.target.closest('.unequip-btn')) return;
          this.selectedArtifactId = eq.id;
          this.lastForgeBanner = null;
          this.render();
        });
        card.querySelector('.unequip-btn').addEventListener('click', (e) => {
          e.stopPropagation();
          artSys.unequip(slot);
          if (this.callbacks.onArtifactChanged) this.callbacks.onArtifactChanged(`${slMeta.label} 성유물 해제`);
          this.render();
        });
      }
      this.artEquippedSlotsEl.appendChild(card);
    }

    // 2. Active 2-Set Synergy Banner
    const totals = artSys.getTotals();
    if (totals.activeSet) {
      this.artSetSynergyEl.className = 'art-set-banner active';
      this.artSetSynergyEl.innerHTML =
        `<strong style="color:${totals.activeSet.color};">★ ${totals.activeSet.fullName} 시너지 발동!</strong>` +
        `<span>${totals.activeSet.bonusDesc}</span>`;
    } else {
      this.artSetSynergyEl.className = 'art-set-banner';
      this.artSetSynergyEl.innerHTML =
        `<span>동일 계열(맹공·유성·수호) 2부위 장착 시 2세트 시너지 활성화</span>`;
    }

    // 3. Bag List
    const sortedBag = [...artSys.inventory].sort((a, b) => {
      const eqDiff = Number(artSys.isEquipped(b.id)) - Number(artSys.isEquipped(a.id));
      if (eqDiff !== 0) return eqDiff;
      const rDiff = (ARTIFACT_RARITIES[b.rarity]?.rank || 0) - (ARTIFACT_RARITIES[a.rarity]?.rank || 0);
      if (rDiff !== 0) return rDiff;
      return b.level - a.level;
    });

    if (this.artBagCountEl) {
      this.artBagCountEl.textContent = `보유 ${sortedBag.length}개 · 마을 성유물 도전 제단에서 획득`;
    }

    this.artBagListEl.innerHTML = '';
    if (sortedBag.length === 0) {
      this.artBagListEl.innerHTML =
        `<div class="art-empty-bag">보유한 성유물이 없습니다.<br>중부 강변 마을 북서쪽 <strong>성유물 도전 제단</strong>에서 일일 도전(3회/일)을 클리어해 보세요!</div>`;
    } else {
      for (const art of sortedBag) {
        const eq = artSys.isEquipped(art.id);
        const rMeta = ARTIFACT_RARITIES[art.rarity];
        const setMeta = ARTIFACT_SETS[art.set];
        const slMeta = ARTIFACT_SLOT_META[art.slot];

        const row = document.createElement('div');
        row.className = `art-bag-item rarity-${art.rarity} ${art.id === this.selectedArtifactId ? 'selected' : ''}`;
        const statsLine = art.stats
          .map((st) => `${ARTIFACT_STAT_META[st.key].label} ${formatStatValue(st.key, st.value)}`)
          .join(' · ');

        row.innerHTML = `
          <div class="art-bag-info">
            <div class="art-bag-title">
              <span class="rarity-pill rarity-${art.rarity}">${rMeta.label}</span>
              <strong>+${art.level} ${setMeta.name}의 ${slMeta.label}</strong>
              ${eq ? '<span class="art-eq-badge">장착중</span>' : ''}
            </div>
            <div class="art-bag-stats">${statsLine}</div>
          </div>
          <div class="art-bag-actions">
            ${
              eq
                ? ''
                : '<button type="button" class="art-mini-btn equip-btn">장착</button><button type="button" class="art-mini-btn salvage-btn">분해</button>'
            }
          </div>
        `;

        row.addEventListener('click', (e) => {
          if (e.target.closest('button')) return;
          this.selectedArtifactId = art.id;
          this.lastForgeBanner = null;
          this.render();
        });

        const eqBtn = row.querySelector('.equip-btn');
        if (eqBtn) {
          eqBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            artSys.equip(art.id);
            this.selectedArtifactId = art.id;
            if (this.callbacks.onArtifactChanged) {
              this.callbacks.onArtifactChanged(`+${art.level} ${setMeta.name}의 ${slMeta.label} 장착 완료`, 'xp');
            }
            this.render();
          });
        }
        const salBtn = row.querySelector('.salvage-btn');
        if (salBtn) {
          salBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const res = artSys.salvage(art.id, this.stats);
            if (res.ok) {
              if (this.selectedArtifactId === art.id) this.selectedArtifactId = null;
              if (this.callbacks.onArtifactChanged) {
                this.callbacks.onArtifactChanged(
                  `성유물 분해 완료 (+마력 연마석 ${res.stones} · 탁한 결정 ${res.crystals})`
                );
              }
              this.render();
            }
          });
        }
        this.artBagListEl.appendChild(row);
      }
    }

    // 4. Infinite Enhance Forge Inspector
    this._renderForgePanel();

    // 5. Real-Time Combined Artifact Stats & Hard Caps
    this.artTotalsGridEl.innerHTML = ARTIFACT_STAT_KEYS.map((k) => {
      const m = ARTIFACT_STAT_META[k];
      const val = totals[k] || 0;
      const cap = ARTIFACT_HARD_CAPS[k];
      const isCapped = Boolean(totals.cappedFlags?.[k]);
      const valStr = m.unit === '%' ? `${val}%` : `${val}`;
      const capStr = cap ? ` / ${cap}%` : '';
      return `
        <div class="art-total-cell ${isCapped ? 'capped' : ''}">
          <span>${m.label}${isCapped ? ' <em class="cap-tag">CAP</em>' : ''}</span>
          <strong>${valStr}<small>${capStr}</small></strong>
        </div>
      `;
    }).join('');
  }

  _renderForgePanel() {
    const artSys = this.artifactSystem;
    const art = this.selectedArtifactId ? artSys.getById(this.selectedArtifactId) : null;

    if (!art) {
      const bannerHtml = this.lastForgeBanner
        ? `<div class="art-result-banner ${this.lastForgeBanner.kind}">${this.lastForgeBanner.text}</div>`
        : '';
      this.artForgePanelEl.innerHTML = `
        <div class="section-head"><h3>성유물 무한 강화</h3><span class="summary-sub">선택 없음</span></div>
        ${bannerHtml}
        <p class="wl-desc">왼쪽에서 장착 슬롯 또는 가방의 성유물을 선택해 무한 강화를 진행하세요.</p>
      `;
      return;
    }

    const rMeta = ARTIFACT_RARITIES[art.rarity];
    const setMeta = ARTIFACT_SETS[art.set];
    const slMeta = ARTIFACT_SLOT_META[art.slot];
    const nextLv = art.level + 1;
    const rate = getEnhanceSuccessRate(art.level);
    const ratePct = Math.round(rate * 100);
    const danger = isEnhanceDangerZone(art.level);
    const cost = getEnhanceCost(art.level);
    const scrollsOwned = this.stats.materials.protectionScroll || 0;

    let canAfford = true;
    const costHtml = Object.entries(cost)
      .map(([matKey, need]) => {
        const have = this.stats.materials[matKey] || 0;
        if (have < need) canAfford = false;
        return `<span class="cost-chip ${have >= need ? 'met' : 'unmet'}">${MATERIAL_LABELS[matKey]} ${have}/${need}</span>`;
      })
      .join('');

    const statsRows = art.stats
      .map(
        (st) =>
          `<div class="forge-stat-chip"><span>${ARTIFACT_STAT_META[st.key].label}</span><strong>${formatStatValue(
            st.key,
            st.value
          )}</strong></div>`
      )
      .join('');

    const lv3Hint =
      nextLv === 3 && art.stats.length < 3
        ? `<div class="forge-hint safe">★ +3강 달성 시 새로운 3번째 속성 확정 해금!</div>`
        : danger
          ? `<div class="forge-hint danger">⚠ 무한 도전 구간: 성공률 ${ratePct}% · 실패 시 파괴 위험!</div>`
          : `<div class="forge-hint safe">✓ 안전 구간 (+1~+5강): 성공률 100% · 파괴 없음</div>`;

    const protectHtml = danger
      ? `<label class="art-protect-row ${scrollsOwned <= 0 ? 'disabled' : ''}">
           <input type="checkbox" id="art-protect-chk" ${
             this.useProtectionScroll && scrollsOwned > 0 ? 'checked' : ''
           } ${scrollsOwned <= 0 ? 'disabled' : ''} />
           <span>파괴 방지권 사용 (보유 <strong>${scrollsOwned}</strong>장)</span>
         </label>`
      : `<div class="art-protect-note">보유 파괴 방지권: <strong>${scrollsOwned}</strong>장 (+6강부터 사용 가능)</div>`;

    const bannerHtml = this.lastForgeBanner
      ? `<div class="art-result-banner ${this.lastForgeBanner.kind}">${this.lastForgeBanner.text}</div>`
      : '';

    this.artForgePanelEl.innerHTML = `
      <div class="section-head">
        <h3 style="color:${rMeta.color};">+${art.level} ${setMeta.name}의 ${slMeta.label}</h3>
        <span class="rarity-pill rarity-${art.rarity}">${rMeta.label}</span>
      </div>
      ${bannerHtml}
      <div class="forge-stat-chips">${statsRows}</div>
      ${lv3Hint}
      <div class="forge-cost-row">${costHtml}</div>
      ${protectHtml}
      <button type="button" class="${danger ? 'accent-btn' : 'primary-btn'} forge-exec-btn" id="art-enhance-btn" ${
        canAfford ? '' : 'disabled'
      }>
        +${art.level} → +${nextLv} 강화 실행 (${ratePct}%)
      </button>
    `;

    const chk = this.artForgePanelEl.querySelector('#art-protect-chk');
    if (chk) {
      chk.addEventListener('change', () => {
        this.useProtectionScroll = chk.checked;
      });
    }

    const btn = this.artForgePanelEl.querySelector('#art-enhance-btn');
    if (btn) {
      btn.addEventListener('click', () => {
        const useScroll = danger && this.useProtectionScroll && (this.stats.materials.protectionScroll || 0) > 0;
        const res = artSys.enhance(art.id, this.stats, useScroll);
        if (!res.ok) return;

        if (res.outcome === 'success') {
          let detail = '';
          if (res.unlockedStat) {
            detail = ` · 신규 속성 [${ARTIFACT_STAT_META[res.unlockedStat.key].label} ${formatStatValue(
              res.unlockedStat.key,
              res.unlockedStat.value
            )}] 해금!`;
          } else if (res.boostedStat) {
            detail = ` · ${ARTIFACT_STAT_META[res.boostedStat.key].label} ${formatStatValue(
              res.boostedStat.key,
              res.boostedStat.delta
            )} 상승`;
          }
          this.lastForgeBanner = { kind: 'ok', text: `★ +${res.level} 강화 성공!${detail}` };
          if (this.callbacks.onArtifactChanged) {
            this.callbacks.onArtifactChanged(`+${res.level} ${artSys.getDisplayName(art)} 강화 성공!`, 'xp');
          }
        } else if (res.outcome === 'protected') {
          this.lastForgeBanner = {
            kind: 'warn',
            text: `파괴 방지권 발동! 강화는 실패했지만 +${res.level} 성유물이 보호되었습니다.`,
          };
          if (this.callbacks.onArtifactChanged) {
            this.callbacks.onArtifactChanged('파괴 방지권 발동 — 성유물 파괴 방어!', 'dodge');
          }
        } else if (res.outcome === 'destroyed') {
          this.selectedArtifactId = null;
          this.lastForgeBanner = {
            kind: 'danger',
            text: `강화 실패… +${res.prevLevel} ${setMeta.name}의 ${slMeta.label}이(가) 파괴되었습니다.`,
          };
          if (this.callbacks.onArtifactChanged) {
            this.callbacks.onArtifactChanged(`+${res.prevLevel} 성유물 강화 실패로 파괴됨`, 'warn');
          }
        }
        this.render();
      });
    }
  }
}
