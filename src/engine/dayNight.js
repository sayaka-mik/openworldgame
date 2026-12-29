import * as THREE from 'three';

/**
 * Step 14 — Smooth Continuous Day/Night Cycle Engine
 *
 * Full day cycle: 660 real-time seconds (11 minutes):
 *   - 0.00 ~ 0.22 (00:00 ~ 05:17): Deep Night
 *   - 0.22 ~ 0.30 (05:17 ~ 07:12): Dawn (warm peach/gold sunrise)
 *   - 0.30 ~ 0.72 (07:12 ~ 17:17): Daytime (crisp azure sky & bright sun)
 *   - 0.72 ~ 0.82 (17:17 ~ 19:41): Dusk / Sunset (vibrant orange-violet)
 *   - 0.82 ~ 1.00 (19:41 ~ 24:00): Night (starlit indigo + glowing town lanterns)
 *
 * Zero per-frame GC allocations: all Color/Vector3 instances are pre-allocated.
 */

const DAY_DURATION_SECONDS = 660; // 11 minutes per full 24h in-game day
const MORNING_TIME = 0.33; // ~07:55 crisp morning after sleeping

// Keyframes sorted by normalized timeOfDay t in [0, 1]
const SKY_KEYFRAMES = [
  {
    t: 0.0, // Midnight
    zenith: 0x070d1e,
    mid: 0x101c38,
    horizon: 0x182744,
    sunGlow: 0x7da4db,
    fog: 0x16243d,
    sunColor: 0x9ac0f2,
    sunIntensity: 0.58,
    hemiSky: 0x344e7d,
    hemiGround: 0x1d2433,
    hemiIntensity: 0.56,
    ambientColor: 0x2c3e5e,
    ambientIntensity: 0.44,
    nightFactor: 1.0,
  },
  {
    t: 0.21, // Pre-dawn
    zenith: 0x0b1530,
    mid: 0x1a2a4c,
    horizon: 0x383a58,
    sunGlow: 0xffa06b,
    fog: 0x29324b,
    sunColor: 0xffb380,
    sunIntensity: 0.46,
    hemiSky: 0x455880,
    hemiGround: 0x24262e,
    hemiIntensity: 0.48,
    ambientColor: 0x353e54,
    ambientIntensity: 0.36,
    nightFactor: 0.85,
  },
  {
    t: 0.27, // Dawn sunrise
    zenith: 0x27579c,
    mid: 0x6f8ec4,
    horizon: 0xf4b68c,
    sunGlow: 0xffcf87,
    fog: 0xd9b8a3,
    sunColor: 0xffd09b,
    sunIntensity: 1.15,
    hemiSky: 0xc2d4f0,
    hemiGround: 0x5c4f44,
    hemiIntensity: 0.72,
    ambientColor: 0x9995a8,
    ambientIntensity: 0.44,
    nightFactor: 0.2,
  },
  {
    t: 0.35, // Bright Morning
    zenith: 0x1e60bf,
    mid: 0x569ee8,
    horizon: 0xadd5f2,
    sunGlow: 0xfff0cc,
    fog: 0xb6d6ec,
    sunColor: 0xfff1d6,
    sunIntensity: 1.68,
    hemiSky: 0xaad4f5,
    hemiGround: 0x5a694c,
    hemiIntensity: 0.82,
    ambientColor: 0x8ea9c4,
    ambientIntensity: 0.45,
    nightFactor: 0.0,
  },
  {
    t: 0.55, // High Afternoon
    zenith: 0x1b59b8,
    mid: 0x529ae6,
    horizon: 0xb4daf5,
    sunGlow: 0xfff2d2,
    fog: 0xb8d8ef,
    sunColor: 0xfff3d9,
    sunIntensity: 1.78,
    hemiSky: 0xb0d8f8,
    hemiGround: 0x5e6e50,
    hemiIntensity: 0.86,
    ambientColor: 0x94aec7,
    ambientIntensity: 0.46,
    nightFactor: 0.0,
  },
  {
    t: 0.72, // Golden Hour
    zenith: 0x265496,
    mid: 0x6c8dbf,
    horizon: 0xf0be8c,
    sunGlow: 0xffc87a,
    fog: 0xdcbca0,
    sunColor: 0xffc985,
    sunIntensity: 1.38,
    hemiSky: 0xc9cde3,
    hemiGround: 0x5e5243,
    hemiIntensity: 0.72,
    ambientColor: 0xa0918c,
    ambientIntensity: 0.44,
    nightFactor: 0.12,
  },
  {
    t: 0.78, // Sunset / Dusk
    zenith: 0x1d2b57,
    mid: 0x63486e,
    horizon: 0xe6845e,
    sunGlow: 0xff8c52,
    fog: 0x8c6368,
    sunColor: 0xff8c59,
    sunIntensity: 0.86,
    hemiSky: 0x8b6e8f,
    hemiGround: 0x3b3136,
    hemiIntensity: 0.54,
    ambientColor: 0x5e4d63,
    ambientIntensity: 0.38,
    nightFactor: 0.58,
  },
  {
    t: 0.85, // Twilight -> Night
    zenith: 0x0a1226,
    mid: 0x162444,
    horizon: 0x253352,
    sunGlow: 0x8aaee0,
    fog: 0x1c2b48,
    sunColor: 0x9ac0f2,
    sunIntensity: 0.6,
    hemiSky: 0x3a5687,
    hemiGround: 0x202736,
    hemiIntensity: 0.58,
    ambientColor: 0x304263,
    ambientIntensity: 0.45,
    nightFactor: 0.96,
  },
  {
    t: 1.0, // Midnight wrap
    zenith: 0x070d1e,
    mid: 0x101c38,
    horizon: 0x182744,
    sunGlow: 0x7da4db,
    fog: 0x16243d,
    sunColor: 0x9ac0f2,
    sunIntensity: 0.58,
    hemiSky: 0x344e7d,
    hemiGround: 0x1d2433,
    hemiIntensity: 0.56,
    ambientColor: 0x2c3e5e,
    ambientIntensity: 0.44,
    nightFactor: 1.0,
  },
];

