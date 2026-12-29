/**
 * Spatial & Combat BGM Engine (6 tracks, lazy-loaded to avoid startup memory/decode lag):
 * - 'meadow': Where_the_Mist_Meets_Earth.mp3  (Vast Eastern Plains default)
 * - 'pond':   By_the_Shallow_Pond.mp3         (Misty Shallow Pond)
 * - 'cliffs': Before_the_Great_Silence.mp3    (High cliffs, Northern Fortress, Foothill Outcrop)
 * - 'roots':  Where_the_Roots_Sleep.mp3       (Shadowed Ancient Ruins & Deep Groves)
 * - 'boss':   Iron_Bound_Siege.mp3            (Dynamic Boss Battle override — fast crossfade)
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
    fadeSpeed: 0.95, // Snappy combat transition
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
    this.muted = false;
    this.unlocked = false;

    for (const [key, def] of Object.entries(TRACK_DEFS)) {
      this.tracks[key] = {
        src: def.src,
        title: def.title,
        fadeSpeed: def.fadeSpeed,
        audio: null, // Lazily created only when first needed!
        currentGain: 0,
      };
    }
  }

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
