/**
 * Spatial & Combat BGM Engine + Zero-Latency Procedural Web Audio SFX Synthesizer.
 *
 * BGM Tracks (6 lazy-loaded MP3s):
 * - 'meadow': Where_the_Mist_Meets_Earth.mp3  (Vast Eastern Plains default)
 * - 'pond':   By_the_Shallow_Pond.mp3         (Misty Shallow Pond)
 * - 'cliffs': Before_the_Great_Silence.mp3    (High cliffs, Northern Fortress, Foothill Outcrop)
 * - 'roots':  Where_the_Roots_Sleep.mp3       (Shadowed Ancient Ruins & Deep Groves)
 * - 'boss':   Iron_Bound_Siege.mp3            (Dynamic Boss Battle override)
 * - 'canyon': Copper_Canyon_Path.mp3          (Reserved for Western Canyon / Desert slice)
 */
const TRACK_DEFS = {
  meadow: {
    src: './assets/Where_the_Mist_Meets_Earth.mp3',
    title: 'Where the Mist Meets Earth',
    fadeSpeed: 0.38,
  },
  pond: {
    src: './assets/By_the_Shallow_Pond.mp3',
    title: 'By the Shallow Pond',
    fadeSpeed: 0.38,
  },
  cliffs: {
    src: './assets/Before_the_Great_Silence.mp3',
    title: 'Before the Great Silence',
    fadeSpeed: 0.36,
  },
  roots: {
    src: './assets/Where_the_Roots_Sleep.mp3',
    title: 'Where the Roots Sleep',
    fadeSpeed: 0.38,
  },
  boss: {
    src: './assets/Iron_Bound_Siege.mp3',
    title: 'Iron Bound Siege (BOSS)',
    fadeSpeed: 0.95,
  },
  canyon: {
    src: './assets/Copper_Canyon_Path.mp3',
    title: 'Copper Canyon Path',
    fadeSpeed: 0.38,
  },
};

export class AudioManager {
  constructor() {
    this.tracks = {};
    this.targetTrack = 'meadow';
    this.masterVolume = 0.42;
    this.sfxVolume = 0.82;
    this.muted = false;
    this.unlocked = false;

    this.ctx = null;
    this.noiseBuffer = null;

    for (const [key, def] of Object.entries(TRACK_DEFS)) {
      this.tracks[key] = {
        src: def.src,
        title: def.title,
        fadeSpeed: def.fadeSpeed,
        audio: null,
        currentGain: 0,
      };
    }
  }