// Pre-convert hex keyframes to THREE.Color once at module load
const PARSED_KEYS = SKY_KEYFRAMES.map((k) => ({
  t: k.t,
  zenith: new THREE.Color(k.zenith),
  mid: new THREE.Color(k.mid),
  horizon: new THREE.Color(k.horizon),
  sunGlow: new THREE.Color(k.sunGlow),
  fog: new THREE.Color(k.fog),
  sunColor: new THREE.Color(k.sunColor),
  sunIntensity: k.sunIntensity,
  hemiSky: new THREE.Color(k.hemiSky),
  hemiGround: new THREE.Color(k.hemiGround),
  hemiIntensity: k.hemiIntensity,
  ambientColor: new THREE.Color(k.ambientColor),
  ambientIntensity: k.ambientIntensity,
  nightFactor: k.nightFactor,
}));

export class DayNightCycle {
  constructor(deps = {}) {
    this.scene = deps.scene;
    this.skyDome = deps.skyDome;
    this.sunLight = deps.sunLight;
    this.hemiLight = deps.hemiLight;
    this.ambientLight = deps.ambientLight;
    this.townPointLight = deps.townPointLight || null;
    this.onNightFactorChange = deps.onNightFactorChange || null;
    this.onNewDay = deps.onNewDay || null;
    this.onRespawnCycle = deps.onRespawnCycle || null;

    this.day = 1;
    this.timeOfDay = MORNING_TIME; // [0, 1)
    this.timeScale = 1.0;
    this.nightFactor = 0;
    this.lastRespawnSlot = this.getRespawnSlot(MORNING_TIME);

    // Reusable scratch objects (zero GC)
    this.sunOffset = new THREE.Vector3(60, 95, 48);
    this._dirTmp = new THREE.Vector3();
    this._colorTmp = new THREE.Color();
  }

