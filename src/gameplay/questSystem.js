import { QUEST_DEFS } from '../world/quests.js';
import { DAILY_ALL_CLEAR_REWARD, getDailyQuestsForDay } from '../world/dailyQuests.js';

/**
 * Lightweight Quest State & Tracking Engine (Story QUEST_DEFS + Step 14 Daily Repeatable Quests).
 * States: 'available' -> 'active' -> 'ready' -> 'completed'
 * Supports 3 archetypes: CLEAR_CLUSTER, RETRIEVE_ITEM, LIGHT_BONFIRE.
 */
export class QuestSystem {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.storyDefs = QUEST_DEFS;
    this.currentDay = 1;
    this.dailyDefs = getDailyQuestsForDay(1);
    this.dailyCompletedCount = 0;
    this.dailyAllClearClaimed = false;

    this.defById = new Map();
    this._rebuildDefIndex();

    // questId -> { status: 'available'|'active'|'ready'|'completed', progress: { [objId]: number } }
    this.states = new Map();
    this.trackedQuestId = null;

    this._initDefaults();
  }

  get allDefs() {
    return [...this.storyDefs, ...this.dailyDefs];
  }

  _rebuildDefIndex() {
    this.defById.clear();
    for (const q of this.storyDefs) this.defById.set(q.id, q);
    for (const q of this.dailyDefs) this.defById.set(q.id, q);
  }

  _initDefaults() {
    this.states.clear();
    for (const q of this.storyDefs) {
      const progress = {};
      for (const obj of q.objectives) progress[obj.id] = 0;
      this.states.set(q.id, { status: 'available', progress });
    }
    this._initDailyStatesForCurrentDay();
    this.trackedQuestId = null;
  }

  _initDailyStatesForCurrentDay() {
    for (const q of this.dailyDefs) {
      const progress = {};
      for (const obj of q.objectives) progress[obj.id] = 0;
      this.states.set(q.id, { status: 'available', progress });
    }
    this.dailyCompletedCount = 0;
    this.dailyAllClearClaimed = false;
  }

  /**
   * Step 19: All quests (both 5 field expedition quests AND 3 village daily quests)
   * refresh every new in-game Day so the entire open world is cleanly re-playable daily!
   */
  setDay(day, forceRefresh = false) {
    const targetDay = Math.max(1, Math.floor(day));
    if (!forceRefresh && targetDay === this.currentDay) return false;

    this.currentDay = targetDay;
    this.dailyDefs = getDailyQuestsForDay(targetDay);
    this._rebuildDefIndex();
    this._initDefaults();
    this._notifyChange();
    return true;
  }

  loadState(saved, discoveredBonfires = null, defeatedBosses = null, currentDay = 1) {
    this.currentDay = Math.max(1, Math.floor(currentDay || saved?.dailyDay || 1));
    this.dailyDefs = getDailyQuestsForDay(this.currentDay);
    this._rebuildDefIndex();
    this._initDefaults();

    const sameDay = saved?.dailyDay === this.currentDay;
    if (saved?.quests && sameDay) {
      for (const [qid, st] of Object.entries(saved.quests)) {
        if (!this.states.has(qid)) continue;
        const def = this.defById.get(qid);
        const progress = {};
        for (const obj of def.objectives) {
          progress[obj.id] = Number(st.progress?.[obj.id] || 0);
        }
        this.states.set(qid, {
          status: st.status || 'available',
          progress,
        });
      }
    }

    this.dailyCompletedCount = sameDay ? Math.max(0, Math.floor(saved?.dailyCompletedCount || 0)) : 0;
    this.dailyAllClearClaimed = sameDay ? Boolean(saved?.dailyAllClearClaimed) : false;

    this.trackedQuestId =
      sameDay && saved?.trackedQuestId && this.states.has(saved.trackedQuestId)
        ? saved.trackedQuestId
        : null;

    // Auto-reconcile already-lit bonfires for active quests (bosses reset daily so do not auto-complete!)
    if (discoveredBonfires) {
      for (const bid of discoveredBonfires) this.onBonfireLit(bid, true);
    }
    this._ensureTrackedQuest();
  }

  serialize() {
    const quests = {};
    for (const [qid, st] of this.states.entries()) {
      quests[qid] = { status: st.status, progress: { ...st.progress } };
    }
    return {
      quests,
      trackedQuestId: this.trackedQuestId,
      dailyDay: this.currentDay,
      dailyCompletedCount: this.dailyCompletedCount,
      dailyAllClearClaimed: this.dailyAllClearClaimed,
    };
  }

  resetAll() {
    this.currentDay = 1;
    this.dailyDefs = getDailyQuestsForDay(1);
    this._rebuildDefIndex();
    this._initDefaults();
    this._notifyChange();
  }

  getDailySummary() {
    return {
      day: this.currentDay,
      completed: Math.min(3, this.dailyCompletedCount),
      total: 3,
      totalCompletedToday: this.dailyCompletedCount,
      allClearClaimed: this.dailyAllClearClaimed,
    };
  }

  getQuestDef(questId) {
    return this.defById.get(questId) || null;
  }

  getQuestState(questId) {
    return this.states.get(questId) || null;
  }

  getNpcQuest(npcId) {
    return this.allDefs.find((q) => q.npc.id === npcId) || null;
  }

  getNpcMarkerStatus(npcId) {
    const q = this.getNpcQuest(npcId);
    if (!q) return null;
    const st = this.states.get(q.id);
    if (!st || st.status === 'completed') return null;
    return st.status; // 'available' | 'active' | 'ready'
  }

  isItemNeededForActiveQuest(itemId) {
    for (const q of this.allDefs) {
      const st = this.states.get(q.id);
      if (!st || st.status !== 'active') continue;
      for (const obj of q.objectives) {
        if (obj.type === 'RETRIEVE_ITEM' && obj.itemId === itemId && (st.progress[obj.id] || 0) < 1) {
          return true;
        }
      }
    }
    return false;
  }

  acceptQuest(questId, discoveredBonfires = null) {
    const def = this.defById.get(questId);
    const st = this.states.get(questId);
    if (!def || !st || st.status !== 'available') return false;

    st.status = 'active';
    for (const obj of def.objectives) {
      st.progress[obj.id] = 0;
      if (obj.type === 'LIGHT_BONFIRE' && discoveredBonfires?.has(obj.bonfireId)) {
        st.progress[obj.id] = 1;
      }
    }

    this.trackedQuestId = questId;
    this._checkQuestReady(questId, false);
    this._notifyChange();
    return true;
  }

  completeQuest(questId) {
    const def = this.defById.get(questId);
    const st = this.states.get(questId);
    if (!def || !st || st.status !== 'ready') return null;

    st.status = 'completed';
    this.dailyCompletedCount += 1;
    if (this.trackedQuestId === questId) {
      this.trackedQuestId = null;
      this._ensureTrackedQuest();
    }

    let dailyAllClearBonus = null;
    if (!this.dailyAllClearClaimed && this.dailyCompletedCount >= 3) {
      this.dailyAllClearClaimed = true;
      dailyAllClearBonus = DAILY_ALL_CLEAR_REWARD;
    }

    this._notifyChange();
    return {
      quest: def,
      rewards: def.rewards,
      dailyAllClearBonus,
    };
  }

  onBonfireLit(bonfireId, silent = false) {
    let changed = false;
    for (const q of this.allDefs) {
      const st = this.states.get(q.id);
      if (!st || st.status !== 'active') continue;
      for (const obj of q.objectives) {
        if (obj.type === 'LIGHT_BONFIRE' && obj.bonfireId === bonfireId && st.progress[obj.id] < 1) {
          st.progress[obj.id] = 1;
          changed = true;
          this._checkQuestReady(q.id, silent);
        }
      }
    }
    if (changed && !silent) this._notifyChange();
    return changed;
  }

  onEnemyKilled(enemy) {
    let changed = false;
    for (const q of this.allDefs) {
      const st = this.states.get(q.id);
      if (!st || st.status !== 'active') continue;
      for (const obj of q.objectives) {
        if (obj.type !== 'CLEAR_CLUSTER') continue;
        const req = obj.required || 1;
        if ((st.progress[obj.id] || 0) >= req) continue;

        const archetypeMatches = () => {
          if (obj.targetArchetypes && Array.isArray(obj.targetArchetypes)) {
            return obj.targetArchetypes.includes(enemy.archetype);
          }
          if (obj.targetArchetype) {
            return enemy.archetype === obj.targetArchetype;
          }
          return true;
        };

        let match = false;
        if (obj.targetEncounterId && enemy.encounterId === obj.targetEncounterId) {
          match = archetypeMatches();
        } else if (obj.targetArea) {
          const d = Math.hypot(
            enemy.position.x - obj.targetArea.x,
            enemy.position.z - obj.targetArea.z
          );
          if (d <= obj.targetArea.radius) {
            match = archetypeMatches();
          }
        } else if (obj.targetArchetype || obj.targetArchetypes) {
          match = archetypeMatches();
        } else {
          // Wildcard daily quest ("defeat any N field monsters")
          match = true;
        }

        if (match) {
          st.progress[obj.id] = Math.min(req, (st.progress[obj.id] || 0) + 1);
          changed = true;
          this._checkQuestReady(q.id, false);
        }
      }
    }
    if (changed) this._notifyChange();
    return changed;
  }

  onQuestItemRetrieved(itemId) {
    let retrievedName = null;
    for (const q of this.allDefs) {
      const st = this.states.get(q.id);
      if (!st || st.status !== 'active') continue;
      for (const obj of q.objectives) {
        if (obj.type === 'RETRIEVE_ITEM' && obj.itemId === itemId && (st.progress[obj.id] || 0) < 1) {
          st.progress[obj.id] = 1;
          retrievedName = obj.itemName || obj.label;
          this._checkQuestReady(q.id, false);
        }
      }
    }
    if (retrievedName) this._notifyChange();
    return retrievedName;
  }

  _syncBossCompletion(encounterId) {
    for (const q of this.allDefs) {
      const st = this.states.get(q.id);
      if (!st || st.status !== 'active') continue;
      for (const obj of q.objectives) {
        if (obj.type === 'CLEAR_CLUSTER' && obj.targetEncounterId === encounterId) {
          st.progress[obj.id] = obj.required || 1;
          this._checkQuestReady(q.id, true);
        }
      }
    }
  }

  _checkQuestReady(questId, silent = false) {
    const def = this.defById.get(questId);
    const st = this.states.get(questId);
    if (!def || !st || st.status !== 'active') return;

    const allDone = def.objectives.every((obj) => {
      const req = obj.required || 1;
      return (st.progress[obj.id] || 0) >= req;
    });

    if (allDone) {
      st.status = 'ready';
      if (!silent && this.callbacks.onQuestReady) {
        this.callbacks.onQuestReady(def);
      }
    }
  }

  _ensureTrackedQuest() {
    if (this.trackedQuestId) {
      const st = this.states.get(this.trackedQuestId);
      if (st && (st.status === 'active' || st.status === 'ready')) return;
    }
    const defs = this.allDefs;
    // Prefer ready quest first, else first active quest
    for (const q of defs) {
      if (this.states.get(q.id)?.status === 'ready') {
        this.trackedQuestId = q.id;
        return;
      }
    }
    for (const q of defs) {
      if (this.states.get(q.id)?.status === 'active') {
        this.trackedQuestId = q.id;
        return;
      }
    }
    this.trackedQuestId = null;
  }

  /**
   * Returns active tracking summary for 1-line HUD tracker, Compass gold pin, and 2D World Map gold pin.
   */
  getTrackedDisplay() {
    this._ensureTrackedQuest();
    if (!this.trackedQuestId) return null;

    const def = this.defById.get(this.trackedQuestId);
    const st = this.states.get(this.trackedQuestId);
    if (!def || !st) return null;

    if (st.status === 'ready') {
      return {
        questId: def.id,
        title: def.title,
        status: 'ready',
        isDaily: Boolean(def.isDaily),
        lineText: `${def.npc.name}에게 돌아가 완료 보고`,
        pinLabel: `${def.npc.name} (보고)`,
        pinX: def.npc.x,
        pinZ: def.npc.z,
      };
    }

    const parts = [];
    let nextObj = null;
    for (const obj of def.objectives) {
      const req = obj.required || 1;
      const cur = st.progress[obj.id] || 0;
      const done = cur >= req;
      if (!done && !nextObj) nextObj = obj;
      if (req > 1) {
        parts.push(`${obj.label} ${cur}/${req}`);
      } else {
        parts.push(done ? `${obj.label} ✓` : obj.label);
      }
    }

    const targetPos = nextObj?.targetPos || [def.npc.x, def.npc.z];
    return {
      questId: def.id,
      title: def.title,
      status: 'active',
      isDaily: Boolean(def.isDaily),
      lineText: parts.join(' · '),
      pinLabel: nextObj ? nextObj.label : def.title,
      pinX: targetPos[0],
      pinZ: targetPos[1],
    };
  }

  _notifyChange() {
    if (this.callbacks.onChange) this.callbacks.onChange();
  }
}
