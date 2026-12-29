/**
 * Spatial Exploration BGM Engine with smooth zone-based crossfade:
 * - 'meadow': assets/Where_the_Mist_Meets_Earth.mp3 (default vast Eastern Plains)
 * - 'pond':   assets/By_the_Shallow_Pond.mp3 (Misty Shallow Pond zone)
 */
const TRACK_DEFS = {
  meadow: {
    src: './assets/Where_the_Mist_Meets_Earth.mp3',
    title: 'Where the Mist Meets Earth',
  },
  pond: {
    src: './assets/By_the_Shallow_Pond.mp3',
    title: 'By the Shallow Pond',
  },
};

export class AudioManager {
  constructor() {
    this.tracks = {};
    this.targetTrack = 'meadow';
    this.masterVolume = 0.42;
    this.muted = false;
    this.unlocked = false;
    this.crossfadeSpeed = 0.36; // ~2.8s smooth fade

    for (const [key, def] of Object.entries(TRACK_DEFS)) {
      const audio = new Audio(def.src);
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = 0;
      this.tracks[key] = {
        audio,
        title: def.title,
        currentGain: 0,
      };
    }
  }

  unlockAndStart() {
    if (this.unlocked) return;
    this.unlocked = true;
    const active = this.tracks[this.targetTrack];
    if (active && !this.muted) {
      const p = active.audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          this.unlocked = false;
        });
      }
    }
  }

  setTargetTrack(trackKey) {
    const valid = TRACK_DEFS[trackKey] ? trackKey : 'meadow';
    if (this.targetTrack === valid) return;
    this.targetTrack = valid;

    if (this.unlocked && !this.muted) {
      const t = this.tracks[valid];
      if (t.audio.paused) {
        const p = t.audio.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (!this.muted) {
      this.unlocked = true;
      const t = this.tracks[this.targetTrack];
      if (t && t.audio.paused) {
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
    for (const [key, entry] of Object.entries(this.tracks)) {
      const goal = !this.muted && key === this.targetTrack ? 1 : 0;
      if (entry.currentGain < goal) {
        entry.currentGain = Math.min(goal, entry.currentGain + this.crossfadeSpeed * dt);
      } else if (entry.currentGain > goal) {
        entry.currentGain = Math.max(goal, entry.currentGain - this.crossfadeSpeed * dt);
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
