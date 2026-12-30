import { SKILL_ENERGY_CONFIG } from '../config/constants.js';
import { SKILL_META } from '../gameplay/stats.js';

const HOTKEY_SLOTS = ['1', '2', 'E', 'Q'];
const SHORT_SKILL_LABELS = {
  flash: '섬광',
  water: '청수',
  crimson: '심홍',
  judgment: '심판',
};

/**
 * Unified Mobile Touch Controls + Quick Utility Toolbar:
 * - Left analog virtual joystick (multi-touch pointerId tracked, 360-deg analog vector)
 * - Right Genshin-style action cluster (Attack, Dodge, Jump, Skills 1/2/E, Ultimate Q, Floating Interact)
 * - Top-right quick utility buttons (Map, Growth, Zoom +/-, Fullscreen, BGM, Touch Pad toggle)
 * - Auto-enables on touch/coarse-pointer or compact viewports, toggleable anytime on desktop.
 */
export class MobileControls {
  constructor(input, callbacks) {
    this.input = input;
    this.callbacks = callbacks || {};

    this.touchMode = false;
    this.topHudCollapsed = false;
    this.joystickPointerId = null;
    this.joystickOriginX = 0;
    this.joystickOriginY = 0;
    this.joystickMaxRadius = 52;
    this.attackHeld = false;
    this.attackRepeatTimer = 0;

    // Elements: Joystick
    this.joystickZone = document.getElementById('mobile-joystick-zone');
    this.joystickBase = document.getElementById('joystick-base');
    this.joystickKnob = document.getElementById('joystick-knob');

    // Elements: Action buttons
    this.attackBtn = document.getElementById('btn-attack');
    this.dodgeBtn = document.getElementById('btn-dodge');
    this.jumpBtn = document.getElementById('btn-jump');
    this.interactFloatBtn = document.getElementById('btn-interact-float');
    this.interactFloatLabel = document.getElementById('btn-interact-float-label');
    this.desktopInteractPrompt = document.getElementById('interact-prompt');

    // Elements: Top-right utility toolbar
    this.mapBtn = document.getElementById('btn-map');
    this.growthBtn = document.getElementById('btn-growth');
    this.zoomInBtn = document.getElementById('btn-zoom-in');
    this.zoomOutBtn = document.getElementById('btn-zoom-out');
    this.fullscreenBtn = document.getElementById('btn-fullscreen');
    this.bgmBtn = document.getElementById('btn-bgm');
    this.camSettingsBtn = document.getElementById('btn-camera-settings');
    this.camPopover = document.getElementById('camera-settings-popover');
    this.camPopCloseBtn = document.getElementById('cam-pop-close');
    this.optMouseInvX = document.getElementById('opt-mouse-inv-x');
    this.optMouseInvY = document.getElementById('opt-mouse-inv-y');
    this.optTouchInvX = document.getElementById('opt-touch-inv-x');
    this.optTouchInvY = document.getElementById('opt-touch-inv-y');
    this.touchToggleBtn = document.getElementById('btn-touch-toggle');
    this.hudCollapseBtn = document.getElementById('btn-hud-collapse');
    this.hudExpandBtn = document.getElementById('btn-hud-expand');
    this.miniMapBtn = document.getElementById('btn-mini-map');
    this.miniGrowthBtn = document.getElementById('btn-mini-growth');
    this.statusPill = document.getElementById('player-status-pill');

    // Mobile arc skill buttons keyed by hotkey [1, 2, E, Q]
    this.mobileSkillBtns = {};
    for (const hk of HOTKEY_SLOTS) {
      this.mobileSkillBtns[hk] = {
        btn: document.getElementById(`m-slot-key-${hk}`),
        glyph: document.getElementById(`m-slot-key-${hk}-glyph`),
        name: document.getElementById(`m-slot-key-${hk}-name`),
        cdOverlay: document.getElementById(`m-slot-key-${hk}-cd`),
        cdText: document.getElementById(`m-slot-key-${hk}-cd-text`),
      };
    }
    this.mobileUltFill = document.getElementById('m-ult-energy-fill');
    this.mobileUltText = document.getElementById('m-ult-energy-text');

    this._bindJoystick();
    this._bindActionButtons();
    this._bindToolbarButtons();
    this._bindFullscreenSync();

    // Auto-detect touch/mobile viewport on startup & restore top HUD collapse preference
    const prefersTouch = this._detectTouchEnvironment();
    this.setTouchMode(prefersTouch, false);
    try {
      const savedCollapse = localStorage.getItem('openworld_top_hud_collapsed') === '1';
      this.setTopHudCollapsed(savedCollapse, false);
    } catch {
      this.setTopHudCollapsed(false, false);
    }
  }

