import * as THREE from 'three';
import { SKILL_ENERGY_CONFIG, SP_CONFIG, WORLD_CONFIG } from './config/constants.js';
import { getPalette } from './config/palettes.js';
import { TerrainEngine } from './engine/terrain.js';
import { CollisionSystem } from './engine/collision.js';
import { AdventureCamera } from './engine/camera.js';
import { VFXManager } from './engine/vfx.js';
import { SaveSystem } from './engine/saveSystem.js';
import { AudioManager } from './engine/audio.js';
import { DayNightCycle } from './engine/dayNight.js';
import { RegionManager } from './engine/regionManager.js';
import { getProceduralTextures } from './engine/proceduralTextures.js';
import { PropFactory } from './world/propFactory.js';
import { ACTIVE_WORLD_MACRO } from './world/worldRegistry.js';
import { generateFieldMonsterPacks } from './world/monsterPcg.js';
import { buildSkylineMountainRing } from './world/skylineRing.js';
import { MATERIAL_LABELS, PlayerStats, SKILL_META } from './gameplay/stats.js';
import { ARTIFACT_RARITIES, ArtifactSystem } from './gameplay/artifacts.js';
import { DynamicSpawnManager } from './gameplay/dynamicSpawner.js';
import { SkillSystem } from './gameplay/skills.js';
import { Player } from './gameplay/player.js';
import { InteractableManager } from './gameplay/interactables.js';
import { QuestSystem } from './gameplay/questSystem.js';
import { NpcManager } from './gameplay/npcManager.js';
import { SlimeEnemy } from './gameplay/enemies/slime.js';
import { RaiderEnemy } from './gameplay/enemies/raider.js';
import { ShamanEnemy } from './gameplay/enemies/shaman.js';
import { BossWardenEnemy } from './gameplay/enemies/bossWarden.js';
import { FeralHoundEnemy } from './gameplay/enemies/feralHound.js';
import { ShieldRaiderEnemy } from './gameplay/enemies/shieldRaider.js';
import { RuinConstructEnemy } from './gameplay/enemies/ruinConstruct.js';
import { CrimsonDuelistEnemy } from './gameplay/enemies/crimsonDuelist.js';
import { AbyssalColossusEnemy } from './gameplay/enemies/abyssalColossus.js';
import { ENDLESS_ARENA_CENTER, EndlessTrialManager } from './gameplay/endlessTrial.js';
import { HUD } from './ui/hud.js';
import { FloatingTextManager } from './ui/floatingNumbers.js';
import { MobileControls } from './ui/mobileControls.js';
import { StatModal } from './ui/statModal.js';
import { WorldMapModal } from './ui/worldMapModal.js';
import { DialogueModal } from './ui/dialogueModal.js';
import { DebugOverlay } from './ui/debugOverlay.js';

const ENEMY_FACTORIES = {
  slime: (cfg, deps) => new SlimeEnemy(cfg, deps),
  raider: (cfg, deps) => new RaiderEnemy(cfg, deps),
  shaman: (cfg, deps) => new ShamanEnemy(cfg, deps),
  boss_warden: (cfg, deps) => new BossWardenEnemy(cfg, deps),
  feral_hound: (cfg, deps) => new FeralHoundEnemy(cfg, deps),
  shield_raider: (cfg, deps) => new ShieldRaiderEnemy(cfg, deps),
  ruin_construct: (cfg, deps) => new RuinConstructEnemy(cfg, deps),
  crimson_duelist: (cfg, deps) => new CrimsonDuelistEnemy(cfg, deps),
  abyssal_colossus: (cfg, deps) => new AbyssalColossusEnemy(cfg, deps),
};

class GameApp {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.bgmStatusEl = document.getElementById('hud-bgm-status');
    this.saveSystem = new SaveSystem();
    const saved = this.saveSystem.load();
    this.macro = ACTIVE_WORLD_MACRO;

    // 1. Renderer, Scene, Atmospheric GLSL Sky Dome & Floating Origin Root
    const palette = getPalette(this.macro.palette);
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    if ('outputColorSpace' in this.renderer && THREE.SRGBColorSpace) {
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    }
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    // Pre-generate shared lightweight procedural CanvasTextures + bumpMaps ONCE
    this.textures = getProceduralTextures();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(palette.sky);
    this.scene.fog = new THREE.FogExp2(palette.fogColor, palette.fogDensity);
    this.skyDome = this._createSkyDome(palette);
    this.scene.add(this.skyDome);

    // Floating Origin container: gameplay stays 64-bit world space; GPU always renders near (0,0,0)!
    this.worldRoot = new THREE.Group();
    this.scene.add(this.worldRoot);
    this.renderOrigin = { x: 0, z: 0 };