  _ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const len = this.ctx.sampleRate * 1.2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      // Deterministic pseudo-noise buffer for crisp whooshes & rock impacts
      let s = 2463534242;
      for (let i = 0; i < len; i++) {
        s ^= s << 13;
        s ^= s >>> 17;
        s ^= s << 5;
        data[i] = ((s >>> 0) / 4294967296) * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  _playTone(freqStart, freqEnd, duration, type = 'sine', gainPeak = 0.25, delay = 0) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), t0);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(
      Math.min(0.92, gainPeak * this.sfxVolume),
      t0 + Math.min(0.015, duration * 0.2)
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  _playNoise(duration, filterType, freqStart, freqEnd, gainPeak = 0.25, q = 1.4, delay = 0) {
    const ctx = this._ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, t0);
    filter.frequency.setValueAtTime(freqStart, t0);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(
      Math.min(0.92, gainPeak * this.sfxVolume),
      t0 + Math.min(0.015, duration * 0.25)
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t0);
    src.stop(t0 + duration + 0.02);
  }

  // ===== Gameplay Procedural SFX =====
  playSwing(comboIndex = 0) {
    const base = comboIndex % 2 === 0 ? 1150 : 1420;
    this._playNoise(0.14, 'bandpass', base, 340, 0.38, 1.8);
    this._playTone(comboIndex % 2 === 0 ? 290 : 340, 140, 0.1, 'triangle', 0.14);
  }

  playHit(heavy = false) {
    this._playTone(heavy ? 140 : 180, 46, heavy ? 0.16 : 0.11, 'triangle', heavy ? 0.55 : 0.42);
    this._playNoise(0.09, 'bandpass', 2400, 900, heavy ? 0.42 : 0.3, 1.2);
    this._playTone(heavy ? 760 : 920, 380, 0.07, 'sine', 0.16);
  }

  playKill(isBoss = false) {
    if (isBoss) {
      this._playTone(130.8, 65.4, 0.7, 'sawtooth', 0.22);
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this._playTone(f, f * 1.01, 0.55, 'triangle', 0.24, i * 0.08);
      });
    } else {
      this._playTone(587.3, 880, 0.18, 'triangle', 0.22);
      this._playTone(880, 1174.6, 0.22, 'sine', 0.16, 0.06);
    }
  }

  playPlayerHurt() {
    this._playTone(135, 52, 0.2, 'sawtooth', 0.32);
    this._playNoise(0.14, 'lowpass', 720, 180, 0.42, 0.9);
  }

  playDodge() {
    this._playNoise(0.18, 'bandpass', 540, 1380, 0.3, 1.5);
    this._playTone(210, 320, 0.12, 'sine', 0.12);
  }

  playPerfectDodge() {
    this._playTone(880, 1320, 0.16, 'sine', 0.26);
    this._playTone(1320, 1760, 0.24, 'triangle', 0.2, 0.05);
  }

  playJump() {
    this._playTone(190, 360, 0.11, 'sine', 0.14);
    this._playNoise(0.08, 'highpass', 1200, 2200, 0.1, 0.8);
  }

  playSkillFlash() {
    this._playNoise(0.22, 'bandpass', 2800, 620, 0.46, 2.2);
    this._playTone(740, 1480, 0.16, 'triangle', 0.28);
    this._playTone(1108, 554, 0.24, 'sine', 0.22, 0.05);
  }

  playSkillWater() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this._playTone(f, f * 1.03, 0.34, 'sine', 0.22, i * 0.055);
    });
    this._playNoise(0.28, 'bandpass', 1200, 2400, 0.15, 2.5);
  }

  playSkillCrimson() {
    this._playTone(110, 165, 0.36, 'sawtooth', 0.24);
    this._playTone(220, 330, 0.32, 'triangle', 0.24, 0.04);
    this._playNoise(0.26, 'lowpass', 950, 280, 0.32, 1.2);
  }

  playUltimate(isAftershock = false) {
    this._playTone(isAftershock ? 85 : 108, 26, isAftershock ? 0.45 : 0.68, 'sawtooth', 0.48);
    this._playTone(isAftershock ? 170 : 216, 48, 0.52, 'triangle', 0.42);
    this._playNoise(isAftershock ? 0.45 : 0.65, 'lowpass', 1100, 160, 0.58, 0.8);
    this._playTone(523.25, 392.0, 0.55, 'sine', 0.22, 0.05);
  }

  playBonfireRest() {
    this._playNoise(0.35, 'bandpass', 420, 880, 0.18, 1.4);
    [293.66, 440, 587.33, 739.99].forEach((f, i) => {
      this._playTone(f, f, 0.55, 'sine', 0.2, i * 0.075);
    });
  }

  playFastTravel() {
    this._playNoise(0.42, 'bandpass', 400, 2600, 0.28, 2.0);
    this._playTone(392, 784, 0.38, 'sine', 0.24);
    this._playTone(587.33, 1174.66, 0.44, 'triangle', 0.2, 0.08);
  }

  playChestOpen() {
    [440, 554.37, 659.25, 880].forEach((f, i) => {
      this._playTone(f, f, 0.36, 'triangle', 0.24, i * 0.07);
    });
  }

  playLevelUp() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this._playTone(f, f, 0.45, 'triangle', 0.22, i * 0.065);
    });
  }

  playUiClick() {
    this._playTone(680, 520, 0.05, 'triangle', 0.14);
  }

  // ===== BGM Crossfade Management =====
  _ensureAudio(key) {
    const entry = this.tracks[key];
    if (!entry) return null;
    if (!entry.audio) {
      const audio = new Audio(entry.src);
      audio.loop = true;
      audio.preload = 'none';
      audio.volume = 0;
      entry.audio = audio;
    }
    return entry;
  }

  unlockAndStart() {
    this._ensureContext();
    if (this.unlocked) return;
    this.unlocked = true;
    if (!this.muted) {
      const active = this._ensureAudio(this.targetTrack);
      if (active?.audio) {
        const p = active.audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            this.unlocked = false;
          });
        }
      }
    }
  }

  setTargetTrack(trackKey) {
    const valid = TRACK_DEFS[trackKey] ? trackKey : 'meadow';
    if (this.targetTrack === valid) return;
    this.targetTrack = valid;

    if (this.unlocked && !this.muted) {
      const t = this._ensureAudio(valid);
      if (t?.audio && t.audio.paused) {
        const p = t.audio.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (!this.muted) {
      this.unlocked = true;
      this._ensureContext();
      const t = this._ensureAudio(this.targetTrack);
      if (t?.audio && t.audio.paused) {
        const p = t.audio.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    }
    return this.muted;
  }

  getCurrentTrackLabel() {
    if (this.muted) return 'BGM 음소거';
    if (!this.unlocked) return 'BGM 대기 (클릭 시작)';
    return TRACK_DEFS[this.targetTrack]?.title || '';
  }

  update(dt) {
    if (!this.unlocked) return;
    const speed = TRACK_DEFS[this.targetTrack]?.fadeSpeed || 0.38;

    for (const [key, entry] of Object.entries(this.tracks)) {
      if (!entry.audio && key !== this.targetTrack) continue;
      if (key === this.targetTrack && !this.muted) {
        this._ensureAudio(key);
      }
      if (!entry.audio) continue;

      const goal = !this.muted && key === this.targetTrack ? 1 : 0;
      if (entry.currentGain < goal) {
        entry.currentGain = Math.min(goal, entry.currentGain + speed * dt);
      } else if (entry.currentGain > goal) {
        entry.currentGain = Math.max(goal, entry.currentGain - speed * dt);
      }

      entry.audio.volume = Math.max(0, Math.min(1, entry.currentGain * this.masterVolume));

      if (entry.currentGain <= 0.001 && !entry.audio.paused) {
        entry.audio.pause();
      } else if (entry.currentGain > 0.001 && entry.audio.paused && !this.muted) {
        const p = entry.audio.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    }
  }
}
