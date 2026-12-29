import { MATERIAL_LABELS } from '../gameplay/stats.js';

/**
 * Concise Bottom NPC Dialogue Box (2~3 lines + Accept / Claim Reward / Close).
 */
export class DialogueModal {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.isOpen = false;
    this.currentNpc = null;
    this.currentQuest = null;
    this.currentMode = 'ambient'; // 'ambient' | 'offer' | 'active' | 'ready' | 'completed'

    this.root = document.getElementById('dialogue-modal');
    this.nameEl = document.getElementById('dlg-speaker-name');
    this.roleEl = document.getElementById('dlg-speaker-role');
    this.textEl = document.getElementById('dlg-body-text');
    this.rewardEl = document.getElementById('dlg-reward-line');
    this.primaryBtn = document.getElementById('dlg-primary-btn');
    this.closeBtn = document.getElementById('dlg-close-btn');

    if (this.closeBtn) {
      this.closeBtn.addEventListener('click', () => this.close());
    }
    if (this.primaryBtn) {
      this.primaryBtn.addEventListener('click', () => this._handlePrimary());
    }
  }

  _formatRewards(rewards) {
    if (!rewards) return '';
    const parts = [];
    if (rewards.xp) parts.push(`+${rewards.xp} XP`);
    if (rewards.sp) parts.push(`+${rewards.sp} SP`);
    if (rewards.drops) {
      for (const [k, qty] of Object.entries(rewards.drops)) {
        if (qty > 0) parts.push(`${MATERIAL_LABELS[k] || k} ×${qty}`);
      }
    }
    return parts.length > 0 ? `보상: ${parts.join(' · ')}` : '';
  }

  openForNpc(npc, questDef, questState) {
    this.isOpen = true;
    this.currentNpc = npc;
    this.currentQuest = questDef || null;

    this.nameEl.textContent = npc.name;
    this.roleEl.textContent = npc.role || '';

    let lines = npc.lines || [];
    let rewardLine = '';
    let primaryLabel = null;

    if (questDef && questState) {
      if (questState.status === 'available') {
        this.currentMode = 'offer';
        lines = questDef.dialogue.offer;
        rewardLine = this._formatRewards(questDef.rewards);
        primaryLabel = '의뢰 수락';
      } else if (questState.status === 'active') {
        this.currentMode = 'active';
        lines = questDef.dialogue.inProgress;
        rewardLine = `진행 중: ${questDef.title}`;
      } else if (questState.status === 'ready') {
        this.currentMode = 'ready';
        lines = questDef.dialogue.ready;
        rewardLine = this._formatRewards(questDef.rewards);
        primaryLabel = '완료 보상 받기';
      } else {
        this.currentMode = 'completed';
        lines = questDef.dialogue.completed;
      }
    } else {
      this.currentMode = 'ambient';
    }

    this.textEl.innerHTML = lines.map((l) => `<p>${l}</p>`).join('');
    if (rewardLine) {
      this.rewardEl.textContent = rewardLine;
      this.rewardEl.classList.remove('hidden');
    } else {
      this.rewardEl.classList.add('hidden');
    }

    if (primaryLabel) {
      this.primaryBtn.textContent = primaryLabel;
      this.primaryBtn.classList.remove('hidden');
    } else {
      this.primaryBtn.classList.add('hidden');
    }

    this.root.classList.remove('hidden');
    if (this.callbacks.onOpenChange) this.callbacks.onOpenChange(true);
  }

  _handlePrimary() {
    if (!this.currentQuest) {
      this.close();
      return;
    }
    const qid = this.currentQuest.id;
    const mode = this.currentMode;
    this.close();
    if (mode === 'offer' && this.callbacks.onAcceptQuest) {
      this.callbacks.onAcceptQuest(qid);
    } else if (mode === 'ready' && this.callbacks.onCompleteQuest) {
      this.callbacks.onCompleteQuest(qid);
    }
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.classList.add('hidden');
    if (this.callbacks.onOpenChange) this.callbacks.onOpenChange(false);
  }
}