  setTopHudCollapsed(collapsed, notify = true) {
    this.topHudCollapsed = Boolean(collapsed);
    document.body.classList.toggle('top-hud-collapsed', this.topHudCollapsed);
    if (this.topHudCollapsed) this.closeCameraPopover();
    try {
      localStorage.setItem('openworld_top_hud_collapsed', this.topHudCollapsed ? '1' : '0');
    } catch {
      // Ignore storage error
    }
    if (notify && this.callbacks.onToast) {
      this.callbacks.onToast(
        this.topHudCollapsed ? '상단 UI를 접었습니다 (우측 상단 버튼으로 복원)' : '상단 UI를 펼쳤습니다'
      );
    }
  }

  _detectTouchEnvironment() {
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const compact = window.innerWidth <= 920;
    return Boolean(coarse || (hasTouch && compact) || compact);
  }

  setTouchMode(enabled, notify = true) {
    this.touchMode = Boolean(enabled);
    document.body.classList.toggle('touch-mode', this.touchMode);
    if (this.touchToggleBtn) {
      this.touchToggleBtn.classList.toggle('active', this.touchMode);
      this.touchToggleBtn.setAttribute('aria-pressed', String(this.touchMode));
    }
    if (!this.touchMode) {
      this.resetJoystick();
      this.attackHeld = false;
    }
    if (notify && this.callbacks.onTouchModeChange) {
      this.callbacks.onTouchModeChange(this.touchMode);
    }
  }

  resetJoystick() {
    this.joystickPointerId = null;
    this.input.analogX = 0;
    this.input.analogY = 0;
    if (this.joystickBase) {
      this.joystickBase.classList.remove('active');
      this.joystickBase.style.left = '';
      this.joystickBase.style.top = '';
    }
    if (this.joystickKnob) {
      this.joystickKnob.style.transform = 'translate(-50%, -50%)';
    }
  }

  resetTransient() {
    this.resetJoystick();
    this.attackHeld = false;
  }