  loadState(saved) {
    if (saved && Number.isFinite(saved.day) && saved.day >= 1) {
      this.day = Math.floor(saved.day);
    } else {
      this.day = 1;
    }
    if (saved && Number.isFinite(saved.timeOfDay)) {
      this.timeOfDay = ((saved.timeOfDay % 1) + 1) % 1;
    } else {
      this.timeOfDay = MORNING_TIME;
    }
    this.lastRespawnSlot = this.getRespawnSlot(this.timeOfDay);
    this.applyVisuals();
  }

  /**
   * Step 19: 3 scheduled world monster respawn windows per 24h in-game day:
   *  - Slot 0: 06:00 ~ 13:59 (아침)
   *  - Slot 1: 14:00 ~ 21:59 (오후)
   *  - Slot 2: 22:00 ~ 05:59 (밤)
   */
  getRespawnSlot(t = this.timeOfDay) {
    if (t >= 0.25 && t < 14 / 24) return 0;
    if (t >= 14 / 24 && t < 22 / 24) return 1;
    return 2;
  }

  getRespawnSlotLabel(slot) {
    return slot === 0 ? '아침(06:00)' : slot === 1 ? '오후(14:00)' : '밤(22:00)';
  }

  serialize() {
    return {
      day: this.day,
      timeOfDay: Number(this.timeOfDay.toFixed(4)),
    };
  }

  reset() {
    this.day = 1;
    this.timeOfDay = MORNING_TIME;
    this.lastRespawnSlot = this.getRespawnSlot(MORNING_TIME);
    this.applyVisuals();
  }

  /**
   * Sleep in village bed: always advances to next morning (Day + 1, ~07:55).
   */
  sleepToNextMorning() {
    this.day += 1;
    this.timeOfDay = MORNING_TIME;
    this.lastRespawnSlot = this.getRespawnSlot(MORNING_TIME);
    this.applyVisuals();
    if (this.onNewDay) this.onNewDay(this.day, 'sleep');
    return this.day;
  }

  /**
   * Set normalized time directly (useful for testing or future time-skip UI).
   */
  setTimeOfDay(t) {
    this.timeOfDay = ((t % 1) + 1) % 1;
    this.lastRespawnSlot = this.getRespawnSlot(this.timeOfDay);
    this.applyVisuals();
  }

  update(dt) {
    if (dt <= 0) return;
    this.timeOfDay += (dt * this.timeScale) / DAY_DURATION_SECONDS;
    if (this.timeOfDay >= 1.0) {
      this.timeOfDay -= Math.floor(this.timeOfDay);
      this.day += 1;
      if (this.onNewDay) this.onNewDay(this.day, 'natural');
    }
    const slot = this.getRespawnSlot(this.timeOfDay);
    if (slot !== this.lastRespawnSlot) {
      this.lastRespawnSlot = slot;
      if (this.onRespawnCycle) this.onRespawnCycle(slot, this.getRespawnSlotLabel(slot));
    }
    this.applyVisuals();
  }

  getPhaseInfo() {
    const t = this.timeOfDay;
    const totalMinutes = Math.floor(t * 24 * 60);
    const hours = Math.floor(totalMinutes / 60) % 24;
    const mins = totalMinutes % 60;
    const clockStr = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;

    let phase = 'day';
    let label = '낮';
    let icon = '☀';
    if (t >= 0.22 && t < 0.31) {
      phase = 'dawn';
      label = '새벽';
      icon = '☼';
    } else if (t >= 0.31 && t < 0.72) {
      phase = 'day';
      label = '낮';
      icon = '☀';
    } else if (t >= 0.72 && t < 0.83) {
      phase = 'dusk';
      label = '석양';
      icon = '◐';
    } else {
      phase = 'night';
      label = '밤';
      icon = '☾';
    }

    return {
      day: this.day,
      timeOfDay: t,
      clockStr,
      phase,
      label,
      icon,
      isNight: phase === 'night',
      nightFactor: this.nightFactor,
    };
  }