    // Camera far synced cleanly with FogExp2 (0.0029) so chunk pop-in hides behind horizon haze
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.25, 650);
    this._setupLights(palette);

    // Sky-distance 360-deg Mountain Skyline Ring (1 merged draw call, follows camera inside far=650)
    this.skylineRing = buildSkylineMountainRing(this.macro);
    this.scene.add(this.skylineRing);

    // 2. Core World, Terrain Synthesizer, Audio & Engine Systems
    this.terrain = new TerrainEngine();
    this.collision = new CollisionSystem(this.terrain);
    this.propFactory = new PropFactory();
    this.vfx = new VFXManager(this.worldRoot, this.terrain);
    this.cameraController = new AdventureCamera(this.camera, this.canvas, this.terrain);
    this.cameraController.applyInvertSettings(saved?.cameraSettings);
    this.audio = new AudioManager();
    this.floatingText = new FloatingTextManager();

    this.interactables = new InteractableManager(this.worldRoot, this.terrain);
    const defaultBonfires = (this.macro.pois || [])
      .filter((p) => p.bonfire?.discoveredByDefault)
      .map((p) => p.bonfire.id);
    this.interactables.loadState(saved, defaultBonfires);

    // 3. Stats, Artifacts, Skills & Chunked Macro World Manager
    this.stats = new PlayerStats(saved?.stats);
    this.artifactSystem = new ArtifactSystem(saved?.artifacts);
    this.stats.setArtifactSystem(this.artifactSystem);
    this.activeTrial = null;
    this.skillSystem = new SkillSystem({
      scene: this.worldRoot,
      terrain: this.terrain,
      collision: this.collision,
      stats: this.stats,
      vfx: this.vfx,
      cameraController: this.cameraController,
      audio: this.audio,
      onPlayerHeal: (amount, pos) => {
        if (this.floatingText && amount > 0) {
          this.floatingText.spawn(pos.x, pos.y + 2.15, pos.z, `+${amount}`, 'heal');
        }
      },
      onEnemyFrozen: (enemy) => {
        if (this.floatingText && enemy) {
          this.floatingText.spawn(
            enemy.position.x,
            enemy.position.y + enemy.hitHeight + 0.95,
            enemy.position.z,
            'FROZEN!',
            'freeze'
          );
        }
      },
    });

    this.enemies = [];
    this.chunkEnemies = new Map();
    this.poiMarkers = [];

    this.regionManager = new RegionManager(
      this.worldRoot,
      this.terrain,
      this.collision,
      this.propFactory,
      {
        onChunkLoaded: (chunkKey, pois, palKey, fieldPacks) =>
          this._onChunkLoaded(chunkKey, pois, palKey, fieldPacks),
        onChunkUnloaded: (chunkKey) => this._onChunkUnloaded(chunkKey),
      }
    );
    this.regionManager.initMacroWorld(this.macro);

    // Layer 3b: Deterministic Ecological Spawn Zones (45~55 valid ground slots outside town)
    // Proximity Dynamic Spawner materializes zones <=95u and despawns >135u for steady 60 FPS!
    this.fieldMonsterPacks = generateFieldMonsterPacks(this.macro, this.terrain);
    this.regionManager.setFieldMonsterPacks(this.fieldMonsterPacks);
    this.dynamicSpawner = new DynamicSpawnManager(
      this.fieldMonsterPacks,
      this.enemies,
      (eDef, extra) => this._createEnemyInstance(eDef, extra)
    );

    // Step 21: Endless Gauntlet (무한 시련) Endgame Manager
    this.endlessTrial = new EndlessTrialManager({
      enemiesList: this.enemies,
      createEnemy: (eDef, extra) => this._createEnemyInstance(eDef, extra),
      getPlayerLevel: () => this.stats.level,
      getWorldLevel: () => this.stats.worldLevel,
      onRoundStarted: (info) => {
        this.audio.playLevelUp();
        const modeDesc =
          info.mode === 'time_attack'
            ? `타임어택 3분 · 정예 ${info.enemyCount}체`
            : `승리하기 (시간 제한 없음) · 적 ${info.enemyCount}체`;
        this.hud.showZoneBanner(`무한 시련 Round ${info.round}`, `${info.title} (${modeDesc})`);
        this.hud.showToast(
          `⚔ 무한 시련 R${info.round} 시작! [${info.title}] · HP ×${info.scaling.hpMult.toFixed(1)}`,
          'warn'
        );
      },
      onRoundCleared: (res) => {
        this.audio.playLevelUp();
        const lvRes = this.stats.addXp(res.xpReward);
        const gainedDrops = this.stats.addDrops(res.drops, false);
        let artText = '';
        if (res.grantArtifact) {
          const art = this.artifactSystem.generateArtifact(res.effectiveArtWl);
          const rLbl = ARTIFACT_RARITIES[art.rarity].label;
          artText = ` · 성유물 [${rLbl}] ${this.artifactSystem.getDisplayName(art)}`;
        }
        if (lvRes.levelsGained > 0) {
          this.player.onLevelUp(lvRes.hpDelta);
          this._syncAllEnemyScaling(false);
        }
        this.vfx.spawnHealBurst(this.player.position, 0xff6b78, 0xffe48a, 30);
        const recStr = res.isNewRecord ? ` ★ 신기록 R${res.bestRound}! (파괴 방지권 +1)` : '';
        this.hud.showZoneBanner(
          `무한 시련 R${res.clearedRound} 클리어!`,
          `정비 후 비석에서 R${res.nextRound} 도전 가능`
        );
        this.hud.showToast(
          `R${res.clearedRound} 돌파! +${res.xpReward} XP${this._formatDropsText(gainedDrops)}${artText}${recStr}`,
          'xp'
        );
        this._persistState();
      },
      onRunFailed: (info) => {
        this.audio.playPlayerHurt();
        const reasonStr =
          info.reason === 'flee'
            ? '시련 구역 이탈(도주)'
            : info.reason === 'timeout'
              ? '타임어택 시간 초과'
              : '전투 중 사망';
        this.hud.showZoneBanner('무한 시련 실패', `${reasonStr} · R1부터 재도전 (최고 R${info.bestRound})`);
        this.hud.showToast(
          `무한 시련 R${info.failedRound} 실패 (${reasonStr}) — 현재 라운드 초기화 (최고 기록 R${info.bestRound} 유지)`,
          'warn'
        );
        this._persistState();
      },
    });
    this.endlessTrial.loadState(saved?.endlessTrial);

    // Step 14 + Step 19: Continuous Day/Night Cycle + 3x/Day Respawn Schedule (06:00 / 14:00 / 22:00)
    this.townPointLight = new THREE.PointLight(0xffbe66, 0, 74, 1.35);
    this.townPointLight.position.set(0, this.terrain.getGroundHeight(0, 354) + 12.5, 354);
    this.townPointLight.visible = false;
    this.worldRoot.add(this.townPointLight);

    this.dayNight = new DayNightCycle({
      scene: this.scene,
      skyDome: this.skyDome,
      sunLight: this.sunLight,
      hemiLight: this.hemiLight,
      ambientLight: this.ambientLight,
      townPointLight: this.townPointLight,
      onNightFactorChange: (nf) => this.propFactory.setNightGlow(nf),
      onNewDay: (day, reason) => this._onNewDay(day, reason),
      onRespawnCycle: (slot, label) => this._onRespawnCycle(slot, label),
    });
    this.dayNight.loadState(saved?.dayNight);
    this.artifactSystem.loadState(saved?.artifacts, this.dayNight.day);
    this.isSleeping = false;

    // Step 09 + Step 14: Declarative Story + Daily Quest System + Village/Field NPCs
    this.questSystem = new QuestSystem({
      onQuestReady: (questDef) => {
        this.audio.playLevelUp();
        this.hud.showToast(
          `의뢰 목표 달성! [${questDef.npc.name}]에게 돌아가 보상 받기`,
          'xp'
        );
      },
      onChange: () => {
        if (this.npcManager) this.npcManager.refreshQuestVisuals();
        this._persistState();
      },
    });
    this.questSystem.loadState(
      saved?.questData,
      this.interactables.discoveredBonfires,
      this.interactables.defeatedBosses,
      this.dayNight.day
    );
    this.npcManager = new NpcManager(this.worldRoot, this.terrain, this.camera, this.questSystem);

    this.player = new Player(
      this.worldRoot,
      this.terrain,
      this.collision,
      this.stats,
      this.vfx,
      this.cameraController,
      this.audio
    );
    this.player.setSkillSystem(this.skillSystem);

    // Starting hub: Central River Town Bonfire
    const startBonfire = this._findInitialBonfire();
    this.initialSpawn = startBonfire
      ? { x: startBonfire.x, z: startBonfire.z + 5.5 }
      : { x: 0, z: 325.5 };

    this._snapFloatingOrigin(this.initialSpawn.x, this.initialSpawn.z);
    this.regionManager.updateStreaming(this.initialSpawn.x, this.initialSpawn.z, true);
    this.player.respawnAt(this.initialSpawn.x, this.initialSpawn.z);
    this.player.setSpawnPoint(this.initialSpawn.x, this.initialSpawn.z);
    this.dynamicSpawner.update(0, this.player.position, true);

    // 4. UI Systems (HUD, Bonfire Modal, M-key 2D World Map, F3 Debug)
    this.hud = new HUD();

    this.statModal = new StatModal(this.stats, {
      artifactSystem: this.artifactSystem,
      onOpenChange: () => this._syncModalState(),
      onArtifactChanged: (msg, kind = '') => {
        if (this.player) {
          this.player.hp = Math.min(this.player.hp, this.stats.maxHp);
        }
        this._persistState();
        if (msg) this.hud.showToast(msg, kind);
      },
      onSkillUpgraded: (key, newLv) => {
        this.audio.playUiClick();
        this._persistState();
        this.hud.showToast(`${SKILL_META[key].name} Lv.${newLv} 강화 완료!`, 'xp');
      },
      onESkillChanged: (key) => {
        this.audio.playUiClick();
        this._persistState();
        this.hud.showToast(`E 스킬 숏컷 등록: ${SKILL_META[key].name}`, 'dodge');
      },
      onSkillsReset: (refundedSp) => {
        this.audio.playUiClick();
        this._persistState();
        this.hud.showToast(`스킬 포인트 초기화 완료 (+${refundedSp} SP 환급)`, 'xp');
      },
      onAscended: (newRank, config) => {
        this.audio.playLevelUp();
        this._persistState();
        this.vfx.spawnHealBurst(this.player.position, 0xf2d179, 0xfff6cc, 22);
        this.hud.showToast(
          `돌파 성공! ${config.label} (개별 Lv.${config.maxSingle} / 총합 ${config.maxTotal})`,
          'xp'
        );
      },
      onWorldLevelChanged: (newWl, delta) => {
        if (delta > 0) this.audio.playLevelUp();
        else this.audio.playUiClick();
        for (const enemy of this.enemies) {
          if (enemy.isEndlessTrial) continue;
          enemy.resetForBonfire(newWl, this.stats.level);
        }
        this._persistState();
        const wlCfg = this.stats.worldLevelConfig;
        const verb = delta > 0 ? '상승' : '하락';
        this.hud.showToast(
          `월드 등급 WL ${newWl}/8 ${verb}! (적 HP ×${wlCfg.hpMult}, 보상 ${Math.round(wlCfg.rewardMult * 100)}%, 희귀도 +${wlCfg.rarityBonusPct}%)`,
          delta > 0 ? 'xp' : ''
        );
      },
      onResetSave: () => {
        this.audio.playUiClick();
        this._resetProgress();
      },
    });

    this.worldMapModal = new WorldMapModal(this.macro, this.terrain, {
      onOpenChange: () => this._syncModalState(),
      onFastTravel: (bonfire) => this._fastTravelTo(bonfire),
      onOpenGrowth: () => {
        this.audio.playUiClick();
        this.statModal.open();
      },
    });

    this.dialogueModal = new DialogueModal({
      onOpenChange: () => this._syncModalState(),
      onAcceptQuest: (questId) => {
        this.audio.playUiClick();
        const ok = this.questSystem.acceptQuest(
          questId,
          this.interactables.discoveredBonfires,
          this.interactables.defeatedBosses
        );
        if (ok) {
          const def = this.questSystem.getQuestDef(questId);
          this.hud.showToast(`의뢰 수락: [${def.title}] (나침반 ★ 추적 시작)`, 'xp');
        }
      },
      onCompleteQuest: (questId) => {
        const res = this.questSystem.completeQuest(questId);
        if (!res) return;
        this.audio.playLevelUp();
        const scaledXp = Math.round((res.rewards.xp || 0) * this.stats.rewardMultiplier);
        let lvRes = this.stats.addXp(scaledXp);
        const questSp = this.stats.addSkillPoints(res.rewards.sp || 0);
        const gainedDrops = this.stats.addDrops(res.rewards.drops);
        this.vfx.spawnHealBurst(this.player.position, 0xf2d179, 0xfff6cc, 20);
        const spStr = questSp > 0 ? ` · +${questSp} SP` : '';
        this.hud.showToast(
          `의뢰 완료! [${res.quest.title}] +${scaledXp} XP${spStr}${this._formatDropsText(gainedDrops)}`,
          'xp'
        );
        if (res.dailyAllClearBonus) {
          const bonusXp = Math.round((res.dailyAllClearBonus.xp || 0) * this.stats.rewardMultiplier);
          const bonusLv = this.stats.addXp(bonusXp);
          const bonusSp = this.stats.addSkillPoints(res.dailyAllClearBonus.sp || 0);
          const bonusDrops = this.stats.addDrops(res.dailyAllClearBonus.drops);
          if (bonusLv.levelsGained > 0) {
            lvRes = {
              levelsGained: lvRes.levelsGained + bonusLv.levelsGained,
              hpDelta: lvRes.hpDelta + bonusLv.hpDelta,
              newLevel: bonusLv.newLevel,
              spGained: (lvRes.spGained || 0) + (bonusLv.spGained || 0),
            };
          }
          const bSpStr = bonusSp > 0 ? ` · +${bonusSp} SP` : '';
          this.hud.showToast(
            `★ 일일 의뢰 3종 올클리어 보너스! +${bonusXp} XP${bSpStr}${this._formatDropsText(bonusDrops)}`,
            'xp'
          );
        }
        if (lvRes.levelsGained > 0) {
          this.player.onLevelUp(lvRes.hpDelta);
          this._syncAllEnemyScaling(false);
          this.hud.showToast(
            `캐릭터 자동 레벨 업! Lv.${lvRes.newLevel} (+${lvRes.spGained || lvRes.levelsGained} SP · 필드 적 스케일링 반영)`,
            'xp'
          );
        }
        this._persistState();
      },
    });

    // Clicking the 1-line quest tracker chip opens the World Map showing the gold quest pin
    const qtChip = document.getElementById('quest-tracker');
    if (qtChip) {
      qtChip.addEventListener('click', (e) => {
        e.stopPropagation();
        this.audio.playUiClick();
        this._openWorldMap();
      });
    }

    this.debugOverlay = new DebugOverlay((visible) => {
      this.regionManager.setDebugAnchorsVisible(visible);
    });

    // 5. Input, Mobile Touch Controls & Loop State
    this.input = { forward: false, backward: false, left: false, right: false, analogX: 0, analogY: 0 };
    this._moveDirTmp = new THREE.Vector3();

    this.mobileControls = new MobileControls(this.input, {
      onUserGesture: () => this.audio.unlockAndStart(),
      onTouchModeChange: (enabled) => {
        this.cameraController.setTouchMode(enabled);
        this.hud.setPointerLocked(this.cameraController.isLocked, this._isAnyModalOpen(), enabled);
        this.hud.showToast(enabled ? '모바일 터치 조작패드 켜짐' : '데스크톱 키보드/마우스 모드');
      },
      onAttack: () => {
        if (!this._isAnyModalOpen()) this.player.tryAttack(this.enemies);
      },
      onDodge: () => {
        if (!this._isAnyModalOpen()) this.player.tryDodge(this._getMoveDir());
      },
      onJump: () => {
        if (!this._isAnyModalOpen()) this.player.tryJump();
      },
      onCastHotkey: (hk) => {
        if (this._isAnyModalOpen()) return;
        const bindings = this.stats.getActiveKeyBindings();
        this._castSkillByKey(bindings[hk]);
      },
      onInteract: () => {
        if (!this._isAnyModalOpen()) this._handleFKey();
      },
      onOpenMap: () => {
        this.audio.playUiClick();
        if (this.statModal.isOpen) this.statModal.close();
        if (this.dialogueModal.isOpen) this.dialogueModal.close();
        this._toggleWorldMap();
      },
      onOpenGrowth: () => {
        this.audio.playUiClick();
        if (this.worldMapModal.isOpen) this.worldMapModal.close();
        if (this.dialogueModal.isOpen) this.dialogueModal.close();
        if (this.statModal.isOpen) this.statModal.close();
        else this.statModal.open();
      },
      onZoom: (delta) => {
        this.cameraController.zoomBy(delta);
      },
      onToggleBgm: () => {
        const muted = this.audio.toggleMute();
        this.mobileControls.syncBgmMuted(muted);
        this.hud.showToast(muted ? 'BGM 음소거' : 'BGM 재생 재개');
      },
      onCameraInvertChange: (key, enabled) => {
        this.cameraController[key] = enabled;
        this._persistState();
        const labels = {
          mouseInvertX: '데스크톱 마우스 좌우 반전',
          mouseInvertY: '데스크톱 마우스 상하 반전',
          touchInvertX: '모바일 터치 좌우 반전',
          touchInvertY: '모바일 터치 상하 반전',
        };
        this.hud.showToast(`${labels[key] || key}: ${enabled ? '켜짐' : '꺼짐'}`);
      },
      onCameraPopoverToggle: (opened) => {
        if (opened) this.cameraController.unlockPointer();
      },
      onToast: (msg, kind) => this.hud.showToast(msg, kind),
    });

    this.mobileControls.syncCameraInvertSettings(this.cameraController.getInvertSettings());
    this.cameraController.setTouchMode(this.mobileControls.touchMode);
    this.cameraController.onLockChange = (locked) => {
      if (locked) {
        this.audio.unlockAndStart();
        if (this.mobileControls) this.mobileControls.closeCameraPopover();
      }
      this.hud.setPointerLocked(locked, this._isAnyModalOpen(), this.mobileControls.touchMode);
    };
    this.hud.setPointerLocked(false, false, this.mobileControls.touchMode);

    this.activeBonfire = startBonfire ? { position: new THREE.Vector3(startBonfire.x, 0, startBonfire.z) } : null;
    this.deathRespawnTimer = 0;
    this.lastBgmText = '';
    this.clock = new THREE.Clock();
    this.elapsedTime = 0;

    this._bindInputs();
    this._collectPoiMarkers();

    window.__GAME__ = this;
    this._animate();
  }

  _isAnyModalOpen() {
    return this.statModal.isOpen || this.worldMapModal.isOpen || this.dialogueModal.isOpen;
  }

  _getMapModalState() {
    return {
      playerPos: this.player.position,
      playerYaw: this.player.yaw,
      discoveredBonfires: this.interactables.discoveredBonfires,
      fieldMonsterPacks: this.fieldMonsterPacks,
      trackedQuest: this.questSystem ? this.questSystem.getTrackedDisplay() : null,
    };
  }

  _openWorldMap() {
    if (this.statModal.isOpen) this.statModal.close();
    if (this.dialogueModal.isOpen) this.dialogueModal.close();
    this.worldMapModal.open(this._getMapModalState());
  }

  _toggleWorldMap() {
    this.worldMapModal.toggle(this._getMapModalState());
  }

  _syncModalState() {
    const open = this._isAnyModalOpen();
    document.body.classList.toggle('modal-open', open);
    if (open && this.mobileControls) {
      this.mobileControls.resetTransient();
      this.mobileControls.closeCameraPopover();
    }
    this.cameraController.setModalOpen(open);
    this.hud.setPointerLocked(
      this.cameraController.isLocked,
      open,
      this.mobileControls ? this.mobileControls.touchMode : false
    );
  }

  _snapFloatingOrigin(wx, wz) {
    this.renderOrigin.x = Math.round(wx);
    this.renderOrigin.z = Math.round(wz);
    this.worldRoot.position.set(-this.renderOrigin.x, 0, -this.renderOrigin.z);
    this.cameraController.setRenderOrigin(this.renderOrigin.x, this.renderOrigin.z);
  }

  _updateFloatingOrigin() {
    const dx = this.player.position.x - this.renderOrigin.x;
    const dz = this.player.position.z - this.renderOrigin.z;
    if (Math.hypot(dx, dz) > WORLD_CONFIG.FLOATING_ORIGIN_THRESHOLD) {
      this._snapFloatingOrigin(this.player.position.x, this.player.position.z);
    }
  }

  _createSkyDome(palette) {
    // 1-Draw-Call GLSL 3-Layer Atmospheric Gradient + Solar Halo + Night Starfield (Step 14)
    const radius = 605;
    const geom = new THREE.SphereGeometry(radius, 24, 16);
    const sunDir = new THREE.Vector3(60, 95, 48).normalize();

    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
      uniforms: {
        uZenith: { value: new THREE.Color(palette.skyZenith ?? 0x1e60bf) },
        uMid: { value: new THREE.Color(palette.skyMid ?? 0x569ee8) },
        uHorizon: { value: new THREE.Color(palette.fogColor ?? 0xadd5f2) },
        uSunGlow: { value: new THREE.Color(palette.sunGlowColor ?? 0xfff0cc) },
        uSunDir: { value: sunDir },
        uNightFactor: { value: 0.0 },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uSunGlow;
        uniform vec3 uSunDir;
        uniform float uNightFactor;
        varying vec3 vDir;

        float starHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }

        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 sky = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
          sky = mix(sky, uZenith, smoothstep(0.18, 0.72, h));
          float sunDot = max(dot(d, uSunDir), 0.0);
          float halo = pow(sunDot, 7.0) * 0.26 + pow(sunDot, 96.0) * 0.55;
          float horizonBand = (1.0 - smoothstep(0.0, 0.28, h)) * pow(sunDot, 2.5) * 0.22;
          sky += uSunGlow * (halo + horizonBand) * (1.0 - uNightFactor * 0.65);

          // Procedural Starfield emerging smoothly at Night
          if (uNightFactor > 0.15 && h > 0.08) {
            vec2 starUv = vec2(atan(d.x, d.z) * 28.0, asin(clamp(d.y, -1.0, 1.0)) * 56.0);
            vec2 cell = floor(starUv);
            vec2 frac = fract(starUv) - 0.5;
            float rnd = starHash(cell);
            if (rnd > 0.965) {
              float dist = length(frac);
              float star = smoothstep(0.18, 0.02, dist) * smoothstep(0.08, 0.35, h);
              sky += vec3(0.88, 0.93, 1.0) * star * uNightFactor * 0.95;
            }
          }
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    const dome = new THREE.Mesh(geom, mat);
    dome.renderOrder = -20;
    return dome;
  }

  _setupLights(palette) {
    this.ambientLight = new THREE.AmbientLight(palette.ambientLight, palette.ambientIntensity);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(palette.hemiSky, palette.hemiGround, palette.hemiIntensity);
    this.scene.add(this.hemiLight);

    // Warm afternoon sun directional light with soft PCF shadow frustum (+/-75u)
    this.sunLight = new THREE.DirectionalLight(palette.sunColor, palette.sunIntensity);
    this.sunLight.position.set(60, 95, 48);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 8;
    this.sunLight.shadow.camera.far = 260;
    const d = 75;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
  }

  _createEnemyInstance(eDef, extra = {}) {
    const factory = ENEMY_FACTORIES[eDef.archetype];
    if (!factory) return null;
    const deps = {
      scene: this.worldRoot,
      terrain: this.terrain,
      collision: this.collision,
      vfx: this.vfx,
      camera: this.camera,
      cameraController: this.cameraController,
      worldLevel: this.stats.worldLevel,
      playerLevel: this.stats.level,
    };
    return factory(
      {
        ...eDef,
        ...extra,
      },
      deps
    );
  }

  _onChunkLoaded(chunkKey, pois, paletteKey, fieldPacks = []) {
    this.interactables.spawnForChunkPois(chunkKey, pois, paletteKey);
    this.interactables.spawnForFieldPacks(chunkKey, fieldPacks, paletteKey);

    const spawned = [];
    const spawnPack = (prefix, enc, fallbackOffset = 0) => {
      for (let idx = 0; idx < (enc.enemies || []).length; idx++) {
        const eDef = enc.enemies[idx];
        const zoneLevelOffset =
          eDef.zoneLevelOffset ??
          enc.zoneLevelOffset ??
          (eDef.archetype === 'boss_warden' ? 3 : fallbackOffset);
        const enemy = this._createEnemyInstance(eDef, {
          zoneLevelOffset,
          uid: `${prefix}:${enc.id}:${idx}`,
          encounterId: enc.id,
          leashRadius: enc.leashRadius,
        });
        if (!enemy) continue;
        spawned.push(enemy);
        this.enemies.push(enemy);
      }
    };

    // Only handcrafted POI encounters spawn with chunks; field spawn zones use Proximity DynamicSpawnManager!
    for (const poi of pois || []) {
      const poiOffset = poi.zoneLevelOffset ?? 0;
      for (const enc of poi.encounters || []) {
        spawnPack(poi.id, enc, poiOffset);
      }
    }

    this.chunkEnemies.set(chunkKey, spawned);
  }

  _onChunkUnloaded(chunkKey) {
    this.interactables.removeForRegion(chunkKey);
    const list = this.chunkEnemies.get(chunkKey) || [];
    for (const enemy of list) {
      enemy.dispose();
      const idx = this.enemies.indexOf(enemy);
      if (idx >= 0) this.enemies.splice(idx, 1);
    }
    this.chunkEnemies.delete(chunkKey);
  }

  _collectPoiMarkers() {
    this.poiMarkers = [];
    for (const poi of this.macro.pois || []) {
      const cls =
        poi.mapIcon === 'bonfire'
          ? 'poi-bonfire'
          : poi.mapIcon === 'pond' || poi.mapIcon === 'boss'
            ? 'poi-pillar'
            : 'poi-camp';
      this.poiMarkers.push({
        x: poi.x,
        z: poi.z,
        label: poi.name,
        cls,
      });
    }
  }

  _bindInputs() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('keydown', (e) => {
      this.audio.unlockAndStart();

      if (e.code === 'F3') {
        e.preventDefault();
        this.debugOverlay.toggle();
        return;
      }

      if (e.code === 'KeyB') {
        const muted = this.audio.toggleMute();
        if (this.mobileControls) this.mobileControls.syncBgmMuted(muted);
        this.hud.showToast(muted ? 'BGM 음소거' : 'BGM 재생 재개');
        return;
      }

      if (e.code === 'KeyM') {
        if (this.statModal.isOpen) this.statModal.close();
        if (this.dialogueModal.isOpen) this.dialogueModal.close();
        this._toggleWorldMap();
        return;
      }

      if (e.code === 'Escape') {
        if (this.mobileControls) this.mobileControls.closeCameraPopover();
        if (this.dialogueModal.isOpen) this.dialogueModal.close();
        if (this.statModal.isOpen) this.statModal.close();
        if (this.worldMapModal.isOpen) this.worldMapModal.close();
        return;
      }

      if (e.code === 'KeyF') {
        if (this.dialogueModal.isOpen) {
          this.audio.playUiClick();
          this.dialogueModal.close();
        } else if (this.statModal.isOpen) {
          this.audio.playUiClick();
          this.statModal.close();
        } else if (this.worldMapModal.isOpen) {
          this.worldMapModal.close();
          this.audio.playUiClick();
          this.statModal.open();
        } else {
          this._handleFKey();
        }
        return;
      }

      if (this._isAnyModalOpen()) return;

      if (e.code === 'KeyW') this.input.forward = true;
      if (e.code === 'KeyS') this.input.backward = true;
      if (e.code === 'KeyA') this.input.left = true;
      if (e.code === 'KeyD') this.input.right = true;

      if (e.code === 'Space') {
        e.preventDefault();
        this.player.tryJump();
      }

      const bindings = this.stats.getActiveKeyBindings();
      if (e.code === 'Digit1') this._castSkillByKey(bindings[1]);
      if (e.code === 'Digit2') this._castSkillByKey(bindings[2]);
      if (e.code === 'KeyE') this._castSkillByKey(bindings.E);
      if (e.code === 'KeyQ') this._castSkillByKey(bindings.Q);
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'KeyW') this.input.forward = false;
      if (e.code === 'KeyS') this.input.backward = false;
      if (e.code === 'KeyA') this.input.left = false;
      if (e.code === 'KeyD') this.input.right = false;
    });

    window.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    window.addEventListener('mousedown', (e) => {
      this.audio.unlockAndStart();
      if (this._isAnyModalOpen() || !this.cameraController.isLocked) return;
      if (e.button === 0) {
        this.player.tryAttack(this.enemies);
      } else if (e.button === 2) {
        this.player.tryDodge(this._getMoveDir());
      }
    });

    window.addEventListener('blur', () => {
      this.input.forward = false;
      this.input.backward = false;
      this.input.left = false;
      this.input.right = false;
      this.input.analogX = 0;
      this.input.analogY = 0;
    });
  }

  _castSkillByKey(skillKey) {
    if (skillKey === 'flash') {
      const res = this.skillSystem.castFlashSever(
        this.player,
        this.enemies,
        (enemy, killed, src, dmg, info) => this._onEnemyHit(enemy, killed, src, dmg, info)
      );
      if (res.ok && res.lv >= 4) {
        this.hud.showToast('섬광 재단 · 검인형 소환!', 'dodge');
      }
      return;
    }

    if (skillKey === 'water') {
      const res = this.skillSystem.castClearWater(this.player, this.enemies);
      if (res.ok) {
        if (this.floatingText && res.instantHeal > 0) {
          this.floatingText.spawn(
            this.player.position.x,
            this.player.position.y + 2.2,
            this.player.position.z,
            `+${res.instantHeal}`,
            'heal'
          );
        }
        const extra = res.empowered ? ' (저체력 1.4x!)' : '';
        const freezeStr = res.frozenCount > 0 ? ` · ${res.frozenCount}기 빙결!` : '';
        this.hud.showToast(`청수의 막간 +${res.instantHeal} HP${extra}${freezeStr}`);
      }
      return;
    }

    if (skillKey === 'crimson') {
      const res = this.skillSystem.castCrimsonOvation(this.player);
      if (res.ok) {
        const fanStr = res.initialFanfare > 0 ? ` · 초기 열광 ${res.initialFanfare}` : '';
        this.hud.showToast(
          `심홍의 갈채! 피증 +${res.bonusPct}%${fanStr} (${res.duration}초)`,
          'warn'
        );
      }
      return;
    }

    if (skillKey === 'judgment') {
      const res = this.skillSystem.castFaultlineJudgment(
        this.player,
        this.enemies,
        (enemy, killed, src, dmg, info) => this._onEnemyHit(enemy, killed, src, dmg, info)
      );
      if (res.ok) {
        this.hud.showToast('궁극기: 단층의 심판!', 'xp');
      } else if (res.reason === 'energy') {
        this.hud.showToast(
          `궁극기 에너지 부족 (${Math.floor(this.skillSystem.energy)} / 100)`,
          'warn'
        );
      }
    }
  }

  _getMoveDir() {
    const fwd = this.cameraController.getForwardXZ();
    const right = this.cameraController.getRightXZ();
    const dir = this._moveDirTmp.set(0, 0, 0);
    if (this.input.forward) dir.add(fwd);
    if (this.input.backward) dir.sub(fwd);
    if (this.input.right) dir.add(right);
    if (this.input.left) dir.sub(right);
    if (this.input.analogX || this.input.analogY) {
      dir.addScaledVector(right, this.input.analogX || 0);
      dir.addScaledVector(fwd, this.input.analogY || 0);
    }
    if (dir.lengthSq() > 0) dir.normalize();
    return dir;
  }

  _formatDropsText(dropsObj) {
    if (!dropsObj) return '';
    const parts = Object.entries(dropsObj)
      .filter(([, q]) => q > 0)
      .map(([k, q]) => `${MATERIAL_LABELS[k] || k} +${q}`);
    return parts.length > 0 ? ` · ${parts.join(', ')}` : '';
  }

  _fastTravelTo(bonfire) {
    const destX = bonfire.x;
    const destZ = bonfire.z + 5.2;
    this._snapFloatingOrigin(destX, destZ);
    this.regionManager.updateStreaming(destX, destZ, true);
    this.skillSystem.resetTransient();
    this.player.respawnAt(destX, destZ);
    this.player.setSpawnPoint(destX, destZ);
    if (this.dynamicSpawner) this.dynamicSpawner.update(0, this.player.position, true);
    this.activeBonfire = { position: new THREE.Vector3(bonfire.x, 0, bonfire.z) };
    this.cameraController.initialized = false;
    this.audio.playFastTravel();
    this.vfx.spawnHealBurst(this.player.position, 0x9cf0ff, 0xffe4a8, 18);
    this.hud.showToast(`${bonfire.name}(으)로 워프 완료`);
  }

  _handleFKey() {
    if (this.player.dead) return;

    // 1. Check nearby Quest Retrieve Item or NPC first
    const npcTarget = this.npcManager ? this.npcManager.getNearestTarget(this.player.position) : null;
    if (npcTarget) {
      if (npcTarget.type === 'quest_item') {
        const retrievedName = this.questSystem.onQuestItemRetrieved(npcTarget.id);
        if (retrievedName) {
          this.audio.playChestOpen();
          this.vfx.spawnHealBurst(npcTarget.position, 0xffe066, 0xffffff, 16);
          this.hud.showToast(`[${retrievedName}] 회수 완료!`, 'xp');
          this._persistState();
        }
        return;
      }
      if (npcTarget.type === 'npc') {
        this.audio.playUiClick();
        const questDef = this.questSystem.getNpcQuest(npcTarget.id);
        const questState = questDef ? this.questSystem.getQuestState(questDef.id) : null;
        this.dialogueModal.openForNpc(npcTarget, questDef, questState);
        return;
      }
    }

    const nearest = this.interactables.getNearestInteractable(this.player.position);

    // 2. Away from interactables: F opens Growth / Ascension / World Level modal anywhere!
    if (!nearest) {
      this.audio.playUiClick();
      this.statModal.open();
      return;
    }

    // 3. Near Bonfire: Light undiscovered bonfire first; if already lit, Rest & open Map/Warp screen
    if (nearest.type === 'bonfire') {
      this.activeBonfire = nearest;
      const newlyLit = this.interactables.discoverBonfire(nearest.id);
      if (newlyLit) {
        this.player.restAtBonfire(nearest.position);
        this.audio.playLevelUp();
        this.vfx.spawnHealBurst(nearest.position, 0xffbe55, 0xfff0c2, 22);
        this.hud.showToast(`화톳불 점화 완료! [${nearest.name}] 빠른 이동 해금`, 'xp');
        this.questSystem.onBonfireLit(nearest.id);
        this._persistState();
        return;
      }
      this._restAtCurrentBonfire(true);
      this._openWorldMap();
      return;
    }

    // Step 14: Near Inn Bed -> Sleep fade transition, full restore & advance to Day +1 Morning!
    if (nearest.type === 'bed') {
      this._sleepInBed(nearest);
      return;
    }

    // Step 16: Near Artifact Trial Altar -> Start Daily 2-Wave Artifact Trial!
    if (nearest.type === 'trial_altar') {
      this._startArtifactTrial();
      return;
    }

    // Step 21: Near Endless Gauntlet Obelisk -> Start Next Round!
    if (nearest.type === 'endless_obelisk') {
      this._startEndlessTrialRound();
      return;
    }

    // Near Chest: open chest
    if (nearest.type === 'chest') {
      const res = this.interactables.openChest(nearest);
      if (res.locked) {
        this.hud.showToast(res.reason || '주변 몬스터를 먼저 처치해야 열립니다!', 'warn');
        return;
      }
      if (res.ok) {
        this.audio.playChestOpen();
        const scaledXp = Math.round(res.xpReward * this.stats.rewardMultiplier);
        const lvRes = this.stats.addXp(scaledXp);
        const gainedDrops = this.stats.addDrops(res.drops);
        if (lvRes.levelsGained > 0) {
          this.player.onLevelUp(lvRes.hpDelta);
          this._syncAllEnemyScaling(false);
          this.audio.playLevelUp();
          this.hud.showToast(
            `레벨 업! Lv.${lvRes.newLevel} 달성 (+${lvRes.spGained || lvRes.levelsGained} SP)`,
            'xp'
          );
        }
        this.vfx.spawnHealBurst(nearest.position, 0xf2d179, 0xfff6cc, 16);
        this.hud.showToast(
          `${res.name} 개봉! +${scaledXp} XP${this._formatDropsText(gainedDrops)}`,
          'xp'
        );
        this._persistState();
      }
    }
  }

  _syncAllEnemyScaling(refillAll = false) {
    for (const enemy of this.enemies) {
      if (enemy.isEndlessTrial) continue;
      enemy.applyScaling(this.stats.worldLevel, this.stats.level, refillAll);
    }
  }

  _restAtCurrentBonfire(showToast = true) {
    const pos = this.activeBonfire
      ? this.activeBonfire.position
      : new THREE.Vector3(this.initialSpawn.x, 0, this.initialSpawn.z - 5.5);
    this.player.restAtBonfire(pos);
    this.skillSystem.resetTransient();
    this.audio.playBonfireRest();

    if (showToast) {
      this.hud.showToast('화톳불 휴식 완료 — 체력 · 스태미나 회복');
    }

    this._persistState();
  }

  _onNewDay(day, reason = 'natural') {
    if (this.questSystem) {
      this.questSystem.setDay(day, true);
    }
    if (this.artifactSystem) {
      this.artifactSystem.onNewDay(day);
    }
    if (this.interactables) {
      this.interactables.resetDailyChests();
    }
    if (this.npcManager) {
      this.npcManager.refreshQuestVisuals();
    }
    if (reason === 'natural') {
      this.hud.showToast(
        `Day ${day} 새벽! 전체 의뢰 · 보물상자 · 성유물 도전(3/3)이 새로 갱신되었습니다.`,
        'xp'
      );
    }
    this._persistState();
  }

  _onRespawnCycle(slot, label) {
    if (this.dynamicSpawner) {
      this.dynamicSpawner.triggerRespawn(this.player.position, false);
    }
    // Respawn dead POI/Boss enemies whose spawn point is >40u away from player (zero jarring pop-in!)
    for (const enemy of this.enemies) {
      if (enemy.dynamicZoneId || enemy.isTrialEnemy || enemy.isEndlessTrial || !enemy.dead) continue;
      const dist = Math.hypot(this.player.position.x - enemy.spawnX, this.player.position.z - enemy.spawnZ);
      if (dist > 40) {
        enemy.resetForBonfire(this.stats.worldLevel, this.stats.level);
      }
    }
    this.hud.showToast(`들판 몬스터 리스폰! [${label}]`, 'dodge');
  }

  _startEndlessTrialRound() {
    if (this.activeTrial) {
      this.hud.showToast('일일 성유물 도전이 진행 중입니다! 먼저 완료하세요.', 'warn');
      return;
    }
    if (this.endlessTrial.active) {
      this.hud.showToast(`이미 무한 시련 R${this.endlessTrial.currentRound} 진행 중입니다!`, 'warn');
      return;
    }

    // Position player cleanly inside the eastern colosseum entrance facing arena center
    const startX = ENDLESS_ARENA_CENTER.x + 18;
    const startZ = ENDLESS_ARENA_CENTER.z;
    this.player.position.set(startX, this.terrain.getGroundHeight(startX, startZ), startZ);
    this.player.yaw = -Math.PI / 2;
    this.cameraController.initialized = false;

    this.endlessTrial.startNextRound();
  }

  _startArtifactTrial() {
    if (this.activeTrial) {
      this.hud.showToast('이미 성유물 도전이 진행 중입니다!', 'warn');
      return;
    }
    if (!this.artifactSystem.canStartTrial()) {
      this.hud.showToast('오늘 성유물 도전 횟수(3/3)를 모두 사용했습니다. 여관 침대에서 자면 충전됩니다!', 'warn');
      return;
    }
    this.artifactSystem.consumeTrialAttempt();
    this.audio.playLevelUp();

    const arenaX = -48;
    const arenaZ = 336;
    const playerStartX = -36;
    const playerStartZ = 336;

    this.player.position.set(playerStartX, this.terrain.getGroundHeight(playerStartX, playerStartZ), playerStartZ);
    this.player.yaw = -Math.PI / 2;
    this.player.hp = Math.min(this.stats.maxHp, Math.max(this.player.hp, Math.round(this.stats.maxHp * 0.85)));
    this.cameraController.initialized = false;

    this.activeTrial = {
      wave: 1,
      totalWaves: 2,
      arenaX,
      arenaZ,
      enemies: [],
    };
    this._spawnTrialWave(1);
    this.vfx.spawnShockwaveRing(arenaX, arenaZ, 12, 0xc78aff, 0.7);
    this.hud.showZoneBanner('성유물 도전 · Wave 1 / 2', `잔여 횟수 ${this.artifactSystem.dailyTrialsRemaining}/3`);
    this.hud.showToast('성유물 도전 시작! 2웨이브 정예를 처치해 성유물을 획득하세요!', 'xp');
    this._persistState();
  }

  _spawnTrialWave(waveNum) {
    if (!this.activeTrial) return;
    const { arenaX, arenaZ } = this.activeTrial;
    const deps = {
      scene: this.worldRoot,
      terrain: this.terrain,
      collision: this.collision,
      vfx: this.vfx,
      camera: this.camera,
      cameraController: this.cameraController,
      worldLevel: this.stats.worldLevel,
      playerLevel: this.stats.level,
    };

    const waveDefs =
      waveNum === 1
        ? [
            { archetype: 'raider', x: arenaX - 2, z: arenaZ - 4, level: 2, zoneLevelOffset: 1 },
            { archetype: 'raider', x: arenaX - 2, z: arenaZ + 4, level: 2, zoneLevelOffset: 1 },
            { archetype: 'feral_hound', x: arenaX + 3, z: arenaZ, level: 2, zoneLevelOffset: 1 },
          ]
        : [
            { archetype: 'ruin_construct', x: arenaX - 3, z: arenaZ, level: 4, zoneLevelOffset: 2 },
            { archetype: 'shield_raider', x: arenaX + 2, z: arenaZ - 4.5, level: 3, zoneLevelOffset: 1 },
            { archetype: 'shaman', x: arenaX + 2, z: arenaZ + 4.5, level: 3, zoneLevelOffset: 1 },
          ];

    const spawned = [];
    for (let i = 0; i < waveDefs.length; i++) {
      const def = waveDefs[i];
      const factory = ENEMY_FACTORIES[def.archetype];
      if (!factory) continue;
      const enemy = factory(
        {
          ...def,
          yaw: Math.PI / 2,
          uid: `trial:w${waveNum}:${Date.now()}:${i}`,
          encounterId: 'artifact_trial',
          leashRadius: 42,
        },
        deps
      );
      enemy.isTrialEnemy = true;
      enemy.state = 'CHASE';
      enemy.root.visible = true;
      spawned.push(enemy);
      this.enemies.push(enemy);
    }
    this.activeTrial.wave = waveNum;
    this.activeTrial.enemies = spawned;
  }

  _cleanupActiveTrial() {
    if (!this.activeTrial) return;
    for (const enemy of this.activeTrial.enemies) {
      enemy.dispose();
      const idx = this.enemies.indexOf(enemy);
      if (idx >= 0) this.enemies.splice(idx, 1);
    }
    this.activeTrial = null;
  }

  _completeArtifactTrial() {
    this._cleanupActiveTrial();
    this.audio.playLevelUp();

    const wl = this.stats.worldLevel;
    const art1 = this.artifactSystem.generateArtifact(wl);
    const art2 = this.artifactSystem.generateArtifact(wl);
    const r1 = ARTIFACT_RARITIES[art1.rarity].label;
    const r2 = ARTIFACT_RARITIES[art2.rarity].label;

    const scaledXp = Math.round(220 * this.stats.rewardMultiplier);
    const lvRes = this.stats.addXp(scaledXp);
    const trialDrops = { turbidCrystal: 6, raiderMark: 4, enhanceStone: 8 };
    if (wl >= 1) trialDrops.giantCore = 1;
    if (Math.random() < 0.4) trialDrops.protectionScroll = 1;
    const gainedDrops = this.stats.addDrops(trialDrops);

    if (lvRes.levelsGained > 0) {
      this.player.onLevelUp(lvRes.hpDelta);
      this._syncAllEnemyScaling(false);
    }

    this.vfx.spawnHealBurst(this.player.position, 0xc78aff, 0xffe48a, 28);
    this.hud.showZoneBanner('성유물 도전 클리어!', `[${r1}] ${this.artifactSystem.getDisplayName(art1)} 등 2종 획득`);
    this.hud.showToast(
      `성유물 획득: [${r1}] ${this.artifactSystem.getDisplayName(art1)}, [${r2}] ${this.artifactSystem.getDisplayName(art2)} · +${scaledXp} XP${this._formatDropsText(gainedDrops)}`,
      'xp'
    );
    this._persistState();
  }

  _sleepInBed(bed) {
    if (this.isSleeping || this.player.dead) return;
    this.isSleeping = true;
    this.audio.playBonfireRest();
    const nextDay = this.dayNight.day + 1;
    this.hud.setSleepOverlay(
      true,
      `Day ${nextDay} 아침을 맞이하는 중...`,
      '여관 침대에서 편안히 쉬어 체력과 스태미나를 모두 회복합니다'
    );

    setTimeout(() => {
      this.player.restAtBonfire(bed.position);
      this.skillSystem.resetTransient();
      for (const enemy of this.enemies) {
        if (!enemy.dynamicZoneId && !enemy.isTrialEnemy && !enemy.isEndlessTrial) {
          enemy.resetForBonfire(this.stats.worldLevel, this.stats.level);
        }
      }
      if (this.dynamicSpawner) {
        this.dynamicSpawner.triggerRespawn(this.player.position, true);
      }
      const newDay = this.dayNight.sleepToNextMorning();
      this.vfx.spawnHealBurst(this.player.position, 0xffe49e, 0xffffff, 22);
      this._persistState();

      setTimeout(() => {
        this.hud.setSleepOverlay(false);
        this.isSleeping = false;
        this.hud.showZoneBanner(`Day ${newDay} · 아침`, '중부 강변 마을');
        this.hud.showToast(
          `Day ${newDay} 아침! 전체 의뢰 · 보물상자 · 몬스터 · 성유물 도전(3/3) 갱신`,
          'xp'
        );
      }, 420);
    }, 450);
  }

  _resetProgress() {
    this.saveSystem.clear();
    this.stats.resetAll();
    this.skillSystem.resetTransient();
    this.skillSystem.energy = 0;
    this.interactables.openedChests.clear();
    this.interactables.defeatedBosses.clear();
    this.interactables.clearedEncounters.clear();
    this.interactables.discoveredBonfires.clear();
    if (this.dayNight) this.dayNight.reset();
    if (this.artifactSystem) this.artifactSystem.resetAll();
    this._cleanupActiveTrial();
    if (this.endlessTrial) this.endlessTrial.resetAll();
    if (this.questSystem) this.questSystem.resetAll();
    if (this.npcManager) this.npcManager.refreshQuestVisuals();
    for (const poi of this.macro.pois || []) {
      if (poi.bonfire?.discoveredByDefault) {
        this.interactables.discoveredBonfires.add(poi.bonfire.id);
      }
    }

    this._snapFloatingOrigin(this.initialSpawn.x, this.initialSpawn.z);
    this.regionManager.reloadAllAround(this.initialSpawn.x, this.initialSpawn.z);
    this.player.respawnAt(this.initialSpawn.x, this.initialSpawn.z);
    this.player.setSpawnPoint(this.initialSpawn.x, this.initialSpawn.z);
    if (this.dynamicSpawner) this.dynamicSpawner.resetAll(this.player.position);
    this.cameraController.initialized = false;
    this.hud.showToast('저장 데이터가 초기화되었습니다.');
  }

  _findInitialBonfire() {
    for (const poi of this.macro.pois || []) {
      if (poi.bonfire?.discoveredByDefault) return poi.bonfire;
    }
    for (const poi of this.macro.pois || []) {
      if (poi.bonfire) return poi.bonfire;
    }
    return null;
  }

  _persistState() {
    this.saveSystem.save({
      stats: this.stats.serialize(),
      artifacts: this.artifactSystem ? this.artifactSystem.serialize() : null,
      cameraSettings: this.cameraController.getInvertSettings(),
      questData: this.questSystem ? this.questSystem.serialize() : null,
      dayNight: this.dayNight ? this.dayNight.serialize() : null,
      endlessTrial: this.endlessTrial ? this.endlessTrial.serialize() : null,
      ...this.interactables.serializeState(),
    });
  }

  _onEnemyHit(enemy, killed, src = 'normal', damage = 0, dmgInfo = null) {
    if (this.floatingText && damage > 0) {
      let kind = 'normal';
      let label = String(damage);
      if (dmgInfo?.guarded) {
        kind = 'guarded';
        label = `GUARD ${damage}`;
      } else if (src === 'ultimate') {
        kind = 'ultimate';
        label = `${damage}!`;
      } else if (src === 'skill' || src === 'construct') {
        kind = 'skill';
      } else if (this.skillSystem.isCrimsonActive()) {
        kind = 'crimson';
      } else if (this.skillSystem.isEnchanted()) {
        kind = 'enchant';
      }
      this.floatingText.spawn(
        enemy.position.x,
        enemy.position.y + enemy.hitHeight + 0.68,
        enemy.position.z,
        label,
        kind
      );
      if (dmgInfo?.guardBroken) {
        this.floatingText.spawn(
          enemy.position.x,
          enemy.position.y + enemy.hitHeight + 1.18,
          enemy.position.z,
          'GUARD BREAK!',
          'guard_break'
        );
        this.hud.showToast(`${enemy.name} 가드 브레이크! (2초 경직)`, 'xp');
      }
    }

    if (!killed) return;
    this.audio.playKill(enemy.isBoss);
    this.stats.recordKill();
    this.skillSystem.addEnergy(SKILL_ENERGY_CONFIG.ON_KILL);

    const lvRes = this.stats.addXp(enemy.xpReward);
    const dropPayload = { ...(enemy.drops || {}) };
    // Step 19: Dedicated Artifact Enhance Stone (마력 연마석) drop on every monster kill!
    dropPayload.enhanceStone =
      (dropPayload.enhanceStone || 0) +
      (enemy.isBoss ? 8 : enemy.archetype === 'ruin_construct' ? 3 : 1);
    // Step 16: Boss & Ruin Construct chance to drop Protection Scroll
    if (enemy.isBoss && Math.random() < 0.45) {
      dropPayload.protectionScroll = (dropPayload.protectionScroll || 0) + 1;
    } else if (enemy.archetype === 'ruin_construct' && Math.random() < 0.2) {
      dropPayload.protectionScroll = (dropPayload.protectionScroll || 0) + 1;
    }
    const gainedDrops = this.stats.addDrops(dropPayload);
    const dropStr = this._formatDropsText(gainedDrops);

    if (this.dynamicSpawner) {
      this.dynamicSpawner.onEnemyKilled(enemy);
    }

    // Step 16: Progress Active 2-Wave Artifact Trial!
    if (enemy.isTrialEnemy && this.activeTrial) {
      const remaining = this.activeTrial.enemies.filter((e) => !e.dead);
      if (remaining.length === 0) {
        if (this.activeTrial.wave < this.activeTrial.totalWaves) {
          for (const oldE of this.activeTrial.enemies) {
            oldE.dispose();
            const idx = this.enemies.indexOf(oldE);
            if (idx >= 0) this.enemies.splice(idx, 1);
          }
          this._spawnTrialWave(this.activeTrial.wave + 1);
          this.audio.playLevelUp();
          this.hud.showZoneBanner('성유물 도전 · Wave 2 / 2', '유적 정예 출현!');
          this.hud.showToast('Wave 1 돌파! Wave 2 유적 정예가 출현했습니다!', 'warn');
        } else {
          this._completeArtifactTrial();
        }
      }
    }

    // Step 21: Progress Active Endless Gauntlet Round!
    if (enemy.isEndlessTrial && this.endlessTrial) {
      this.endlessTrial.onEnemyKilled(enemy);
      if (lvRes.levelsGained > 0) {
        this.player.onLevelUp(lvRes.hpDelta);
        this._syncAllEnemyScaling(false);
        this.audio.playLevelUp();
        this.hud.showToast(
          `캐릭터 자동 레벨 업! Lv.${lvRes.newLevel} (HP ${this.stats.maxHp} · ATK ${this.stats.baseAtk} · +${lvRes.spGained || lvRes.levelsGained} SP)`,
          'xp'
        );
      }
      this._persistState();
      return;
    }

    if (enemy.isBoss) {
      const isFirstClear = !this.interactables.defeatedBosses.has(enemy.encounterId);
      this.interactables.markBossDefeated(enemy.encounterId);
      const bossSp = isFirstClear ? this.stats.addSkillPoints(SP_CONFIG.ON_FIRST_BOSS_KILL) : 0;
      const spBonusStr = bossSp > 0 ? ` · 최초 토벌 +${bossSp} SP!` : '';
      this.hud.showToast(
        `보스 [Lv.${enemy.level} ${enemy.name}] 격파! +${enemy.xpReward} XP${spBonusStr}${dropStr}`,
        'xp'
      );
      this.hud.showZoneBanner('승리', `${enemy.name} 토벌`);
    } else {
      this.hud.showToast(`Lv.${enemy.level} ${enemy.name} 처치 +${enemy.xpReward} XP${dropStr}`, 'xp');
      if (enemy.encounterId) {
        const anyLeft = this.enemies.some((e) => !e.dead && e.encounterId === enemy.encounterId);
        if (!anyLeft) {
          const unlocked = this.interactables.markEncounterCleared(enemy.encounterId);
          if (unlocked) {
            this.audio.playLevelUp();
            this.vfx.spawnHealBurst(unlocked.position, 0xf2d179, 0xfff6cc, 16);
            this.hud.showToast(`군락 토벌 완료! [${unlocked.name}] 잠금 해제!`, 'xp');
          }
        }
      }
    }

    if (lvRes.levelsGained > 0) {
      this.player.onLevelUp(lvRes.hpDelta);
      this._syncAllEnemyScaling(false);
      this.audio.playLevelUp();
      this.hud.showToast(
        `캐릭터 자동 레벨 업! Lv.${lvRes.newLevel} (HP ${this.stats.maxHp} · ATK ${this.stats.baseAtk} · +${lvRes.spGained || lvRes.levelsGained} SP)`,
        'xp'
      );
    }

    if (this.questSystem) {
      this.questSystem.onEnemyKilled(enemy);
    }

    this._persistState();
  }

  _onPlayerHitResult(result) {
    if (result === 'dodged') {
      this.audio.playPerfectDodge();
      if (this.floatingText) {
        this.floatingText.spawn(
          this.player.position.x,
          this.player.position.y + 2.25,
          this.player.position.z,
          'DODGE!',
          'dodge'
        );
      }
      this.hud.showToast('완벽 회피!', 'dodge');
    } else if (result === 'hit') {
      this.audio.playPlayerHurt();
      if (this.floatingText && this.player.lastDamageTaken > 0) {
        this.floatingText.spawn(
          this.player.position.x,
          this.player.position.y + 2.15,
          this.player.position.z,
          `-${this.player.lastDamageTaken}`,
          'player_hurt'
        );
      }
    } else if (result === 'killed') {
      this.audio.playPlayerHurt();
      if (this.floatingText && this.player.lastDamageTaken > 0) {
        this.floatingText.spawn(
          this.player.position.x,
          this.player.position.y + 2.15,
          this.player.position.z,
          `-${this.player.lastDamageTaken}`,
          'player_hurt'
        );
      }
      this.deathRespawnTimer = 2.4;
      this._cleanupActiveTrial();
      if (this.endlessTrial && this.endlessTrial.active) {
        this.endlessTrial.failRun('death');
      }
      this.hud.setDeathVisible(true);
    }
  }

  _animate() {
    requestAnimationFrame(() => this._animate());

    const rawDt = this.clock.getDelta();
    const dt = Math.min(0.05, rawDt);
    this.elapsedTime += dt;

    const frozen = this.vfx.consumeHitstop(dt);

    if (!frozen && !this._isAnyModalOpen() && !this.isSleeping) {
      if (this.player.dead) {
        this.deathRespawnTimer -= dt;
        this.player.update(dt, this.input, this.enemies);
        if (this.deathRespawnTimer <= 0) {
          this.hud.setDeathVisible(false);
          this._snapFloatingOrigin(this.player.spawnPoint.x, this.player.spawnPoint.z);
          this.regionManager.updateStreaming(this.player.spawnPoint.x, this.player.spawnPoint.z, true);
          this.player.respawnAt(this.player.spawnPoint.x, this.player.spawnPoint.z);
          this._restAtCurrentBonfire(false);
          this.hud.showToast('화톳불에서 부활했습니다.');
        }
      } else {
        if (this.mobileControls) this.mobileControls.update(dt);
        this.player.update(dt, this.input, this.enemies, (enemy, killed, src, dmg, info) =>
          this._onEnemyHit(enemy, killed, src, dmg, info)
        );
        this.skillSystem.update(
          dt,
          this.elapsedTime,
          this.player,
          this.enemies,
          (enemy, killed, src, dmg, info) => this._onEnemyHit(enemy, killed, src, dmg, info)
        );
        for (const enemy of this.enemies) {
          enemy.update(dt, this.player, (res) => this._onPlayerHitResult(res));
        }
        if (this.endlessTrial) {
          this.endlessTrial.update(dt, this.player.position);
        }
      }
    }

    // Floating Origin, Chunked Streaming, Proximity Dynamic Spawner & Distant Vista Projection
    this._updateFloatingOrigin();
    this.regionManager.updateStreaming(this.player.position.x, this.player.position.z);
    if (this.dynamicSpawner) this.dynamicSpawner.update(dt, this.player.position);
    this.regionManager.updateVistaProxies(this.player.position.x, this.player.position.z);

    // Update VFX, props, interactables, NPCs, subtle water shimmer & spatial BGM crossfade
    this.vfx.update(dt);
    if (this.textures) this.textures.updateWaterScroll(dt);
    this.interactables.update(this.elapsedTime, dt);
    if (this.npcManager) this.npcManager.update(this.elapsedTime, dt, this.player.position);
    this.regionManager.updateAnimatedProps(this.elapsedTime, dt);

    const zoneInfo = this.regionManager.getZoneAt(this.player.position.x, this.player.position.z);
    const activeEndlessBoss = this.endlessTrial ? this.endlessTrial.getActiveBossTarget() : null;
    const activeBoss = activeEndlessBoss || this.enemies.find((e) => e.isBoss && e.isEngaged());

    // Dynamic Boss Battle BGM overrides zone BGM smoothly!
    const desiredBgm = activeBoss || this.endlessTrial?.active ? 'boss' : zoneInfo?.zone?.bgm || 'meadow';
    this.audio.setTargetTrack(desiredBgm);
    this.audio.update(dt);
    const bgmText = `♪ ${this.audio.getCurrentTrackLabel()}`;
    if (this.bgmStatusEl && bgmText !== this.lastBgmText) {
      this.lastBgmText = bgmText;
      this.bgmStatusEl.textContent = bgmText;
    }

    // Step 14: Continuous Day/Night Cycle update
    if (!this._isAnyModalOpen() && !this.isSleeping) {
      this.dayNight.update(dt);
    }

    // Directional shadow frustum tracks player & moving sun/moon cleanly in quantized 2u steps (+/-75u)
    const rx = Math.round((this.player.position.x - this.renderOrigin.x) * 0.5) * 2;
    const ry = Math.round(this.player.position.y * 0.5) * 2;
    const rz = Math.round((this.player.position.z - this.renderOrigin.z) * 0.5) * 2;
    this.sunLight.position.set(
      rx + this.dayNight.sunOffset.x,
      ry + this.dayNight.sunOffset.y,
      rz + this.dayNight.sunOffset.z
    );
    this.sunLight.target.position.set(rx, ry, rz);

    this.cameraController.update(dt, this.player.position);
    this.skyDome.position.copy(this.camera.position);
    this.skylineRing.position.set(
      this.camera.position.x,
      -10 + this.camera.position.y * 0.22,
      this.camera.position.z
    );

    // Throttled HUD, World-Projected Overhead HP/ST, Quest Tracker & Floating Combat Numbers
    const trackedQuest = this.questSystem ? this.questSystem.getTrackedDisplay() : null;
    this.hud.updatePlayer(this.player, this.stats, this.skillSystem, dt, this.mobileControls);
    this.hud.updateDayNight(
      this.dayNight.getPhaseInfo(),
      this.questSystem ? this.questSystem.getDailySummary() : null
    );
    this.hud.updateQuestTracker(trackedQuest);
    this.hud.updateOverheadPosition(this.player, this.camera, this.renderOrigin, this._isAnyModalOpen());
    this.floatingText.update(dt, this.camera, this.renderOrigin);
    this.hud.updateZone(zoneInfo, dt);
    this.hud.updateCompass(
      this.cameraController.getForwardXZ(),
      this.player.position,
      this.poiMarkers,
      dt,
      trackedQuest
    );

    const npcTarget = this.npcManager ? this.npcManager.getNearestTarget(this.player.position) : null;
    const nearest = npcTarget ? null : this.interactables.getNearestInteractable(this.player.position);
    const endlessPreview = this.endlessTrial ? this.endlessTrial.getPreviewInfo() : null;
    const promptText =
      this._isAnyModalOpen() || this.player.dead
        ? null
        : npcTarget
          ? this.npcManager.getPromptText(npcTarget)
          : this.interactables.getPromptText(nearest, {
              trialActive: Boolean(this.activeTrial),
              trialsRemaining: this.artifactSystem?.dailyTrialsRemaining ?? 0,
              endlessActive: endlessPreview?.active ?? false,
              endlessRound: endlessPreview?.currentRound ?? 1,
              endlessNextRound: endlessPreview?.currentRound ?? 1,
              endlessBestRound: endlessPreview?.bestRound ?? 0,
              endlessNextModeLabel: endlessPreview?.nextModeLabel ?? '승리하기',
            });
    this.hud.updateInteractPrompt(promptText);
    if (this.mobileControls) this.mobileControls.syncInteractPrompt(promptText);

    this.hud.updateEndlessBar(this.endlessTrial ? this.endlessTrial.getHudState() : null);
    this.hud.updateBossBar(activeBoss || null);

    this.debugOverlay.update(rawDt || 0.016, {
      playerPos: this.player.position,
      terrain: this.terrain,
      zoneInfo,
      cameraController: this.cameraController,
      enemies: this.enemies,
      stats: this.stats,
      skillSystem: this.skillSystem,
      renderOrigin: this.renderOrigin,
      activeChunkCount: this.regionManager.activeChunks.size,
      bgmLabel: this.audio.getCurrentTrackLabel(),
      renderer: this.renderer,
      dayNight: this.dayNight,
      dynamicSpawner: this.dynamicSpawner,
    });

    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new GameApp();
});