  _bindJoystick() {
    if (!this.joystickZone || !this.joystickBase || !this.joystickKnob) return;

    const updateFromClient = (clientX, clientY) => {
      const dx = clientX - this.joystickOriginX;
      const dy = clientY - this.joystickOriginY;
      const dist = Math.hypot(dx, dy);
      const maxR = this.joystickMaxRadius;
      const clamped = Math.min(dist, maxR);
      const angle = Math.atan2(dy, dx);
      const kx = Math.cos(angle) * clamped;
      const ky = Math.sin(angle) * clamped;

      this.joystickKnob.style.transform = `translate(calc(-50% + ${kx.toFixed(1)}px), calc(-50% + ${ky.toFixed(1)}px))`;

      const normMag = clamped / maxR;
      if (normMag < 0.12) {
        this.input.analogX = 0;
        this.input.analogY = 0;
      } else {
        const scaled = (normMag - 0.12) / 0.88;
        this.input.analogX = Math.cos(angle) * scaled;
        // Screen Y down is backward (-1), up is forward (+1)
        this.input.analogY = -Math.sin(angle) * scaled;
      }
    };

    this.joystickZone.addEventListener('pointerdown', (e) => {
      if (this.joystickPointerId !== null) return;
      e.preventDefault();
      e.stopPropagation();
      if (this.callbacks.onUserGesture) this.callbacks.onUserGesture();

      this.joystickPointerId = e.pointerId;
      const rect = this.joystickZone.getBoundingClientRect();
      // Place floating base cleanly where thumb touched, clamped inside zone
      const pad = 54;
      const relX = Math.max(pad, Math.min(rect.width - pad, e.clientX - rect.left));
      const relY = Math.max(pad, Math.min(rect.height - pad, e.clientY - rect.top));
      this.joystickOriginX = rect.left + relX;
      this.joystickOriginY = rect.top + relY;

      this.joystickBase.style.left = `${relX}px`;
      this.joystickBase.style.top = `${relY}px`;
      this.joystickBase.classList.add('active');

      if (this.joystickZone.setPointerCapture) {
        try {
          this.joystickZone.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic pointer capture rejection
        }
      }
      updateFromClient(e.clientX, e.clientY);
    });

    this.joystickZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joystickPointerId) return;
      e.preventDefault();
      updateFromClient(e.clientX, e.clientY);
    });

    const endStick = (e) => {
      if (e.pointerId !== this.joystickPointerId) return;
      e.preventDefault();
      this.resetJoystick();
    };
    this.joystickZone.addEventListener('pointerup', endStick);
    this.joystickZone.addEventListener('pointercancel', endStick);
    window.addEventListener('blur', () => this.resetTransient());
  }

  _bindInstantButton(el, onPress, onRelease = null) {
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.callbacks.onUserGesture) this.callbacks.onUserGesture();
      el.classList.add('pressed');
      if (onPress) onPress(e);
    });
    const clear = (e) => {
      el.classList.remove('pressed');
      if (onRelease) onRelease(e);
    };
    el.addEventListener('pointerup', clear);
    el.addEventListener('pointercancel', clear);
    el.addEventListener('pointerleave', clear);
  }

  _bindActionButtons() {
    // Primary Attack button (tap or hold for steady combo attacks)
    this._bindInstantButton(
      this.attackBtn,
      () => {
        this.attackHeld = true;
        this.attackRepeatTimer = 0.22;
        if (this.callbacks.onAttack) this.callbacks.onAttack();
      },
      () => {
        this.attackHeld = false;
      }
    );

    this._bindInstantButton(this.dodgeBtn, () => {
      if (this.callbacks.onDodge) this.callbacks.onDodge();
    });

    this._bindInstantButton(this.jumpBtn, () => {
      if (this.callbacks.onJump) this.callbacks.onJump();
    });

    // Floating interact button (mobile) + clickable prompt (desktop/mobile)
    this._bindInstantButton(this.interactFloatBtn, () => {
      if (this.callbacks.onInteract) this.callbacks.onInteract();
    });
    if (this.desktopInteractPrompt) {
      this.desktopInteractPrompt.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.callbacks.onUserGesture) this.callbacks.onUserGesture();
        if (this.callbacks.onInteract) this.callbacks.onInteract();
      });
    }

    // Mobile arc skill buttons [1, 2, E, Q]
    for (const hk of HOTKEY_SLOTS) {
      this._bindInstantButton(this.mobileSkillBtns[hk].btn, () => {
        if (this.callbacks.onCastHotkey) this.callbacks.onCastHotkey(hk);
      });

      // Also allow clicking/tapping desktop skill bar slots directly!
      const desktopSlot = document.getElementById(`slot-key-${hk}`);
      if (desktopSlot) {
        desktopSlot.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (this.callbacks.onUserGesture) this.callbacks.onUserGesture();
          if (this.callbacks.onCastHotkey) this.callbacks.onCastHotkey(hk);
        });
      }
    }
  }

  _bindToolbarButtons() {
    const bindClick = (el, handler) => {
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
      });
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.callbacks.onUserGesture) this.callbacks.onUserGesture();
        if (handler) handler();
      });
    };

    bindClick(this.mapBtn, () => this.callbacks.onOpenMap && this.callbacks.onOpenMap());
    bindClick(this.growthBtn, () => this.callbacks.onOpenGrowth && this.callbacks.onOpenGrowth());
    bindClick(this.zoomInBtn, () => this.callbacks.onZoom && this.callbacks.onZoom(-1.4));
    bindClick(this.zoomOutBtn, () => this.callbacks.onZoom && this.callbacks.onZoom(1.4));
    bindClick(this.fullscreenBtn, () => this.toggleFullscreen());
    bindClick(this.bgmBtn, () => this.callbacks.onToggleBgm && this.callbacks.onToggleBgm());
    bindClick(this.camSettingsBtn, () => this.toggleCameraPopover());
    bindClick(this.camPopCloseBtn, () => this.closeCameraPopover());
    bindClick(this.touchToggleBtn, () => this.setTouchMode(!this.touchMode, true));
    bindClick(this.hudCollapseBtn, () => this.setTopHudCollapsed(true, true));
    bindClick(this.hudExpandBtn, () => this.setTopHudCollapsed(false, true));
    bindClick(this.miniMapBtn, () => this.callbacks.onOpenMap && this.callbacks.onOpenMap());
    bindClick(this.miniGrowthBtn, () => this.callbacks.onOpenGrowth && this.callbacks.onOpenGrowth());
    bindClick(this.statusPill, () => this.callbacks.onOpenGrowth && this.callbacks.onOpenGrowth());

    if (this.camPopover) {
      this.camPopover.addEventListener('pointerdown', (e) => e.stopPropagation());
      this.camPopover.addEventListener('mousedown', (e) => e.stopPropagation());
    }

    const bindInvert = (checkbox, key) => {
      if (!checkbox) return;
      checkbox.addEventListener('change', () => {
        if (this.callbacks.onCameraInvertChange) {
          this.callbacks.onCameraInvertChange(key, checkbox.checked);
        }
      });
    };
    bindInvert(this.optMouseInvX, 'mouseInvertX');
    bindInvert(this.optMouseInvY, 'mouseInvertY');
    bindInvert(this.optTouchInvX, 'touchInvertX');
    bindInvert(this.optTouchInvY, 'touchInvertY');
  }

  syncCameraInvertSettings(cfg) {
    if (!cfg) return;
    if (this.optMouseInvX) this.optMouseInvX.checked = Boolean(cfg.mouseInvertX);
    if (this.optMouseInvY) this.optMouseInvY.checked = Boolean(cfg.mouseInvertY);
    if (this.optTouchInvX) this.optTouchInvX.checked = Boolean(cfg.touchInvertX);
    if (this.optTouchInvY) this.optTouchInvY.checked = Boolean(cfg.touchInvertY);
  }

  toggleCameraPopover() {
    if (!this.camPopover) return;
    const willOpen = this.camPopover.classList.contains('hidden');
    this.camPopover.classList.toggle('hidden', !willOpen);
    if (this.camSettingsBtn) this.camSettingsBtn.classList.toggle('active', willOpen);
    if (willOpen && this.callbacks.onCameraPopoverToggle) {
      this.callbacks.onCameraPopoverToggle(true);
    }
  }

  closeCameraPopover() {
    if (!this.camPopover) return;
    this.camPopover.classList.add('hidden');
    if (this.camSettingsBtn) this.camSettingsBtn.classList.remove('active');
  }

  _bindFullscreenSync() {
    const syncFs = () => {
      const active = Boolean(
        document.fullscreenElement ||
          document.webkitFullscreenElement ||
          document.mozFullScreenElement
      );
      if (this.fullscreenBtn) {
        this.fullscreenBtn.classList.toggle('active', active);
        const label = this.fullscreenBtn.querySelector('.util-label');
        if (label) label.textContent = active ? '축소' : '전체';
      }
    };
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    syncFs();
  }

  async toggleFullscreen() {
    const doc = document;
    const root = document.documentElement;
    const isFs = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);

    try {
      if (!isFs) {
        const req = root.requestFullscreen || root.webkitRequestFullscreen;
        if (!req) {
          if (this.callbacks.onToast) {
            this.callbacks.onToast('이 브라우저는 전체화면 API를 지원하지 않습니다.', 'warn');
          }
          return;
        }
        await req.call(root);
        // Best-effort landscape lock on mobile fullscreen
        if (this.touchMode && screen.orientation && screen.orientation.lock) {
          screen.orientation.lock('landscape').catch(() => {});
        }
      } else {
        const exit = doc.exitFullscreen || doc.webkitExitFullscreen;
        if (exit) await exit.call(doc);
      }
    } catch {
      if (this.callbacks.onToast) {
        this.callbacks.onToast('전체화면 전환이 브라우저 정책으로 제한되었습니다.', 'warn');
      }
    }
  }

  update(dt) {
    if (this.attackHeld) {
      this.attackRepeatTimer -= dt;
      if (this.attackRepeatTimer <= 0) {
        this.attackRepeatTimer = 0.24;
        if (this.callbacks.onAttack) this.callbacks.onAttack();
      }
    }
  }

  syncBgmMuted(muted) {
    if (!this.bgmBtn) return;
    this.bgmBtn.classList.toggle('muted', muted);
    const icon = this.bgmBtn.querySelector('.util-icon');
    if (icon) icon.textContent = muted ? '✕' : '♪';
  }

  syncInteractPrompt(promptText) {
    if (!this.interactFloatBtn) return;
    if (!promptText) {
      this.interactFloatBtn.classList.add('hidden');
      return;
    }
    this.interactFloatBtn.classList.remove('hidden');
    if (this.interactFloatLabel) {
      // Compact mobile label
      const short = promptText.includes('침대')
        ? '침대 수면'
        : promptText.includes('무한 시련')
          ? '무한 시련'
          : promptText.includes('도전 제단')
          ? '성유물 도전'
          : promptText.includes('점화하기')
          ? '화톳불 점화'
          : promptText.includes('화톳불')
            ? '화톳불 휴식/워프'
            : promptText.includes('상자')
              ? '상자 열기'
              : promptText.includes('회수')
                ? '아이템 회수'
                : promptText.includes('의뢰') || promptText.includes('대화')
                  ? promptText.split('—')[0].trim()
                  : promptText;
      this.interactFloatLabel.textContent = short;
    }
  }

  syncSkills(stats, skillSystem) {
    const bindings = stats.getActiveKeyBindings();
    for (const hk of HOTKEY_SLOTS) {
      const skillKey = bindings[hk];
      const meta = SKILL_META[skillKey];
      const slot = this.mobileSkillBtns[hk];
      if (!slot || !slot.btn) continue;

      if (slot.btn.dataset.skill !== skillKey) {
        slot.btn.dataset.skill = skillKey;
        if (slot.glyph) {
          slot.glyph.textContent = meta.glyph;
          slot.glyph.className = `m-skill-glyph glyph-${skillKey}`;
        }
        if (slot.name) {
          slot.name.textContent = SHORT_SKILL_LABELS[skillKey] || meta.name.split(' ')[0];
        }
      }

      const cd = skillSystem.cooldowns[skillKey];
      if (slot.cdOverlay && slot.cdText) {
        if (cd > 0.05) {
          slot.cdOverlay.classList.remove('hidden');
          slot.cdText.textContent = cd >= 10 ? Math.ceil(cd) : cd.toFixed(1);
        } else {
          slot.cdOverlay.classList.add('hidden');
        }
      }

      const isActiveBuff =
        (skillKey === 'flash' && skillSystem.enchantTimer > 0) ||
        (skillKey === 'water' && skillSystem.waterTimer > 0) ||
        (skillKey === 'crimson' && skillSystem.crimsonTimer > 0);
      slot.btn.classList.toggle('active-buff', isActiveBuff);
    }

    if (this.mobileUltFill && this.mobileUltText && this.mobileSkillBtns.Q?.btn) {
      const energy = Math.floor(skillSystem.energy);
      const ePct = Math.max(0, Math.min(100, (skillSystem.energy / SKILL_ENERGY_CONFIG.MAX_ENERGY) * 100));
      this.mobileUltFill.style.height = `${ePct.toFixed(1)}%`;
      const ultReady =
        skillSystem.energy >= SKILL_ENERGY_CONFIG.MAX_ENERGY &&
        skillSystem.cooldowns.judgment <= 0;
      this.mobileUltText.textContent = ultReady ? 'READY' : `${energy}%`;
      this.mobileSkillBtns.Q.btn.classList.toggle('ult-ready', ultReady);
    }
  }
}