  applyVisuals() {
    const t = this.timeOfDay;

    // Locate surrounding keyframes
    let a = PARSED_KEYS[0];
    let b = PARSED_KEYS[PARSED_KEYS.length - 1];
    for (let i = 0; i < PARSED_KEYS.length - 1; i++) {
      if (t >= PARSED_KEYS[i].t && t <= PARSED_KEYS[i + 1].t) {
        a = PARSED_KEYS[i];
        b = PARSED_KEYS[i + 1];
        break;
      }
    }
    const span = Math.max(0.0001, b.t - a.t);
    const rawU = (t - a.t) / span;
    const u = rawU * rawU * (3 - 2 * rawU); // smoothstep

    this.nightFactor = a.nightFactor + (b.nightFactor - a.nightFactor) * u;

    // Sun azimuth & elevation arc (sun rises East +X at t=0.25, peaks at t=0.50, sets West -X at t=0.75)
    const sunAngle = (t - 0.25) * Math.PI * 2;
    const sunElev = Math.sin(sunAngle);
    const sunHoriz = Math.cos(sunAngle);

    // Directional shadow light uses sun during day, gentle high moon during night (always positive Y >= 26)
    const useMoon = sunElev < 0.08;
    const lightX = useMoon ? -sunHoriz * 72 : sunHoriz * 88;
    const lightY = useMoon
      ? Math.max(38, Math.abs(sunElev) * 84 + 26)
      : Math.max(24, sunElev * 98 + 12);
    const lightZ = useMoon ? -44 : 46;
    this.sunOffset.set(lightX, lightY, lightZ);

    // Sky dome sun direction tracks actual sun/moon orb
    this._dirTmp.set(sunHoriz, Math.max(-0.18, sunElev), 0.36).normalize();

    if (this.skyDome?.material?.uniforms) {
      const uni = this.skyDome.material.uniforms;
      uni.uZenith.value.copy(a.zenith).lerp(b.zenith, u);
      uni.uMid.value.copy(a.mid).lerp(b.mid, u);
      uni.uHorizon.value.copy(a.horizon).lerp(b.horizon, u);
      uni.uSunGlow.value.copy(a.sunGlow).lerp(b.sunGlow, u);
      uni.uSunDir.value.copy(this._dirTmp);
      if (uni.uNightFactor) uni.uNightFactor.value = this.nightFactor;
    }

    // Fog & Scene Background
    this._colorTmp.copy(a.fog).lerp(b.fog, u);
    if (this.scene?.fog) this.scene.fog.color.copy(this._colorTmp);
    if (this.scene?.background && this.scene.background.isColor) {
      this.scene.background.copy(this._colorTmp);
    }

    // Lights
    if (this.sunLight) {
      this.sunLight.color.copy(a.sunColor).lerp(b.sunColor, u);
      this.sunLight.intensity = a.sunIntensity + (b.sunIntensity - a.sunIntensity) * u;
    }
    if (this.hemiLight) {
      this.hemiLight.color.copy(a.hemiSky).lerp(b.hemiSky, u);
      this.hemiLight.groundColor.copy(a.hemiGround).lerp(b.hemiGround, u);
      this.hemiLight.intensity = a.hemiIntensity + (b.hemiIntensity - a.hemiIntensity) * u;
    }
    if (this.ambientLight) {
      this.ambientLight.color.copy(a.ambientColor).lerp(b.ambientColor, u);
      this.ambientLight.intensity = a.ambientIntensity + (b.ambientIntensity - a.ambientIntensity) * u;
    }

    // Cozy warm central village plaza ambient PointLight at night (only 1 point light for whole town!)
    if (this.townPointLight) {
      const glow = Math.max(0, (this.nightFactor - 0.18) / 0.82);
      this.townPointLight.intensity = glow * 3.6;
      this.townPointLight.visible = glow > 0.02;
    }

    if (this.onNightFactorChange) {
      this.onNightFactorChange(this.nightFactor);
    }
  }
}
