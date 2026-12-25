/**
 * CHAIN SWING (G0421)
 * Complete 2D HTML5 Canvas Physics Platformer
 * Modules organized cleanly inside a single self-contained script:
 *  1. Constants & Physics Configuration
 *  2. SoundManager (Web Audio API synthesis)
 *  3. Reusable Level Configurations (Levels 1 - 4)
 *  4. Structured State Management
 *  5. Input & Controls (Desktop Keyboard + Mobile Touch)
 *  6. Physics Engine (Movement, Gravity, Rope Attachment, Pendulum, Release, Collisions)
 *  7. Level Lifecycle & Score Management
 *  8. Canvas Renderer (Environments, Obstacles, Chains, Character, Particles, Victory FX)
 *  9. Main Game Loop & Initialization
 */

"use strict";

/* ==========================================================================
   1. CONSTANTS & PHYSICS CONFIGURATION
   ========================================================================== */

const VIRTUAL_WIDTH = 1280;
const VIRTUAL_HEIGHT = 720;
const DANGER_Y = 695;

const PHYSICS = {
  GRAVITY: 1350,
  PLAYER_RADIUS: 18,
  MOVE_SPEED: 315,
  GROUND_ACCEL: 2450,
  GROUND_FRICTION: 2300,
  AIR_ACCEL: 980,
  AIR_CONTROL_CAP: 290,
  JUMP_VELOCITY: -595,
  COYOTE_TIME: 0.11,
  JUMP_BUFFER: 0.11,
  SWING_PUMP_ACCEL: 390,
  SWING_DAMPING: 0.055,
  RELEASE_VX_BOOST: 16,
  RELEASE_VY_POP: -65,
  REGRAB_COOLDOWN: 0.24,
  MAX_SUBSTEP_DT: 1 / 120
};

const STORAGE_KEY = "chain_swing_g0421_save_v1";
const POWERUP_DURATIONS = {
  shield: 8,
  booster: 10,
  slowmo: 7
};
const ACHIEVEMENTS = {
  firstSwing: { title: "First Swing", description: "Attach to your first chain." },
  coinCollector: { title: "Coin Collector", description: "Collect 10 coins." },
  perfectLanding: { title: "Perfect Landing", description: "Land safely with a gentle touchdown." },
  levelMaster: { title: "Level Master", description: "Complete a level." },
  bossMaster: { title: "Storm Breaker", description: "Defeat the Storm Warden." },
  adventureChampion: { title: "Adventure Champion", description: "Complete all four levels." }
};
const CHARACTER_SKINS = [
  { id: "explorer", name: "Trailblazer", unlockCoins: 0, suitStart: "#5eead4", suitEnd: "#0ea5e9", scarf: "#f97316", trim: "#facc15" },
  { id: "sunrise", name: "Sunrise", unlockCoins: 10, suitStart: "#fde68a", suitEnd: "#ea580c", scarf: "#fb7185" },
  { id: "glacier", name: "Glacier", unlockCoins: 25, suitStart: "#cffafe", suitEnd: "#0891b2", scarf: "#c084fc" },
  { id: "shadow", name: "Shadow", unlockCoins: 50, suitStart: "#c4b5fd", suitEnd: "#4c1d95", scarf: "#34d399" }
];
const WORLD_CONFIGS = [
  { name: "Meadow Crossing", region: "The Green Frontier", accent: "#34d399" },
  { name: "Ember Canyon", region: "The Sunset Wilds", accent: "#fb923c" },
  { name: "Alpine Reach", region: "The Windward Peaks", accent: "#38bdf8" },
  { name: "Storm Citadel", region: "The Tempest Realm", accent: "#c084fc" }
];

/* ==========================================================================
   2. SOUND MANAGER (Complete Web Audio Music + SFX Engine, Zero External Assets)
   ========================================================================== */

const SoundManager = {
  ctx: null,
  compressor: null,
  musicBus: null,
  musicFilter: null,
  sfxBus: null,
  noiseBuffer: null,

  // Independent Audio Preferences
  musicEnabled: true,
  sfxEnabled: true,
  musicVolume: 0.65,
  sfxVolume: 0.8,
  enabled: true,

  // Autoplay & Scheduler State
  unlocked: false,
  unlockBound: false,
  musicState: "menu", // 'menu' | 'playing' | 'paused' | 'victory' | 'stopped'
  musicLevel: 1,
  musicTimerId: null,
  nextNoteTime: 0,
  stepIndex: 0,
  duckTimeoutId: null,
  duckFactor: 1,
  lastSwingWhooshTime: 0,

  initContext() {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();

        // Master compressor prevents clipping when music and SFX overlap
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
        this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
        this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
        this.compressor.attack.setValueAtTime(0.005, this.ctx.currentTime);
        this.compressor.release.setValueAtTime(0.18, this.ctx.currentTime);
        this.compressor.connect(this.ctx.destination);

        // Separate buses for Music and SFX
        this.musicFilter = this.ctx.createBiquadFilter();
        this.musicFilter.type = "lowpass";
        this.musicFilter.frequency.setValueAtTime(18000, this.ctx.currentTime);
        this.musicFilter.Q.setValueAtTime(0.7, this.ctx.currentTime);

        this.musicBus = this.ctx.createGain();
        this.sfxBus = this.ctx.createGain();

        this.musicFilter.connect(this.musicBus);
        this.musicBus.connect(this.compressor);
        this.sfxBus.connect(this.compressor);

        // Pre-generate 1-second reusable white-noise buffer for percussion & wind SFX
        const sampleRate = this.ctx.sampleRate;
        this.noiseBuffer = this.ctx.createBuffer(1, sampleRate, sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < sampleRate; i++) {
          data[i] = Math.random() * 2 - 1;
        }

        this.applyBusGains(true);
      }

      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  },

  bindUnlockListeners() {
    if (this.unlockBound) return;
    this.unlockBound = true;

    const handleFirstGesture = () => {
      this.unlocked = true;
      const ctx = this.initContext();
      if (ctx) {
        if (this.musicEnabled && this.musicState !== "stopped") {
          this.startMusicLoop();
        }
        window.removeEventListener("pointerdown", handleFirstGesture, true);
        window.removeEventListener("keydown", handleFirstGesture, true);
        window.removeEventListener("touchstart", handleFirstGesture, true);
      }
    };

    window.addEventListener("pointerdown", handleFirstGesture, true);
    window.addEventListener("keydown", handleFirstGesture, true);
    window.addEventListener("touchstart", handleFirstGesture, true);

    document.addEventListener("visibilitychange", () => {
      if (!this.ctx) return;
      if (document.hidden) {
        this.stopMusicLoop();
        if (this.ctx.state === "running") {
          this.ctx.suspend().catch(() => {});
        }
      } else if (this.unlocked) {
        this.ctx.resume().then(() => {
          if (this.musicEnabled && this.musicState !== "stopped") {
            this.startMusicLoop();
          }
        }).catch(() => {});
      }
    });
  },

  applyBusGains(immediate = false) {
    if (!this.ctx || !this.musicBus || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const stateScale = this.musicState === "paused" ? 0.34 : this.musicState === "menu" ? 0.72 : 1;
    const targetMusic = this.musicEnabled ? this.musicVolume * 0.32 * stateScale * this.duckFactor : 0;
    const targetSfx = this.sfxEnabled ? this.sfxVolume * 0.85 : 0;
    const targetCutoff = this.musicState === "paused" ? 460 : 18000;

    if (immediate) {
      this.musicBus.gain.setValueAtTime(targetMusic, now);
      this.sfxBus.gain.setValueAtTime(targetSfx, now);
      this.musicFilter.frequency.setValueAtTime(targetCutoff, now);
    } else {
      this.musicBus.gain.setTargetAtTime(targetMusic, now, 0.06);
      this.sfxBus.gain.setTargetAtTime(targetSfx, now, 0.03);
      this.musicFilter.frequency.setTargetAtTime(targetCutoff, now, 0.08);
    }
  },

  setEnabled(value) {
    const on = Boolean(value);
    this.enabled = on;
    this.musicEnabled = on;
    this.sfxEnabled = on;
    this.applyBusGains();
    if (on) {
      this.unlocked = true;
      this.initContext();
      if (this.musicState !== "stopped") this.startMusicLoop();
      this.playClick();
    } else {
      this.stopMusicLoop();
    }
  },

  setMusicEnabled(value) {
    this.musicEnabled = Boolean(value);
    this.enabled = this.musicEnabled || this.sfxEnabled;
    this.applyBusGains();
    if (this.musicEnabled && this.unlocked && this.musicState !== "stopped") {
      this.initContext();
      this.startMusicLoop();
    } else if (!this.musicEnabled) {
      this.stopMusicLoop();
    }
  },

  setSfxEnabled(value) {
    this.sfxEnabled = Boolean(value);
    this.enabled = this.musicEnabled || this.sfxEnabled;
    this.applyBusGains();
    if (this.sfxEnabled) {
      this.unlocked = true;
      this.initContext();
      this.playClick();
    }
  },

  setMusicVolume(val01) {
    this.musicVolume = Math.max(0, Math.min(1, Number(val01) || 0));
    this.applyBusGains();
  },

  setSfxVolume(val01) {
    this.sfxVolume = Math.max(0, Math.min(1, Number(val01) || 0));
    this.applyBusGains();
  },

  setMusicState(state, levelNum = 1) {
    const prevState = this.musicState;
    this.musicState = state;
    this.musicLevel = levelNum;
    if (state !== prevState && (state === "playing" || state === "menu")) {
      this.stepIndex = 0;
    }
    this.applyBusGains();

    if (!this.unlocked || !this.musicEnabled) return;
    if (state === "stopped") {
      this.stopMusicLoop();
    } else {
      this.startMusicLoop();
    }
  },

  duckMusic(durationMs = 1300) {
    clearTimeout(this.duckTimeoutId);
    this.duckFactor = 0.22;
    this.applyBusGains();
    this.duckTimeoutId = setTimeout(() => {
      this.duckFactor = 1;
      this.applyBusGains();
    }, durationMs);
  },

  startMusicLoop() {
    if (!this.unlocked || !this.musicEnabled || this.musicState === "stopped") return;
    const ctx = this.initContext();
    if (!ctx) return;

    // Prevent multiple simultaneous background tracks
    if (this.musicTimerId !== null) return;

    this.nextNoteTime = ctx.currentTime + 0.05;
    this.musicTimerId = setInterval(() => this.scheduleMusicSteps(), 40);
  },

  stopMusicLoop() {
    if (this.musicTimerId !== null) {
      clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
  },

  midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  },

  scheduleMusicNote({ freq, startTime, duration, type = "triangle", volume = 0.15, filterFreq = 3200 }) {
    if (!this.ctx || !this.musicFilter || !freq) return;
    const osc = this.ctx.createOscillator();
    const toneFilter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    toneFilter.type = "lowpass";
    toneFilter.frequency.setValueAtTime(filterFreq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(toneFilter);
    toneFilter.connect(gain);
    gain.connect(this.musicFilter);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  },

  scheduleDrum(kind, startTime) {
    if (!this.ctx || !this.musicFilter) return;

    if (kind === "kick") {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(135, startTime);
      osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.11);
      gain.gain.setValueAtTime(0.32, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.13);
      osc.connect(gain);
      gain.connect(this.musicFilter);
      osc.start(startTime);
      osc.stop(startTime + 0.14);
    } else if (kind === "snare" && this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1850, startTime);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.14, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.1);
      src.connect(bp);
      bp.connect(gain);
      gain.connect(this.musicFilter);
      src.start(startTime);
      src.stop(startTime + 0.11);
    } else if (kind === "hat" && this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.setValueAtTime(7200, startTime);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.06, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.04);
      src.connect(hp);
      hp.connect(gain);
      gain.connect(this.musicFilter);
      src.start(startTime);
      src.stop(startTime + 0.05);
    }
  },

  scheduleMusicSteps() {
    if (!this.ctx || !this.musicEnabled || this.musicState === "stopped") return;
    if (this.ctx.state !== "running") return;

    // Phase 21: adaptive four-level soundtrack mood
    const lookaheadSec = 0.14;
    const tempoMap = { 1: 126, 2: 132, 3: 136, 4: 142 };
    const bpm =
      this.musicState === "menu"
        ? 116
        : this.musicState === "victory"
          ? 124
          : tempoMap[this.musicLevel] || 130;
    const stepDur = 60 / bpm / 4; // 16th note duration

    // If scheduler fell behind (e.g. tab freeze), snap cleanly without burst
    if (this.nextNoteTime < this.ctx.currentTime - 0.15) {
      this.nextNoteTime = this.ctx.currentTime + 0.04;
    }

    // 32-step (2-bar) adventurous arcade progression (C - G - Am - F feel)
    const bassPattern = [
      48, 0, 48, 60, 48, 0, 55, 0, 43, 0, 43, 55, 43, 0, 47, 0,
      45, 0, 45, 57, 45, 0, 52, 0, 41, 0, 41, 53, 43, 0, 55, 0
    ];
    const playMelody = [
      72, 0, 76, 0, 79, 0, 76, 84, 79, 0, 74, 0, 71, 0, 74, 0,
      76, 0, 72, 0, 69, 0, 72, 76, 77, 0, 76, 74, 72, 0, 74, 0
    ];
    const menuArp = [
      72, 76, 79, 84, 79, 76, 72, 79, 71, 74, 79, 83, 79, 74, 71, 74,
      69, 72, 76, 81, 76, 72, 69, 76, 65, 69, 72, 77, 67, 71, 74, 79
    ];

    while (this.nextNoteTime < this.ctx.currentTime + lookaheadSec) {
      const s = this.stepIndex % 32;
      const t = this.nextNoteTime;

      // Bassline
      if (bassPattern[s]) {
        this.scheduleMusicNote({
          freq: this.midiToFreq(bassPattern[s]),
          startTime: t,
          duration: stepDur * 1.4,
          type: this.musicState === "menu" ? "triangle" : "sawtooth",
          volume: this.musicState === "menu" ? 0.14 : 0.13,
          filterFreq: this.musicState === "menu" ? 900 : 1200
        });
      }

      // Melody / Arpeggio
      if (this.musicState === "menu" || this.musicState === "victory") {
        if (s % 2 === 0 && menuArp[s]) {
          this.scheduleMusicNote({
            freq: this.midiToFreq(menuArp[s]),
            startTime: t,
            duration: stepDur * 1.8,
            type: "triangle",
            volume: 0.12,
            filterFreq: 3200
          });
        }
        if (s % 4 === 0) this.scheduleDrum("hat", t);
      } else {
        if (playMelody[s]) {
          this.scheduleMusicNote({
            freq: this.midiToFreq(playMelody[s]),
            startTime: t,
            duration: stepDur * 1.75,
            type: "square",
            volume: 0.085,
            filterFreq: 2400
          });
        }
        // Arcade Drums
        if (s % 8 === 0 || s === 10 || s === 26) this.scheduleDrum("kick", t);
        if (s % 8 === 4) this.scheduleDrum("snare", t);
        if (s % 2 === 1) this.scheduleDrum("hat", t);
      }

      this.nextNoteTime += stepDur;
      this.stepIndex = (this.stepIndex + 1) % 32;
    }
  },

  /* -------------------- Low-level SFX Helpers -------------------- */

  playTone({ freq = 440, endFreq = null, duration = 0.12, type = "sine", volume = 0.18, delay = 0 }) {
    if (!this.sfxEnabled) return;
    const ctx = this.initContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  },

  playNoise({ filterType = "bandpass", freq = 1000, endFreq = null, q = 1.2, duration = 0.14, volume = 0.15, delay = 0 }) {
    if (!this.sfxEnabled) return;
    const ctx = this.initContext();
    if (!ctx || !this.sfxBus || !this.noiseBuffer) return;

    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(q, now);
    if (endFreq !== null) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + duration + 0.02);
  },

  /* -------------------- UI Sound Effects -------------------- */

  playClick() {
    this.playTone({ freq: 580, endFreq: 820, duration: 0.055, type: "triangle", volume: 0.16 });
  },

  playStart() {
    this.playTone({ freq: 523.25, duration: 0.09, type: "triangle", volume: 0.18, delay: 0 });
    this.playTone({ freq: 659.25, duration: 0.09, type: "triangle", volume: 0.18, delay: 0.065 });
    this.playTone({ freq: 1046.5, duration: 0.18, type: "triangle", volume: 0.2, delay: 0.13 });
  },

  playPause() {
    this.playTone({ freq: 660, duration: 0.08, type: "sine", volume: 0.16, delay: 0 });
    this.playTone({ freq: 440, duration: 0.13, type: "sine", volume: 0.16, delay: 0.07 });
  },

  playResume() {
    this.playTone({ freq: 440, duration: 0.08, type: "sine", volume: 0.16, delay: 0 });
    this.playTone({ freq: 660, duration: 0.13, type: "sine", volume: 0.17, delay: 0.07 });
  },

  playLevelSelect() {
    this.playTone({ freq: 587.33, duration: 0.075, type: "triangle", volume: 0.16, delay: 0 });
    this.playTone({ freq: 880, duration: 0.12, type: "triangle", volume: 0.17, delay: 0.06 });
  },

  playRestart() {
    this.playTone({ freq: 440, endFreq: 740, duration: 0.14, type: "triangle", volume: 0.17 });
  },

  /* -------------------- Gameplay Sound Effects -------------------- */

  playJump() {
    this.playTone({ freq: 240, endFreq: 560, duration: 0.14, type: "sine", volume: 0.22 });
    this.playNoise({ filterType: "highpass", freq: 1800, endFreq: 3200, duration: 0.08, volume: 0.06 });
  },

  playAttach() {
    // Metallic chain link clink + mechanical catch
    // Phase 22: brighter, layered catch response
    this.playTone({ freq: 1320, endFreq: 980, duration: 0.07, type: "triangle", volume: 0.18 });
    this.playTone({ freq: 2140, endFreq: 1680, duration: 0.085, type: "sine", volume: 0.14, delay: 0.015 });
    this.playTone({ freq: 2640, endFreq: 1980, duration: 0.06, type: "triangle", volume: 0.07, delay: 0.03 });
    this.playTone({ freq: 3120, endFreq: 2400, duration: 0.055, type: "square", volume: 0.05, delay: 0.02 });
    this.playNoise({ filterType: "bandpass", freq: 2800, q: 2.5, duration: 0.05, volume: 0.1 });
  },

  playRelease() {
    this.playTone({ freq: 460, endFreq: 250, duration: 0.11, type: "sine", volume: 0.16 });
    this.playNoise({ filterType: "bandpass", freq: 1400, endFreq: 650, duration: 0.09, volume: 0.09 });
  },

  playSwingWhoosh(speedRatio) {
    if (!this.sfxEnabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastSwingWhooshTime < 340) return;
    this.lastSwingWhooshTime = nowMs;
    const ratio = Math.min(1, Math.max(0, speedRatio));
    this.playNoise({
      filterType: "bandpass",
      freq: 360 + ratio * 380,
      endFreq: 720 + ratio * 520,
      q: 1.8,
      duration: 0.17,
      volume: 0.07 + ratio * 0.07
    });
  },

  playCoin() {
    this.playTone({ freq: 987.77, duration: 0.08, type: "sine", volume: 0.16, delay: 0 });
    this.playTone({ freq: 1318.51, duration: 0.18, type: "sine", volume: 0.17, delay: 0.065 });
  },

  playReward() {
    this.playCoin();
  },

  playPowerup() {
    this.playTone({ freq: 520, endFreq: 1040, duration: 0.16, type: "sine", volume: 0.18 });
    this.playTone({ freq: 780, endFreq: 1560, duration: 0.2, type: "triangle", volume: 0.12, delay: 0.07 });
  },

  playShieldBlock() {
    this.playTone({ freq: 420, endFreq: 920, duration: 0.11, type: "triangle", volume: 0.15 });
    this.playTone({ freq: 1180, endFreq: 700, duration: 0.13, type: "sine", volume: 0.1, delay: 0.025 });
  },

  playPortal() {
    this.playTone({ freq: 260, endFreq: 740, duration: 0.2, type: "sine", volume: 0.18 });
    this.playTone({ freq: 920, endFreq: 430, duration: 0.22, type: "triangle", volume: 0.15, delay: 0.035 });
  },

  playCheckpoint() {
    this.playTone({ freq: 440, duration: 0.1, type: "triangle", volume: 0.16 });
    this.playTone({ freq: 660, duration: 0.12, type: "triangle", volume: 0.16, delay: 0.08 });
    this.playTone({ freq: 880, duration: 0.18, type: "sine", volume: 0.15, delay: 0.16 });
  },

  playBossHit() {
    this.playTone({ freq: 180, endFreq: 540, duration: 0.16, type: "sawtooth", volume: 0.16 });
    this.playTone({ freq: 900, endFreq: 420, duration: 0.18, type: "triangle", volume: 0.14, delay: 0.025 });
  },

  playAchievement() {
    [659.25, 830.61, 987.77].forEach((freq, index) => {
      this.playTone({ freq, duration: 0.12, type: "triangle", volume: 0.17, delay: index * 0.075 });
    });
  },

  playLand() {
    this.playTone({ freq: 145, endFreq: 62, duration: 0.1, type: "triangle", volume: 0.18 });
    this.playNoise({ filterType: "lowpass", freq: 520, duration: 0.06, volume: 0.08 });
  },

  playHit() {
    this.playTone({ freq: 200, endFreq: 55, duration: 0.24, type: "sawtooth", volume: 0.22 });
    this.playNoise({ filterType: "bandpass", freq: 900, endFreq: 240, duration: 0.22, volume: 0.2 });
  },

  playFall() {
    this.playTone({ freq: 520, endFreq: 140, duration: 0.34, type: "sine", volume: 0.18 });
  },

  playTimeout() {
    this.playTone({ freq: 440, endFreq: 180, duration: 0.3, type: "triangle", volume: 0.18 });
    this.playTone({ freq: 330, endFreq: 110, duration: 0.36, type: "sine", volume: 0.15, delay: 0.1 });
  },

  playGameOver() {
    this.duckMusic(1400);
    const notes = [392.0, 349.23, 329.63, 261.63];
    notes.forEach((n, idx) => {
      this.playTone({
        freq: n,
        endFreq: n * 0.96,
        duration: idx === notes.length - 1 ? 0.35 : 0.14,
        type: "triangle",
        volume: 0.18,
        delay: 0.12 + idx * 0.12
      });
    });
  },

  playLevelComplete() {
    this.duckMusic(1400);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone({
        freq: n,
        endFreq: n * 1.01,
        duration: idx === notes.length - 1 ? 0.32 : 0.15,
        type: "triangle",
        volume: 0.2,
        delay: idx * 0.09
      });
    });
  },

  playVictory() {
    this.duckMusic(1800);
    const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.51];
    notes.forEach((n, idx) => {
      this.playTone({
        freq: n,
        duration: idx === notes.length - 1 ? 0.48 : 0.14,
        type: "triangle",
        volume: 0.2,
        delay: idx * 0.095
      });
    });
  }
};

/* ==========================================================================
   3. REUSABLE LEVEL CONFIGURATIONS (FOUR DISTINCT LEVELS)
   ========================================================================== */

const LEVEL_CONFIGS = [
  {
    id: 1,
    name: "Swing Training",
    subtitle: "Learn to attach, build momentum, and transfer across two linked swings.",
    difficulty: "Very Easy",
    worldWidth: 1280,
    timeLimit: null,
    parTime: 35,
    theme: {
      skyTop: "#38bdf8",
      skyBottom: "#bae6fd",
      sunColor: "#fde047",
      mountainFar: "#7dd3fc",
      mountainNear: "#4ade80",
      cliffColor: "#78553a",
      grassColor: "#22c55e",
      chasmTop: "rgba(14, 165, 233, 0.35)",
      chasmBottom: "#0369a1",
      hazardLabel: "WATER",
      cloudColor: "rgba(255, 255, 255, 0.9)",
      treeColor: "#15803d"
    },
    spawn: { x: 140, y: 452 },
    goal: { x: 1110, y: 470, label: "FINISH" },
    platforms: [
      { id: "l1_start", x: 40, y: 470, w: 280, h: 250, type: "solid" },
      { id: "l1_end", x: 960, y: 470, w: 280, h: 250, type: "goal" }
    ],
    swings: [
      { id: "l1_s1", x: 485, y: 150, length: 220, grabRadius: 160 },
      { id: "l1_s2", x: 795, y: 150, length: 220, grabRadius: 160 }
    ],
    collectibles: [
      { id: "l1_coin_1", type: "coin", x: 345, y: 416 },
      { id: "l1_coin_2", type: "coin", x: 570, y: 382 },
      { id: "l1_coin_3", type: "coin", x: 1005, y: 416 },
      { id: "l1_star", type: "star", x: 805, y: 368 },
      { id: "l1_gem", type: "gem", x: 925, y: 416 },
      { id: "l1_shield", type: "shield", x: 420, y: 302 },
      { id: "l1_booster", type: "booster", x: 665, y: 292 },
      { id: "l1_slowmo", type: "slowmo", x: 865, y: 288 }
    ],
    checkpoints: [{ id: "l1_checkpoint_1", x: 790, y: 370 }],
    portals: [],
    secretAreas: [],
    weather: { type: "clear", intensity: 0 },
    obstacles: [],
    rotatingObstacles: [],
    barriers: [],
    windZones: []
  },
  {
    id: 2,
    name: "Moving Blockers",
    subtitle: "Cross a sunset canyon with three linked swings and moving horizontal blockers.",
    difficulty: "Easy to Medium",
    worldWidth: 1850,
    timeLimit: null,
    parTime: 40,
    theme: {
      skyTop: "#7c2d12",
      skyBottom: "#fb923c",
      sunColor: "#fed7aa",
      mountainFar: "#c2410c",
      mountainNear: "#9a3412",
      cliffColor: "#7c2d12",
      grassColor: "#f59e0b",
      chasmTop: "rgba(249, 115, 22, 0.38)",
      chasmBottom: "#451a03",
      hazardLabel: "CANYON ABYSS",
      cloudColor: "rgba(255, 237, 213, 0.55)",
      treeColor: "#b45309"
    },
    spawn: { x: 130, y: 457 },
    goal: { x: 1660, y: 475, label: "CANYON EXIT" },
    platforms: [
      { id: "l2_start", x: 40, y: 475, w: 250, h: 245, type: "solid" },
      { id: "l2_end", x: 1510, y: 475, w: 300, h: 245, type: "goal" }
    ],
    swings: [
      { id: "l2_s1", x: 460, y: 145, length: 220, grabRadius: 152 },
      { id: "l2_s2", x: 840, y: 135, length: 225, grabRadius: 152 },
      { id: "l2_s3", x: 1220, y: 145, length: 220, grabRadius: 152 }
    ],
    obstacles: [
      { id: "l2_o1", baseX: 650, baseY: 315, w: 66, h: 32, moveAxis: "x", amplitude: 85, speed: 1.9, phase: 0 },
      { id: "l2_o2", baseX: 1030, baseY: 285, w: 70, h: 34, moveAxis: "x", amplitude: 95, speed: 2.2, phase: 1.6 },
      { id: "l2_o3", baseX: 1390, baseY: 350, w: 64, h: 32, moveAxis: "x", amplitude: 70, speed: 2.0, phase: 0.9 }
    ],
    collectibles: [
      { id: "l2_coin_1", type: "coin", x: 365, y: 415 },
      { id: "l2_coin_2", type: "coin", x: 750, y: 386 },
      { id: "l2_coin_3", type: "coin", x: 1460, y: 414 },
      { id: "l2_star", type: "star", x: 1120, y: 378 },
      { id: "l2_gem", type: "gem", x: 1450, y: 412 },
      { id: "l2_shield", type: "shield", x: 520, y: 286 },
      { id: "l2_booster", type: "booster", x: 1010, y: 228 },
      { id: "l2_slowmo", type: "slowmo", x: 1320, y: 274 }
    ],
    checkpoints: [{ id: "l2_checkpoint_1", x: 900, y: 390 }],
    portals: [
      { id: "l2_portal_a", x: 570, y: 365, to: { x: 1195, y: 390 }, color: "#38bdf8" },
      { id: "l2_portal_b", x: 1195, y: 390, to: { x: 570, y: 365 }, color: "#c084fc" }
    ],
    secretAreas: [],
    weather: { type: "rain", intensity: 0.48 },
    rotatingObstacles: [
      { id: "l2_rotor_1", x: 900, y: 320, radius: 25, speed: 1.5, phase: 0.4 }
    ],
    barriers: [],
    windZones: []
  },
  {
    id: 3,
    name: "Wind & Momentum",
    subtitle: "Ride alpine tailwinds, fight headwinds, and land on elevated floating platforms.",
    difficulty: "Medium",
    worldWidth: 2380,
    timeLimit: null,
    parTime: 48,
    theme: {
      skyTop: "#1e1b4b",
      skyBottom: "#38bdf8",
      sunColor: "#e0f2fe",
      mountainFar: "#3b82f6",
      mountainNear: "#1e3a8a",
      cliffColor: "#475569",
      grassColor: "#e2e8f0",
      chasmTop: "rgba(56, 189, 248, 0.35)",
      chasmBottom: "#0f172a",
      hazardLabel: "ICY GORGE",
      cloudColor: "rgba(224, 242, 254, 0.72)",
      treeColor: "#0f766e"
    },
    spawn: { x: 130, y: 482 },
    goal: { x: 2225, y: 375, label: "SUMMIT" },
    platforms: [
      { id: "l3_start", x: 40, y: 500, w: 230, h: 220, type: "solid" },
      { id: "l3_float1", x: 680, y: 390, w: 185, h: 32, type: "floating" },
      { id: "l3_vanish1", x: 1190, y: 445, w: 150, h: 26, type: "disappearing" },
      { id: "l3_secret_platform", x: 1140, y: 575, w: 200, h: 24, type: "secret" },
      { id: "l3_float2", baseX: 1610, baseY: 435, w: 185, h: 30, type: "moving", moveAxis: "x", amplitude: 70, speed: 1.45, phase: 0 },
      { id: "l3_end", x: 2110, y: 375, w: 230, h: 345, type: "goal" }
    ],
    swings: [
      { id: "l3_s1", x: 430, y: 150, length: 225, grabRadius: 152 },
      { id: "l3_s2", x: 1030, y: 120, length: 220, grabRadius: 152 },
      { id: "l3_s3", x: 1400, y: 130, length: 225, grabRadius: 152 },
      { id: "l3_s4", x: 1920, y: 120, length: 220, grabRadius: 152 }
    ],
    obstacles: [],
    collectibles: [
      { id: "l3_coin_1", type: "coin", x: 500, y: 368 },
      { id: "l3_coin_2", type: "coin", x: 940, y: 338 },
      { id: "l3_coin_3", type: "coin", x: 2055, y: 338 },
      { id: "l3_star", type: "star", x: 1480, y: 345 },
      { id: "l3_gem", type: "gem", x: 1900, y: 345 },
      { id: "l3_shield", type: "shield", x: 720, y: 306 },
      { id: "l3_booster", type: "booster", x: 1260, y: 250 },
      { id: "l3_slowmo", type: "slowmo", x: 1770, y: 292 },
      { id: "l3_secret_gem", type: "gem", x: 1240, y: 548, hidden: true }
    ],
    checkpoints: [{ id: "l3_checkpoint_1", x: 1280, y: 410 }],
    portals: [
      { id: "l3_portal_a", x: 925, y: 355, to: { x: 1820, y: 365 }, color: "#34d399" },
      { id: "l3_portal_b", x: 1820, y: 365, to: { x: 925, y: 355 }, color: "#38bdf8" }
    ],
    secretAreas: [
      { id: "l3_secret", x: 1110, y: 515, w: 270, h: 130, platformId: "l3_secret_platform", rewardId: "l3_secret_gem" }
    ],
    weather: { type: "fog", intensity: 0.24 },
    rotatingObstacles: [
      { id: "l3_rotor_1", x: 1330, y: 332, radius: 27, speed: 1.8, phase: 1.2 }
    ],
    barriers: [],
    windZones: [
      { id: "l3_w1", x: 860, y: 80, w: 420, h: 520, windX: 280, windY: -85, label: "TAILWIND" },
      { id: "l3_w2", x: 1380, y: 80, w: 360, h: 520, windX: -145, windY: 0, label: "HEADWIND" }
    ]
  },
  {
    id: 4,
    name: "The Ultimate Chain Swing",
    subtitle: "Master five connected swings, timed laser barriers, blockers, and storm winds.",
    difficulty: "Medium to Challenging",
    worldWidth: 2920,
    timeLimit: null,
    parTime: 58,
    theme: {
      skyTop: "#1a0b2e",
      skyBottom: "#9d174d",
      sunColor: "#fda4af",
      mountainFar: "#4c1d95",
      mountainNear: "#311042",
      cliffColor: "#332940",
      grassColor: "#c084fc",
      chasmTop: "rgba(244, 63, 94, 0.4)",
      chasmBottom: "#18041c",
      hazardLabel: "STORM CHASM",
      cloudColor: "rgba(244, 114, 182, 0.35)",
      treeColor: "#6d28d9"
    },
    spawn: { x: 125, y: 472 },
    goal: { x: 2720, y: 430, label: "CITADEL" },
    platforms: [
      { id: "l4_start", x: 40, y: 490, w: 220, h: 230, type: "solid" },
      { id: "l4_float1", baseX: 1090, baseY: 435, w: 165, h: 30, type: "moving", moveAxis: "y", amplitude: 45, speed: 1.5, phase: 0 },
      { id: "l4_vanish1", x: 2070, y: 460, w: 150, h: 26, type: "disappearing" },
      { id: "l4_secret_platform", x: 2015, y: 575, w: 200, h: 24, type: "secret" },
      { id: "l4_end", x: 2545, y: 430, w: 325, h: 290, type: "goal" }
    ],
    swings: [
      { id: "l4_s1", x: 415, y: 140, length: 220, grabRadius: 152 },
      { id: "l4_s2", x: 775, y: 125, length: 220, grabRadius: 152 },
      { id: "l4_s3", x: 1430, y: 130, length: 225, grabRadius: 152 },
      { id: "l4_s4", x: 1820, y: 120, length: 225, grabRadius: 152 },
      { id: "l4_s5", x: 2245, y: 105, length: 255, grabRadius: 160 }
    ],
    obstacles: [
      { id: "l4_o1", baseX: 595, baseY: 310, w: 64, h: 34, moveAxis: "x", amplitude: 80, speed: 2.15, phase: 0.3 },
      { id: "l4_o2", baseX: 1625, baseY: 280, w: 66, h: 34, moveAxis: "y", amplitude: 90, speed: 2.2, phase: 1.0 }
    ],
    collectibles: [
      { id: "l4_coin_1", type: "coin", x: 340, y: 420 },
      { id: "l4_coin_2", type: "coin", x: 875, y: 335 },
      { id: "l4_coin_3", type: "coin", x: 2495, y: 405 },
      { id: "l4_star", type: "star", x: 1460, y: 344 },
      { id: "l4_gem", type: "gem", x: 2350, y: 346 },
      { id: "l4_shield", type: "shield", x: 690, y: 270 },
      { id: "l4_booster", type: "booster", x: 1760, y: 225 },
      { id: "l4_slowmo", type: "slowmo", x: 2220, y: 250 },
      { id: "l4_secret_gem", type: "gem", x: 2120, y: 535, hidden: true }
    ],
    checkpoints: [{ id: "l4_checkpoint_1", x: 1830, y: 385 }],
    portals: [
      { id: "l4_portal_a", x: 1300, y: 370, to: { x: 2210, y: 330 }, color: "#38bdf8" },
      { id: "l4_portal_b", x: 2210, y: 330, to: { x: 1300, y: 370 }, color: "#fb7185" }
    ],
    secretAreas: [
      { id: "l4_secret", x: 1985, y: 510, w: 260, h: 135, platformId: "l4_secret_platform", rewardId: "l4_secret_gem" }
    ],
    weather: { type: "storm", intensity: 0.72 },
    boss: { id: "storm_warden", name: "Storm Warden", x: 2440, y: 340, radius: 48, health: 3, cycleDuration: 4.2, phase: 0.8 },
    rotatingObstacles: [
      { id: "l4_rotor_1", x: 1295, y: 330, radius: 28, speed: 2.1, phase: 0.7 },
      { id: "l4_rotor_2", x: 2150, y: 310, radius: 25, speed: 2.4, phase: 1.7 }
    ],
    barriers: [
      { id: "l4_b1", x: 965, y: 175, w: 24, h: 255, cycleDuration: 3.6, activeRatio: 0.38, phase: 0.2 },
      { id: "l4_b2", x: 2015, y: 170, w: 24, h: 250, cycleDuration: 3.5, activeRatio: 0.38, phase: 1.5 }
    ],
    windZones: [
      { id: "l4_w1", x: 1280, y: 80, w: 460, h: 520, windX: 270, windY: -70, label: "GALE BOOST" },
      { id: "l4_w2", x: 2060, y: 80, w: 380, h: 520, windX: -140, windY: 0, label: "HEADWIND" }
    ]
  }
];

/* ==========================================================================
   4. STRUCTURED STATE MANAGEMENT
   ========================================================================== */

const gameState = {
  status: "menu", // 'menu' | 'levels' | 'howto' | 'playing' | 'paused' | 'levelComplete' | 'gameover' | 'victory'
  currentLevelIndex: 0,
  unlockedLevel: 1,
  completedLevels: {},
  bestScores: {},
  bestTimes: {},
  totalScore: 0,
  levelScore: 0,
  levelCoins: 0,
  totalCoins: 0,
  achievements: {},
  selectedSkin: "explorer",
  timeTrialMode: false,
  windChallengesEnabled: true,
  checkpoint: null,
  timer: 0,
  worldTime: 0,
  cameraX: 0,
  soundEnabled: true,
  musicEnabled: true,
  sfxEnabled: true,
  musicVolume: 0.65,
  sfxVolume: 0.8,
  isTouchDevice: false,

  player: {
    x: 140,
    y: 452,
    previousX: 140,
    previousY: 452,
    vx: 0,
    vy: 0,
    radius: PHYSICS.PLAYER_RADIUS,
    facing: 1,
    grounded: false,
    onPlatform: null,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    attachedSwing: null,
    ropeLength: 200,
    lastSwingId: null,
    visitedSwings: new Set(),
    visitedPlatforms: new Set(),
    dodgedObstacles: new Set(),
    swingCount: 0,
    swingStreak: 0,
    animPhase: 0,
    landSquash: 0,
    landSquashVelocity: 0,
    bodyTilt: 0,
    poseJump: 0,
    poseFall: 0,
    poseSwing: 0,
    trailTimer: 0,
    shieldHitCooldown: 0,
    blinkTimer: 2.5
  },

  swings: [],
  platforms: [],
  obstacles: [],
  rotatingObstacles: [],
  barriers: [],
  windZones: [],
  collectibles: [],
  portals: [],
  portalCooldown: 0,
  secretAreas: [],
  weather: { type: "clear", intensity: 0 },
  boss: null,
  powerups: { shield: 0, booster: 0, slowmo: 0 },
  particles: [],
  playerTrail: [],
  popups: [],
  windStreaks: [],
  confetti: []
};

const inputState = {
  left: false,
  right: false,
  jumpPressed: false,
  grabPressed: false
};

/* ==========================================================================
   5. DOM REFERENCES & UI MANAGEMENT
   ========================================================================== */

const dom = {};

function cacheDomElements() {
  dom.canvas = document.getElementById("gameCanvas");
  dom.ctx = dom.canvas.getContext("2d");

  dom.hud = document.getElementById("hud");
  dom.hudLevel = document.getElementById("hud-level");
  dom.hudScore = document.getElementById("hud-score");
  dom.hudCoins = document.getElementById("hud-coins");
  dom.hudTimer = document.getElementById("hud-timer");
  dom.hudLevelName = document.getElementById("hud-level-name");
  dom.hudProgressPct = document.getElementById("hud-progress-pct");
  dom.hudProgressFill = document.getElementById("hud-progress-fill");
  dom.hudPowerups = document.getElementById("hud-powerups");
  dom.hudSwingStatus = document.getElementById("hud-swing-status");

  dom.btnHudAudio = document.getElementById("btn-hud-audio");
  dom.btnHudSound = document.getElementById("btn-hud-sound");
  dom.btnHudRestart = document.getElementById("btn-hud-restart");
  dom.btnHudPause = document.getElementById("btn-hud-pause");

  dom.hudAudioPopover = document.getElementById("hud-audio-popover");
  dom.btnHudAudioClose = document.getElementById("btn-hud-audio-close");

  dom.audioToggles = {
    music: [
      document.getElementById("btn-menu-music-toggle"),
      document.getElementById("btn-pause-music-toggle"),
      document.getElementById("btn-hud-music-toggle")
    ],
    sfx: [
      document.getElementById("btn-menu-sfx-toggle"),
      document.getElementById("btn-pause-sfx-toggle"),
      document.getElementById("btn-hud-sfx-toggle")
    ]
  };
  dom.audioSliders = {
    music: [
      document.getElementById("slider-menu-music"),
      document.getElementById("slider-pause-music"),
      document.getElementById("slider-hud-music")
    ],
    sfx: [
      document.getElementById("slider-menu-sfx"),
      document.getElementById("slider-pause-sfx"),
      document.getElementById("slider-hud-sfx")
    ]
  };
  dom.audioPctLabels = {
    music: [
      document.getElementById("val-menu-music"),
      document.getElementById("val-pause-music"),
      document.getElementById("val-hud-music")
    ],
    sfx: [
      document.getElementById("val-menu-sfx"),
      document.getElementById("val-pause-sfx"),
      document.getElementById("val-hud-sfx")
    ]
  };

  dom.contextHint = document.getElementById("context-hint");
  dom.feedbackBanner = document.getElementById("feedback-banner");
  dom.achievementNotice = document.getElementById("achievement-notification");

  dom.screens = {
    menu: document.getElementById("screen-menu"),
    levels: document.getElementById("screen-levels"),
    howto: document.getElementById("screen-howto"),
    settings: document.getElementById("screen-settings"),
    worldMap: document.getElementById("screen-world-map"),
    customize: document.getElementById("screen-customize"),
    paused: document.getElementById("screen-pause"),
    bossComplete: document.getElementById("screen-boss-complete"),
    levelComplete: document.getElementById("screen-complete"),
    gameover: document.getElementById("screen-gameover"),
    victory: document.getElementById("screen-victory")
  };

  dom.levelGrid = document.getElementById("level-grid");
  dom.worldGrid = document.getElementById("world-grid");
  dom.characterGrid = document.getElementById("character-grid");
  dom.bossHealth = document.getElementById("boss-health");
  dom.bossHealthFill = document.getElementById("boss-health-fill");
  dom.bossName = document.getElementById("boss-name");
  dom.bossPhase = document.getElementById("boss-phase");
  dom.pauseLevelLabel = document.getElementById("pause-level-label");
  dom.completeTitle = document.getElementById("complete-title");
  dom.completeScore = document.getElementById("complete-score");
  dom.completeTime = document.getElementById("complete-time");
  dom.completeTotal = document.getElementById("complete-total");
  dom.completeBestTime = document.getElementById("complete-best-time");
  dom.gameoverReason = document.getElementById("gameover-reason");
  dom.victoryScore = document.getElementById("victory-score");
  dom.victoryTime = document.getElementById("victory-time");

  dom.btnPlay = document.getElementById("btn-play");
  dom.btnContinue = document.getElementById("btn-continue");
  dom.btnLevels = document.getElementById("btn-levels");
  dom.btnHowto = document.getElementById("btn-howto");
  dom.btnSettings = document.getElementById("btn-settings");
  dom.btnWorldMap = document.getElementById("btn-world-map");
  dom.btnCustomize = document.getElementById("btn-customize");
  dom.btnTimeTrial = document.getElementById("btn-settings-time-trial");
  dom.btnWindChallenge = document.getElementById("btn-settings-wind");
  dom.btnMenuSound = document.getElementById("btn-menu-sound");
  dom.btnLevelsBack = document.getElementById("btn-levels-back");
  dom.btnHowtoBack = document.getElementById("btn-howto-back");
  dom.btnSettingsBack = document.getElementById("btn-settings-back");
  dom.btnWorldMapBack = document.getElementById("btn-world-map-back");
  dom.btnCustomizeBack = document.getElementById("btn-customize-back");
  dom.btnBossContinue = document.getElementById("btn-boss-continue");
  dom.btnResume = document.getElementById("btn-resume");
  dom.btnPauseRestart = document.getElementById("btn-pause-restart");
  dom.btnPauseMenu = document.getElementById("btn-pause-menu");
  dom.btnNextLevel = document.getElementById("btn-next-level");
  dom.btnCompleteReplay = document.getElementById("btn-complete-replay");
  dom.btnCompleteMenu = document.getElementById("btn-complete-menu");
  dom.btnRetry = document.getElementById("btn-retry");
  dom.btnGameoverMenu = document.getElementById("btn-gameover-menu");
  dom.btnPlayAgain = document.getElementById("btn-play-again");
  dom.btnVictoryLevels = document.getElementById("btn-victory-levels");
  dom.btnVictoryMenu = document.getElementById("btn-victory-menu");

  dom.mobileControls = document.getElementById("mobile-controls");
  dom.touchLeft = document.getElementById("touch-left");
  dom.touchRight = document.getElementById("touch-right");
  dom.touchJump = document.getElementById("touch-jump");
  dom.touchGrab = document.getElementById("touch-grab");
  dom.touchPause = document.getElementById("touch-pause");
}

function loadSavedProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (typeof data.unlockedLevel === "number") {
      gameState.unlockedLevel = Math.max(1, Math.min(4, data.unlockedLevel));
    }
    if (data.completedLevels && typeof data.completedLevels === "object") {
      gameState.completedLevels = data.completedLevels;
    }
    if (data.bestScores && typeof data.bestScores === "object") {
      gameState.bestScores = data.bestScores;
    }
    if (typeof data.totalCoins === "number") {
      gameState.totalCoins = Math.max(0, Math.floor(data.totalCoins));
    }
    if (data.bestTimes && typeof data.bestTimes === "object") {
      gameState.bestTimes = data.bestTimes;
    }
    if (data.achievements && typeof data.achievements === "object") {
      gameState.achievements = data.achievements;
    }
    if (typeof data.selectedSkin === "string") {
      gameState.selectedSkin = data.selectedSkin;
    }
    if (typeof data.timeTrialMode === "boolean") {
      gameState.timeTrialMode = data.timeTrialMode;
    }
    if (typeof data.windChallengesEnabled === "boolean") {
      gameState.windChallengesEnabled = data.windChallengesEnabled;
    }
    if (
      data.checkpoint &&
      Number.isInteger(data.checkpoint.levelId) &&
      data.checkpoint.levelId >= 1 &&
      data.checkpoint.levelId <= LEVEL_CONFIGS.length &&
      Number.isFinite(data.checkpoint.x) &&
      Number.isFinite(data.checkpoint.y)
    ) {
      gameState.checkpoint = data.checkpoint;
    }
    if (typeof data.soundEnabled === "boolean") {
      gameState.soundEnabled = data.soundEnabled;
    }
    if (typeof data.musicEnabled === "boolean") {
      gameState.musicEnabled = data.musicEnabled;
    } else {
      gameState.musicEnabled = gameState.soundEnabled;
    }
    if (typeof data.sfxEnabled === "boolean") {
      gameState.sfxEnabled = data.sfxEnabled;
    } else {
      gameState.sfxEnabled = gameState.soundEnabled;
    }
    if (typeof data.musicVolume === "number") {
      gameState.musicVolume = Math.max(0, Math.min(1, data.musicVolume));
    }
    if (typeof data.sfxVolume === "number") {
      gameState.sfxVolume = Math.max(0, Math.min(1, data.sfxVolume));
    }
    gameState.soundEnabled = gameState.musicEnabled || gameState.sfxEnabled;
    if (!CHARACTER_SKINS.some((skin) => skin.id === gameState.selectedSkin && skin.unlockCoins <= gameState.totalCoins)) {
      gameState.selectedSkin = "explorer";
    }
    SoundManager.musicEnabled = gameState.musicEnabled;
    SoundManager.sfxEnabled = gameState.sfxEnabled;
    SoundManager.musicVolume = gameState.musicVolume;
    SoundManager.sfxVolume = gameState.sfxVolume;
    SoundManager.enabled = gameState.soundEnabled;
  } catch {
    // Ignore storage errors gracefully
  }
}

function saveProgress() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        unlockedLevel: gameState.unlockedLevel,
        completedLevels: gameState.completedLevels,
        bestScores: gameState.bestScores,
        bestTimes: gameState.bestTimes,
        totalCoins: gameState.totalCoins,
        achievements: gameState.achievements,
        selectedSkin: gameState.selectedSkin,
        timeTrialMode: gameState.timeTrialMode,
        windChallengesEnabled: gameState.windChallengesEnabled,
        checkpoint: gameState.checkpoint,
        soundEnabled: gameState.soundEnabled,
        musicEnabled: gameState.musicEnabled,
        sfxEnabled: gameState.sfxEnabled,
        musicVolume: gameState.musicVolume,
        sfxVolume: gameState.sfxVolume
      })
    );
  } catch {
    // Ignore storage errors gracefully
  }
}

function setScreen(status) {
  gameState.status = status;
  // Phase 23: restart overlay entrance animation on every transition
  Object.values(dom.screens).forEach((el) => {
    if (el) el.classList.remove("screen-transitioning");
  });

  Object.entries(dom.screens).forEach(([key, el]) => {
    if (el) {
      el.classList.toggle("active", key === status);
      if (key === status) {
        el.classList.add("screen-transitioning");
        void el.offsetWidth;
        el.classList.remove("screen-transitioning");
      }
    }
  });

  const inGameplayView =
    status === "playing" ||
    status === "paused" ||
    status === "bossComplete" ||
    status === "levelComplete" ||
    status === "gameover" ||
    status === "victory";

  dom.hud.classList.toggle("hidden", !inGameplayView);
  dom.contextHint.classList.toggle("hidden", status !== "playing");
  if (status !== "playing" && dom.hudAudioPopover) {
    dom.hudAudioPopover.classList.add("hidden");
  }
  updateMobileControlsVisibility();

  const levelNum = (LEVEL_CONFIGS[gameState.currentLevelIndex] && LEVEL_CONFIGS[gameState.currentLevelIndex].id) || 1;
  if (status === "playing") {
    SoundManager.setMusicState("playing", levelNum);
  } else if (status === "paused") {
    SoundManager.setMusicState("paused", levelNum);
  } else if (status === "victory" || status === "levelComplete" || status === "bossComplete") {
    SoundManager.setMusicState("victory", levelNum);
  } else if (status === "gameover") {
    SoundManager.setMusicState("stopped", levelNum);
  } else {
    SoundManager.setMusicState("menu", levelNum);
  }
}

function updateMobileControlsVisibility() {
  const showControls =
    gameState.status === "playing" &&
    (gameState.isTouchDevice || window.innerWidth <= 920);
  dom.mobileControls.classList.toggle("hidden", !showControls);
}

function updateSoundButtons() {
  const anyOn = gameState.musicEnabled || gameState.sfxEnabled;
  gameState.soundEnabled = anyOn;

  dom.btnMenuSound.textContent = anyOn ? "🔊 Sound: ON" : "🔇 Sound: OFF";
  dom.btnHudSound.textContent = anyOn ? "🔊" : "🔇";

  const musicPct = Math.round(gameState.musicVolume * 100);
  const sfxPct = Math.round(gameState.sfxVolume * 100);

  if (dom.audioToggles) {
    dom.audioToggles.music.forEach((btn) => {
      if (!btn) return;
      btn.textContent = gameState.musicEnabled ? "🎵 Music: ON" : "🎵 Music: OFF";
      btn.classList.toggle("is-off", !gameState.musicEnabled);
    });
    dom.audioToggles.sfx.forEach((btn) => {
      if (!btn) return;
      btn.textContent = gameState.sfxEnabled ? "🔊 SFX: ON" : "🔇 SFX: OFF";
      btn.classList.toggle("is-off", !gameState.sfxEnabled);
    });
  }

  if (dom.audioSliders) {
    dom.audioSliders.music.forEach((slider) => {
      if (slider) slider.value = String(musicPct);
    });
    dom.audioSliders.sfx.forEach((slider) => {
      if (slider) slider.value = String(sfxPct);
    });
  }

  if (dom.audioPctLabels) {
    dom.audioPctLabels.music.forEach((lbl) => {
      if (lbl) lbl.textContent = `${musicPct}%`;
    });
    dom.audioPctLabels.sfx.forEach((lbl) => {
      if (lbl) lbl.textContent = `${sfxPct}%`;
    });
  }

  dom.btnTimeTrial.textContent = `⏱ Time Trial: ${gameState.timeTrialMode ? "ON" : "OFF"}`;
  dom.btnTimeTrial.setAttribute("aria-pressed", String(gameState.timeTrialMode));
  dom.btnWindChallenge.textContent = `🌬 Wind Challenge: ${gameState.windChallengesEnabled ? "ON" : "OFF"}`;
  dom.btnWindChallenge.setAttribute("aria-pressed", String(gameState.windChallengesEnabled));
}

let feedbackTimerId = null;
let achievementQueue = [];
let achievementTimerId = null;
function showFeedbackBanner(text, type = "good") {
  dom.feedbackBanner.textContent = text;
  dom.feedbackBanner.className = `feedback-banner ${type}`;
  clearTimeout(feedbackTimerId);
  feedbackTimerId = setTimeout(() => {
    dom.feedbackBanner.classList.add("hidden");
  }, 1800);
}

function showNextAchievementNotice() {
  if (!dom.achievementNotice || achievementQueue.length === 0) {
    achievementTimerId = null;
    return;
  }

  const achievement = achievementQueue.shift();
  dom.achievementNotice.textContent = `🏅 Achievement Unlocked — ${achievement.title}`;
  dom.achievementNotice.classList.remove("hidden");
  dom.achievementNotice.classList.add("visible");
  achievementTimerId = setTimeout(() => {
    dom.achievementNotice.classList.remove("visible");
    dom.achievementNotice.classList.add("hidden");
    achievementTimerId = setTimeout(showNextAchievementNotice, 240);
  }, 2600);
}

function unlockAchievement(id) {
  if (gameState.achievements[id] || !ACHIEVEMENTS[id]) return;

  gameState.achievements[id] = true;
  saveProgress();
  SoundManager.playAchievement();
  achievementQueue.push(ACHIEVEMENTS[id]);
  if (!achievementTimerId) showNextAchievementNotice();
}

function renderLevelSelection() {
  dom.levelGrid.innerHTML = "";
  LEVEL_CONFIGS.forEach((cfg, idx) => {
    const unlocked = cfg.id <= gameState.unlockedLevel;
    const completed = Boolean(gameState.completedLevels[cfg.id]);
    const best = gameState.bestScores[cfg.id] || 0;
    const bestTime = Number(gameState.bestTimes[cfg.id]) || 0;

    const card = document.createElement("div");
    card.className = `level-card ${unlocked ? "unlocked" : "locked"}`;

    const statusClass = completed ? "done" : unlocked ? "open" : "locked";
    const statusText = completed ? "✓ Completed" : unlocked ? "Unlocked" : "🔒 Locked";

    card.innerHTML = `
      <div class="level-card-top">
        <span class="level-num">LEVEL ${cfg.id} • ${cfg.difficulty.toUpperCase()}</span>
        <span class="level-status ${statusClass}">${statusText}</span>
      </div>
      <h3>${cfg.name}</h3>
      <p>${cfg.subtitle}</p>
      <div class="level-meta">
        <span>${best > 0 ? `Best: ${best} pts` : "Not scored yet"}${bestTime > 0 ? ` · ${bestTime.toFixed(1)}s` : ""}</span>
        <button class="btn btn-small ${unlocked ? "btn-primary" : "btn-outline"}" type="button" ${
      unlocked ? "" : "disabled"
    }>${unlocked ? "Play" : "Locked"}</button>
      </div>
    `;

    const playBtn = card.querySelector("button");
    if (unlocked) {
      playBtn.addEventListener("click", () => {
        SoundManager.playLevelSelect();
        startLevel(idx, idx === 0);
      });
    }
    dom.levelGrid.appendChild(card);
  });
}

function renderWorldMap() {
  dom.worldGrid.innerHTML = "";
  LEVEL_CONFIGS.forEach((cfg, idx) => {
    const world = WORLD_CONFIGS[idx];
    const unlocked = cfg.id <= gameState.unlockedLevel;
    const complete = Boolean(gameState.completedLevels[cfg.id]);
    const bestTime = Number(gameState.bestTimes[cfg.id]) || 0;
    const card = document.createElement("button");
    card.type = "button";
    card.className = `world-card ${unlocked ? "unlocked" : "locked"}`;
    card.disabled = !unlocked;
    card.style.setProperty("--world-accent", world.accent);
    card.innerHTML = `
      <span class="world-kicker">WORLD ${cfg.id} ${complete ? "• CLEARED" : ""}</span>
      <strong>${world.name}</strong>
      <span>${world.region}</span>
      <span class="world-progress">${complete ? "100% explored" : unlocked ? "Ready to explore" : "🔒 Complete the previous world"}</span>
      <span class="world-best">Best: ${gameState.bestScores[cfg.id] || 0} pts · ${bestTime > 0 ? `${bestTime.toFixed(1)}s` : "No time yet"}</span>
    `;
    if (unlocked) {
      card.addEventListener("click", () => {
        SoundManager.playLevelSelect();
        startLevel(idx, false);
      });
    }
    dom.worldGrid.appendChild(card);
  });
}

function renderCharacterSelection() {
  dom.characterGrid.innerHTML = "";
  CHARACTER_SKINS.forEach((skin) => {
    const unlocked = gameState.totalCoins >= skin.unlockCoins;
    const selected = gameState.selectedSkin === skin.id;
    const card = document.createElement("div");
    card.className = `skin-card ${selected ? "selected" : ""} ${unlocked ? "" : "locked"}`;
    card.innerHTML = `
      <div class="skin-preview" style="--suit-start:${skin.suitStart};--suit-end:${skin.suitEnd};--scarf:${skin.scarf}">
        <span class="skin-helmet"></span><span class="skin-body"></span><span class="skin-scarf"></span>
      </div>
      <h3>${skin.name}</h3>
      <p>${unlocked ? (selected ? "Currently equipped" : "Explorer suit") : `Unlock at ${skin.unlockCoins} coins`}</p>
      <button class="btn btn-small ${unlocked ? (selected ? "btn-primary" : "btn-secondary") : "btn-outline"}" type="button" ${unlocked ? "" : "disabled"}>
        ${unlocked ? (selected ? "Equipped" : "Equip") : `🔒 ${skin.unlockCoins - gameState.totalCoins} more`}
      </button>
    `;
    const selectButton = card.querySelector("button");
    if (unlocked) {
      selectButton.addEventListener("click", () => {
        gameState.selectedSkin = skin.id;
        saveProgress();
        SoundManager.playClick();
        renderCharacterSelection();
      });
    }
    dom.characterGrid.appendChild(card);
  });
}

/* ==========================================================================
   6. LEVEL INITIALIZATION & SCORE MANAGEMENT
   ========================================================================== */

function getCurrentConfig() {
  return LEVEL_CONFIGS[gameState.currentLevelIndex];
}

function loadLevel(levelIndex, resumeCheckpoint = false) {
  gameState.currentLevelIndex = levelIndex;
  const cfg = getCurrentConfig();
  const savedCheckpoint =
    resumeCheckpoint && gameState.checkpoint && gameState.checkpoint.levelId === cfg.id
      ? gameState.checkpoint
      : { levelId: cfg.id, id: "spawn", x: cfg.spawn.x, y: cfg.spawn.y };

  gameState.levelScore = 0;
  gameState.levelCoins = 0;
  gameState.timer = 0;
  gameState.worldTime = 0;
  gameState.cameraX = 0;
  gameState.particles = [];
  gameState.playerTrail = [];
  gameState.popups = [];
  gameState.confetti = [];

  // Initialize platforms
  gameState.platforms = cfg.platforms.map((p) => ({
    ...p,
    x: p.baseX !== undefined ? p.baseX : p.x,
    y: p.baseY !== undefined ? p.baseY : p.y,
    prevX: p.baseX !== undefined ? p.baseX : p.x,
    prevY: p.baseY !== undefined ? p.baseY : p.y,
    dx: 0,
    dy: 0,
    disappearState: p.type === "disappearing" ? "solid" : null,
    disappearTimer: 0,
    revealed: p.type !== "secret"
  }));

  // Initialize swings
  gameState.swings = cfg.swings.map((s, idx) => ({
    ...s,
    index: idx,
    idleAngle: Math.sin(idx * 1.4) * 0.14,
    idleAngVel: 0,
    cooldown: 0
  }));

  // Initialize moving obstacles
  gameState.obstacles = cfg.obstacles.map((o) => ({
    ...o,
    x: o.baseX,
    y: o.baseY
  }));
  gameState.rotatingObstacles = (cfg.rotatingObstacles || []).map((o) => ({ ...o }));
  gameState.collectibles = (cfg.collectibles || []).map((item, index) => ({
    ...item,
    radius: item.radius || 14,
    bobPhase: index * 1.37,
    collected: false,
    revealed: !item.hidden
  }));
  gameState.portals = (cfg.portals || []).map((portal) => ({ ...portal }));
  gameState.portalCooldown = 0;
  gameState.secretAreas = (cfg.secretAreas || []).map((area) => ({ ...area, revealed: false }));
  gameState.weather = cfg.weather || { type: "clear", intensity: 0 };
  gameState.boss = cfg.boss
    ? {
        ...cfg.boss,
        baseY: cfg.boss.y,
        healthLeft: cfg.boss.health,
        vulnerable: false,
        defeated: false,
        hitCooldown: 0
      }
    : null;
  gameState.powerups = { shield: 0, booster: 0, slowmo: 0 };
  gameState.checkpoint = savedCheckpoint;

  // Initialize timed barriers
  gameState.barriers = cfg.barriers.map((b) => ({
    ...b,
    state: "open" // 'open' | 'warning' | 'active'
  }));

  // Initialize wind zones and ambient wind streaks
  gameState.windZones = cfg.windZones.map((w) => ({ ...w }));
  gameState.windStreaks = [];
  cfg.windZones.forEach((wz) => {
    for (let i = 0; i < 18; i++) {
      gameState.windStreaks.push({
        zoneId: wz.id,
        x: wz.x + Math.random() * wz.w,
        y: wz.y + Math.random() * wz.h,
        len: 28 + Math.random() * 40,
        speedScale: 0.75 + Math.random() * 0.55
      });
    }
  });

  // Reset player
  const p = gameState.player;
  p.x = savedCheckpoint.x;
  p.y = savedCheckpoint.y;
  p.previousX = p.x;
  p.previousY = p.y;
  p.vx = 0;
  p.vy = 0;
  p.facing = 1;
  p.grounded = false;
  p.onPlatform = null;
  p.coyoteTimer = 0;
  p.jumpBufferTimer = 0;
  p.attachedSwing = null;
  p.ropeLength = 200;
  p.lastSwingId = null;
  p.visitedSwings = new Set();
  p.visitedPlatforms = new Set([cfg.platforms[0].id]);
  p.dodgedObstacles = new Set();
  p.swingCount = 0;
  p.swingStreak = 0;
  p.animPhase = 0;
  p.landSquash = 0;
  p.landSquashVelocity = 0;
  p.bodyTilt = 0;
  p.poseJump = 0;
  p.poseFall = 0;
  p.poseSwing = 0;
  p.trailTimer = 0;
  p.shieldHitCooldown = 0;

  // Reset transient inputs
  inputState.jumpPressed = false;
  inputState.grabPressed = false;

  updateHUD();
}

function startLevel(levelIndex, resetTotalScore = false, resumeCheckpoint = false) {
  if (resetTotalScore) {
    gameState.totalScore = 0;
  }
  loadLevel(levelIndex, resumeCheckpoint);
  dom.btnContinue.classList.toggle("hidden", gameState.checkpoint.id === "spawn");
  saveProgress();
  setScreen("playing");
  const cfg = getCurrentConfig();
  showFeedbackBanner(`Level ${cfg.id}: ${cfg.name}`, "good");
}

function restartCurrentLevel() {
  SoundManager.playRestart();
  loadLevel(gameState.currentLevelIndex);
  dom.btnContinue.classList.toggle("hidden", gameState.checkpoint.id === "spawn");
  saveProgress();
  setScreen("playing");
  showFeedbackBanner("Level Restarted", "good");
}

function resumeFromCheckpoint() {
  SoundManager.playRestart();
  loadLevel(gameState.currentLevelIndex, true);
  dom.btnContinue.classList.toggle("hidden", gameState.checkpoint.id === "spawn");
  setScreen("playing");
  showFeedbackBanner("Checkpoint Restored", "good");
}

function awardScore(points, label = "", worldX = null, worldY = null) {
  if (points <= 0) return;
  const boosted = gameState.powerups.booster > 0;
  const awardedPoints = Math.round(points * (boosted ? 2 : 1));
  gameState.levelScore += awardedPoints;
  gameState.totalScore += awardedPoints;
  if (label && label !== "Attached!") {
    SoundManager.playReward();
  }
  if (worldX !== null && worldY !== null && label) {
    gameState.popups.push({
      x: worldX,
      y: worldY - 26,
      text: `+${awardedPoints} ${label}${boosted ? " ×2" : ""}`,
      life: 1.05,
      maxLife: 1.05
    });
  }
}

function updatePowerupTimers(dt) {
  for (const id of Object.keys(gameState.powerups)) {
    gameState.powerups[id] = Math.max(0, gameState.powerups[id] - dt);
  }
  gameState.player.shieldHitCooldown = Math.max(0, (gameState.player.shieldHitCooldown || 0) - dt);
  gameState.portalCooldown = Math.max(0, gameState.portalCooldown - dt);
}

function checkCollectibleCollisions() {
  const p = gameState.player;
  for (const item of gameState.collectibles) {
    if (item.collected || (item.hidden && !item.revealed) || Math.hypot(p.x - item.x, p.y - item.y) > p.radius + item.radius + 5) continue;

    item.collected = true;
    const powerup = Object.prototype.hasOwnProperty.call(POWERUP_DURATIONS, item.type);
    const points = item.type === "coin" ? 100 : item.type === "star" ? 250 : item.type === "gem" ? 500 : 150;
    const labels = {
      coin: "Coin",
      star: "Star",
      gem: "Gem",
      shield: "Shield",
      booster: "Score Boost",
      slowmo: "Slow Motion"
    };

    if (item.type === "coin") {
      gameState.levelCoins += 1;
      gameState.totalCoins += 1;
      if (gameState.totalCoins >= 10) unlockAchievement("coinCollector");
      saveProgress();
    }

    awardScore(points, labels[item.type] || "Reward", item.x, item.y);
    const color = item.type === "coin" ? "#fbbf24" : item.type === "star" ? "#fde68a" : "#c084fc";
    spawnParticles(item.x, item.y, color, 12, 125);

    if (powerup) {
      gameState.powerups[item.type] = Math.max(gameState.powerups[item.type], POWERUP_DURATIONS[item.type]);
      SoundManager.playPowerup();
      showFeedbackBanner(`${labels[item.type]} active!`, "good");
    }
  }
}

function blockHazardWithShield(x, y) {
  const p = gameState.player;
  if (gameState.powerups.shield <= 0) return false;

  if (p.shieldHitCooldown <= 0) {
    p.shieldHitCooldown = 0.32;
    spawnSwingSparks(x, y, "#7dd3fc");
    SoundManager.playShieldBlock();
    showFeedbackBanner("Shield absorbed the hit!", "good");
  }
  return true;
}

function spawnParticles(x, y, color, count = 10, speed = 150) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const spd = (0.35 + Math.random() * 0.75) * speed;
    gameState.particles.push({
      x,
      y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd - 40,
      size: 3 + Math.random() * 4,
      color,
      life: 0.45 + Math.random() * 0.35,
      maxLife: 0.8
    });
  }
}

function spawnSwingSparks(x, y, color) {
  gameState.particles.push({
    x,
    y,
    vx: 0,
    vy: 0,
    size: 7,
    color,
    life: 0.24,
    maxLife: 0.24,
    shape: "ring"
  });

  for (let i = 0; i < 7; i++) {
    const angle = (Math.PI * 2 * i) / 7 + Math.random() * 0.25;
    const speed = 75 + Math.random() * 95;
    gameState.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 2 + Math.random() * 1.5,
      color,
      life: 0.2 + Math.random() * 0.1,
      maxLife: 0.3,
      shape: "spark"
    });
  }
}

function updatePlayerAnimation(dt) {
  const p = gameState.player;
  const airborne = !p.grounded && !p.attachedSwing;
  const targets = {
    jump: airborne && p.vy < -45 ? 1 : 0,
    fall: airborne && p.vy > 45 ? 1 : 0,
    swing: p.attachedSwing ? 1 : 0
  };
  const blend = 1 - Math.exp(-dt * 13);

  p.poseJump += (targets.jump - p.poseJump) * blend;
  p.poseFall += (targets.fall - p.poseFall) * blend;
  p.poseSwing += (targets.swing - p.poseSwing) * blend;

  let targetTilt = 0;
  if (p.attachedSwing) {
    const dx = p.x - p.attachedSwing.x;
    const dy = p.y - p.attachedSwing.y;
    targetTilt = -Math.atan2(dx, dy) * 0.62 + Math.atan2(p.vy, p.vx || 0.001) * 0.1;
    targetTilt = Math.max(-0.85, Math.min(0.85, targetTilt));
  } else if (airborne) {
    targetTilt = Math.max(-0.38, Math.min(0.38, p.vx * 0.00045 + p.vy * 0.00008));
  }
  const angleDelta = Math.atan2(Math.sin(targetTilt - p.bodyTilt), Math.cos(targetTilt - p.bodyTilt));
  p.bodyTilt += angleDelta * (1 - Math.exp(-dt * 15));

  p.landSquashVelocity -= (p.landSquash * 105 + p.landSquashVelocity * 19) * dt;
  p.landSquash += p.landSquashVelocity * dt;
  p.landSquash = Math.max(-0.07, Math.min(0.22, p.landSquash));
  if (Math.abs(p.landSquash) < 0.001 && Math.abs(p.landSquashVelocity) < 0.01) {
    p.landSquash = 0;
    p.landSquashVelocity = 0;
  }
}

function updatePlayerTrail(dt) {
  const p = gameState.player;
  const speed = Math.hypot(p.vx, p.vy);
  const active = (p.attachedSwing && speed > 120) || (!p.grounded && speed > 360);
  p.trailTimer = Math.max(0, p.trailTimer - dt);

  if (active && p.trailTimer === 0) {
    gameState.playerTrail.push({
      x: p.x - p.vx * 0.055,
      y: p.y - p.vy * 0.055,
      angle: Math.atan2(p.vy, p.vx),
      life: 0.2,
      maxLife: 0.2,
      color: p.attachedSwing ? "#5eead4" : "#7dd3fc",
      size: 9 + Math.min(5, speed * 0.006)
    });
    if (gameState.playerTrail.length > 7) gameState.playerTrail.shift();
    p.trailTimer = 0.035;
  }

  for (let i = gameState.playerTrail.length - 1; i >= 0; i--) {
    gameState.playerTrail[i].life -= dt;
    if (gameState.playerTrail[i].life <= 0) gameState.playerTrail.splice(i, 1);
  }
}

/* ==========================================================================
   7. KEYBOARD & MOBILE TOUCH CONTROLS
   ========================================================================== */

function setupKeyboardControls() {
  window.addEventListener("keydown", (e) => {
    const code = e.code;

    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(code)) {
      if (gameState.status === "playing" || gameState.status === "paused") {
        e.preventDefault();
      }
    }

    if (code === "ArrowLeft" || code === "KeyA") {
      inputState.left = true;
    }
    if (code === "ArrowRight" || code === "KeyD") {
      inputState.right = true;
    }

    if (!e.repeat) {
      if (code === "Space") {
        if (gameState.status === "playing") {
          inputState.jumpPressed = true;
        }
      } else if (code === "KeyE") {
        if (gameState.status === "playing") {
          inputState.grabPressed = true;
        }
      } else if (code === "KeyP") {
        if (gameState.status === "playing") {
          pauseGame();
        } else if (gameState.status === "paused") {
          resumeGame();
        }
      } else if (code === "KeyR") {
        if (gameState.status === "playing" || gameState.status === "paused" || gameState.status === "gameover") {
          restartCurrentLevel();
        }
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    const code = e.code;
    if (code === "ArrowLeft" || code === "KeyA") {
      inputState.left = false;
    }
    if (code === "ArrowRight" || code === "KeyD") {
      inputState.right = false;
    }
  });

  window.addEventListener("blur", () => {
    inputState.left = false;
    inputState.right = false;
  });
}

function bindHoldButton(btn, onChange) {
  const press = (e) => {
    e.preventDefault();
    gameState.isTouchDevice = true;
    btn.classList.add("pressed");
    onChange(true);
  };
  const release = (e) => {
    e.preventDefault();
    btn.classList.remove("pressed");
    onChange(false);
  };

  btn.addEventListener("pointerdown", press);
  btn.addEventListener("pointerup", release);
  btn.addEventListener("pointercancel", release);
  btn.addEventListener("pointerleave", release);
}

function setupMobileControls() {
  if ("ontouchstart" in window || navigator.maxTouchPoints > 0) {
    gameState.isTouchDevice = true;
  }

  bindHoldButton(dom.touchLeft, (active) => {
    inputState.left = active;
  });
  bindHoldButton(dom.touchRight, (active) => {
    inputState.right = active;
  });

  dom.touchJump.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    gameState.isTouchDevice = true;
    dom.touchJump.classList.add("pressed");
    if (gameState.status === "playing") {
      inputState.jumpPressed = true;
    }
  });
  dom.touchJump.addEventListener("pointerup", () => dom.touchJump.classList.remove("pressed"));
  dom.touchJump.addEventListener("pointercancel", () => dom.touchJump.classList.remove("pressed"));

  dom.touchGrab.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    gameState.isTouchDevice = true;
    dom.touchGrab.classList.add("pressed");
    if (gameState.status === "playing") {
      inputState.grabPressed = true;
    }
  });
  dom.touchGrab.addEventListener("pointerup", () => dom.touchGrab.classList.remove("pressed"));
  dom.touchGrab.addEventListener("pointercancel", () => dom.touchGrab.classList.remove("pressed"));

  dom.touchPause.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (gameState.status === "playing") pauseGame();
    else if (gameState.status === "paused") resumeGame();
  });

  window.addEventListener("resize", updateMobileControlsVisibility);
}

function setupMenuButtons() {
  const toggleSound = () => {
    const next = !(gameState.musicEnabled || gameState.sfxEnabled);
    gameState.soundEnabled = next;
    gameState.musicEnabled = next;
    gameState.sfxEnabled = next;
    SoundManager.setEnabled(next);
    updateSoundButtons();
    saveProgress();
  };

  const toggleMusic = () => {
    gameState.musicEnabled = !gameState.musicEnabled;
    SoundManager.setMusicEnabled(gameState.musicEnabled);
    SoundManager.playClick();
    updateSoundButtons();
    saveProgress();
  };

  const toggleSfx = () => {
    gameState.sfxEnabled = !gameState.sfxEnabled;
    SoundManager.setSfxEnabled(gameState.sfxEnabled);
    updateSoundButtons();
    saveProgress();
  };

  const onMusicSlider = (e) => {
    const val = Math.max(0, Math.min(1, Number(e.target.value) / 100));
    gameState.musicVolume = val;
    SoundManager.setMusicVolume(val);
    updateSoundButtons();
    saveProgress();
  };

  const onSfxSlider = (e) => {
    const val = Math.max(0, Math.min(1, Number(e.target.value) / 100));
    gameState.sfxVolume = val;
    SoundManager.setSfxVolume(val);
    updateSoundButtons();
    saveProgress();
  };

  dom.audioToggles.music.forEach((btn) => btn && btn.addEventListener("click", toggleMusic));
  dom.audioToggles.sfx.forEach((btn) => btn && btn.addEventListener("click", toggleSfx));
  dom.audioSliders.music.forEach((sl) => sl && sl.addEventListener("input", onMusicSlider));
  dom.audioSliders.sfx.forEach((sl) => sl && sl.addEventListener("input", onSfxSlider));

  if (dom.btnHudAudio) {
    dom.btnHudAudio.addEventListener("click", () => {
      SoundManager.playClick();
      dom.hudAudioPopover.classList.toggle("hidden");
    });
  }
  if (dom.btnHudAudioClose) {
    dom.btnHudAudioClose.addEventListener("click", () => {
      SoundManager.playClick();
      dom.hudAudioPopover.classList.add("hidden");
    });
  }

  dom.btnPlay.addEventListener("click", () => {
    SoundManager.playStart();
    startLevel(0, true);
  });

  dom.btnContinue.addEventListener("click", () => {
    if (!gameState.checkpoint) return;
    SoundManager.playStart();
    startLevel(gameState.checkpoint.levelId - 1, false, true);
  });

  dom.btnLevels.addEventListener("click", () => {
    SoundManager.playLevelSelect();
    renderLevelSelection();
    setScreen("levels");
  });

  dom.btnHowto.addEventListener("click", () => {
    SoundManager.playClick();
    setScreen("howto");
  });

  dom.btnSettings.addEventListener("click", () => {
    SoundManager.playClick();
    setScreen("settings");
  });

  dom.btnWorldMap.addEventListener("click", () => {
    SoundManager.playLevelSelect();
    renderWorldMap();
    setScreen("worldMap");
  });

  dom.btnCustomize.addEventListener("click", () => {
    SoundManager.playClick();
    renderCharacterSelection();
    setScreen("customize");
  });

  dom.btnTimeTrial.addEventListener("click", () => {
    gameState.timeTrialMode = !gameState.timeTrialMode;
    SoundManager.playClick();
    updateSoundButtons();
    saveProgress();
  });

  dom.btnWindChallenge.addEventListener("click", () => {
    gameState.windChallengesEnabled = !gameState.windChallengesEnabled;
    SoundManager.playClick();
    updateSoundButtons();
    saveProgress();
  });

  dom.btnMenuSound.addEventListener("click", toggleSound);
  dom.btnHudSound.addEventListener("click", toggleSound);

  dom.btnLevelsBack.addEventListener("click", () => {
    SoundManager.playClick();
    setScreen("menu");
  });

  dom.btnHowtoBack.addEventListener("click", () => {
    SoundManager.playClick();
    setScreen("menu");
  });

  dom.btnSettingsBack.addEventListener("click", () => {
    SoundManager.playClick();
    setScreen("menu");
  });

  dom.btnWorldMapBack.addEventListener("click", () => {
    SoundManager.playClick();
    setScreen("menu");
  });

  dom.btnCustomizeBack.addEventListener("click", () => {
    SoundManager.playClick();
    setScreen("menu");
  });

  dom.btnHudPause.addEventListener("click", () => {
    if (gameState.status === "playing") pauseGame();
  });
  dom.btnHudRestart.addEventListener("click", restartCurrentLevel);

  dom.btnResume.addEventListener("click", resumeGame);
  dom.btnBossContinue.addEventListener("click", () => {
    if (gameState.status !== "bossComplete") return;
    SoundManager.playResume();
    setScreen("playing");
  });
  dom.btnPauseRestart.addEventListener("click", restartCurrentLevel);
  dom.btnPauseMenu.addEventListener("click", () => {
    SoundManager.playClick();
    setScreen("menu");
  });

  dom.btnNextLevel.addEventListener("click", () => {
    SoundManager.playClick();
    const nextIdx = gameState.currentLevelIndex + 1;
    if (nextIdx < LEVEL_CONFIGS.length) {
      startLevel(nextIdx, false);
    }
  });
  dom.btnCompleteReplay.addEventListener("click", restartCurrentLevel);
  dom.btnCompleteMenu.addEventListener("click", () => {
    SoundManager.playClick();
    setScreen("menu");
  });

  dom.btnRetry.addEventListener("click", resumeFromCheckpoint);
  dom.btnGameoverMenu.addEventListener("click", () => {
    SoundManager.playClick();
    setScreen("menu");
  });

  dom.btnPlayAgain.addEventListener("click", () => {
    SoundManager.playStart();
    startLevel(0, true);
  });
  dom.btnVictoryLevels.addEventListener("click", () => {
    SoundManager.playClick();
    renderLevelSelection();
    setScreen("levels");
  });
  dom.btnVictoryMenu.addEventListener("click", () => {
    SoundManager.playClick();
    setScreen("menu");
  });
}

function pauseGame() {
  if (gameState.status !== "playing") return;
  SoundManager.playPause();
  const cfg = getCurrentConfig();
  dom.pauseLevelLabel.textContent = `Level ${cfg.id}: ${cfg.name}`;
  setScreen("paused");
}

function resumeGame() {
  if (gameState.status !== "paused") return;
  SoundManager.playResume();
  setScreen("playing");
}

/* ==========================================================================
   8. PHYSICS ENGINE (MOVEMENT, ROPE ATTACHMENT, PENDULUM, COLLISIONS)
   ========================================================================== */

function getSwingTip(swing) {
  return {
    x: swing.x + Math.sin(swing.idleAngle) * swing.length,
    y: swing.y + Math.cos(swing.idleAngle) * swing.length
  };
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 0.0001) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / lenSq));
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

function findNearestSwingAnchor(allowChainSwitch = false) {
  const p = gameState.player;
  if (p.attachedSwing && !allowChainSwitch) return null;

  let best = null;
  let bestScore = Infinity;

  for (const swing of gameState.swings) {
    if (swing === p.attachedSwing) continue;
    if (swing.cooldown > 0) continue;

    const tip = getSwingTip(swing);
    const distToTip = Math.hypot(p.x - tip.x, p.y - tip.y);
    const distToChain = distToSegment(p.x, p.y, swing.x, swing.y, tip.x, tip.y);
    const distToAnchor = Math.hypot(p.x - swing.x, p.y - swing.y);

    // Allow grabbing near the glowing handle, anywhere along the chain, or along the lower swing arc
    const onLowerArc =
      p.y > swing.y + 20 &&
      Math.abs(distToAnchor - swing.length) <= 90 &&
      Math.abs(p.x - swing.x) <= swing.length * 0.96;

    if (distToTip <= swing.grabRadius || distToChain <= swing.grabRadius * 0.72 || onLowerArc) {
      const rank = Math.min(distToTip, distToChain, Math.abs(distToAnchor - swing.length));
      if (rank < bestScore) {
        bestScore = rank;
        best = swing;
      }
    }
  }
  return best;
}

function attachToSwing(swing) {
  const p = gameState.player;
  unlockAchievement("firstSwing");
  p.attachedSwing = swing;
  p.grounded = false;
  p.onPlatform = null;

  const dist = Math.hypot(p.x - swing.x, p.y - swing.y);
  p.ropeLength = Math.max(95, Math.min(swing.length + 18, dist > 70 ? dist : swing.length));
  // Smoothly normalize toward ideal rope length if grabbed very close/far
  p.targetRopeLength = swing.length;

  // Give a slight initial forward catch feel if almost stationary
  if (Math.hypot(p.vx, p.vy) < 90) {
    const dir = inputState.left ? -1 : 1;
    p.vx += dir * 130;
  }

  SoundManager.playAttach();
  spawnParticles(p.x, p.y, "#ffd166", 18, 190);
  spawnSwingSparks(p.x, p.y, "#fde68a");

  if (!p.visitedSwings.has(swing.id)) {
    p.visitedSwings.add(swing.id);
    if (p.lastSwingId && p.lastSwingId !== swing.id) {
      p.swingStreak = Math.min(4, (p.swingStreak || 0) + 1);
      const transferPoints = 150 + (p.swingStreak - 1) * 50;
      awardScore(transferPoints, "Swing Transfer!", swing.x, swing.y + 80);
      showFeedbackBanner(`Smooth Transfer x${p.swingStreak}! +${transferPoints}`, "good");
    } else {
      p.swingStreak = 1;
      awardScore(75, "Attached!", swing.x, swing.y + 80);
    }
  }
  p.lastSwingId = swing.id;
}

function releaseFromSwing() {
  const p = gameState.player;
  const swing = p.attachedSwing;
  if (!swing) return;

  // Transfer current angular velocity back to idle rope
  const dx = p.x - swing.x;
  const dy = p.y - swing.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const angle = Math.atan2(dx, dy);
  const tangVel = p.vx * (dy / len) - p.vy * (dx / len);
  swing.idleAngle = angle;
  swing.idleAngVel = tangVel / len;
  swing.cooldown = PHYSICS.REGRAB_COOLDOWN;

  const releaseSpeed = Math.hypot(p.vx, p.vy);
  const sideArc = Math.abs(dx) >= len * 0.48;
  const launchReady = p.vy < 220 && releaseSpeed >= 280;
  if (sideArc && launchReady) {
    awardScore(50, "Perfect Launch!", p.x, p.y);
    showFeedbackBanner("Perfect Launch! +50", "good");
  }

  // Subtle upward release pop when swinging horizontally/upward
  if (p.vy < 190) {
    const dir = Math.abs(p.vx) > 25 ? Math.sign(p.vx) : p.facing;
    p.vx += dir * PHYSICS.RELEASE_VX_BOOST;
    p.vy += PHYSICS.RELEASE_VY_POP;
  }

  p.attachedSwing = null;
  SoundManager.playRelease();
  spawnParticles(p.x, p.y, "#38bdf8", 14, 155);
  spawnSwingSparks(p.x, p.y, "#7dd3fc");
}

function getWindAtPlayer() {
  const p = gameState.player;
  if (!gameState.windChallengesEnabled) return { wx: 0, wy: 0 };
  let wx = 0;
  let wy = 0;
  for (const wz of gameState.windZones) {
    if (p.x >= wz.x && p.x <= wz.x + wz.w && p.y >= wz.y && p.y <= wz.y + wz.h) {
      wx += wz.windX;
      wy += wz.windY;
    }
  }
  return { wx, wy };
}

function updateBoss(dt) {
  const boss = gameState.boss;
  if (!boss || boss.defeated) return;

  const phase = ((gameState.worldTime + boss.phase) % boss.cycleDuration) / boss.cycleDuration;
  boss.vulnerable = phase >= 0.34 && phase <= 0.64;
  boss.y = boss.baseY + Math.sin(gameState.worldTime * 2.1) * 9;
  boss.hitCooldown = Math.max(0, boss.hitCooldown - dt);
}

function checkPortalCollisions() {
  if (gameState.portalCooldown > 0) return false;
  const p = gameState.player;
  for (const portal of gameState.portals) {
    if (Math.hypot(p.x - portal.x, p.y - portal.y) > p.radius + 24) continue;

    p.attachedSwing = null;
    p.grounded = false;
    p.onPlatform = null;
    p.x = portal.to.x;
    p.y = portal.to.y;
    p.vx *= 0.76;
    p.vy *= 0.76;
    gameState.portalCooldown = 0.85;
    spawnSwingSparks(portal.x, portal.y, portal.color);
    spawnSwingSparks(p.x, p.y, portal.color);
    SoundManager.playPortal();
    showFeedbackBanner("Portal transfer!", "good");
    return true;
  }
  return false;
}

function activateCheckpoint(checkpoint) {
  gameState.checkpoint = {
    levelId: getCurrentConfig().id,
    id: checkpoint.id,
    x: checkpoint.x,
    y: checkpoint.y
  };
  dom.btnContinue.classList.remove("hidden");
  SoundManager.playCheckpoint();
  spawnParticles(checkpoint.x, checkpoint.y, "#34d399", 16, 145);
  awardScore(200, "Checkpoint!", checkpoint.x, checkpoint.y);
  saveProgress();
  showFeedbackBanner("Checkpoint reached!", "good");
}

function checkCheckpointActivation() {
  const currentId = gameState.checkpoint && gameState.checkpoint.id;
  for (const checkpoint of getCurrentConfig().checkpoints || []) {
    if (checkpoint.id === currentId) continue;
    if (Math.hypot(gameState.player.x - checkpoint.x, gameState.player.y - checkpoint.y) <= 42) {
      activateCheckpoint(checkpoint);
      return;
    }
  }
}

function revealSecretAreas() {
  const p = gameState.player;
  for (const area of gameState.secretAreas) {
    if (area.revealed || p.x < area.x || p.x > area.x + area.w || p.y < area.y || p.y > area.y + area.h) continue;

    area.revealed = true;
    const platform = gameState.platforms.find((item) => item.id === area.platformId);
    const reward = gameState.collectibles.find((item) => item.id === area.rewardId);
    if (platform) platform.revealed = true;
    if (reward) reward.revealed = true;
    if (platform) spawnParticles(platform.x + platform.w / 2, platform.y, "#c084fc", 18, 135);
    SoundManager.playPowerup();
    showFeedbackBanner("Secret path discovered!", "good");
  }
}

function checkBossCollision() {
  const boss = gameState.boss;
  const p = gameState.player;
  if (!boss || boss.defeated || boss.hitCooldown > 0) return false;
  if (Math.hypot(p.x - boss.x, p.y - boss.y) > boss.radius + p.radius) return false;

  if (boss.vulnerable && Math.hypot(p.vx, p.vy) >= 120) {
    boss.healthLeft -= 1;
    boss.hitCooldown = 1.05;
    p.attachedSwing = null;
    p.vx = (p.x < boss.x ? -1 : 1) * Math.max(210, Math.abs(p.vx) * 0.55);
    p.vy = -220;
    spawnParticles(boss.x, boss.y, "#fbbf24", 24, 190);
    SoundManager.playBossHit();
    awardScore(250, "Boss Strike!", boss.x, boss.y);
    if (boss.healthLeft <= 0) {
      boss.defeated = true;
      spawnParticles(boss.x, boss.y, "#c084fc", 36, 240);
      awardScore(600, "Warden Defeated!", boss.x, boss.y);
      unlockAchievement("bossMaster");
      setScreen("bossComplete");
    } else {
      showFeedbackBanner(`Core hit! ${boss.healthLeft} remaining`, "good");
    }
  } else if (blockHazardWithShield(p.x, p.y)) {
    boss.hitCooldown = 0.4;
  } else {
    boss.hitCooldown = 0.7;
    p.attachedSwing = null;
    p.x = boss.x + (p.x < boss.x ? -1 : 1) * (boss.radius + p.radius + 2);
    p.vx = (p.x < boss.x ? -1 : 1) * 260;
    p.vy = -180;
    spawnSwingSparks(boss.x, boss.y, "#fb7185");
    SoundManager.playHit();
    showFeedbackBanner(boss.vulnerable ? "Build momentum to strike!" : "The Warden's core is shielded!", "warning");
  }
  return true;
}

function updatePlayerMovement(dt) {
  const p = gameState.player;
  const moveDir = (inputState.right ? 1 : 0) - (inputState.left ? 1 : 0);
  if (moveDir !== 0) {
    p.facing = moveDir;
  }

  if (p.grounded && p.onPlatform) {
    // Carry player with moving platform
    p.x += p.onPlatform.dx;
    p.y += p.onPlatform.dy;
  }

  if (!p.attachedSwing) {
    if (p.grounded) {
      if (moveDir !== 0) {
        p.vx += moveDir * PHYSICS.GROUND_ACCEL * dt;
        if (Math.abs(p.vx) > PHYSICS.MOVE_SPEED) {
          p.vx = moveDir * PHYSICS.MOVE_SPEED;
        }
        p.animPhase += dt * 12;
      } else {
        const drop = PHYSICS.GROUND_FRICTION * dt;
        if (Math.abs(p.vx) <= drop) p.vx = 0;
        else p.vx -= Math.sign(p.vx) * drop;
      }
    } else {
      // Air steering without clamping high swing launch speeds
      if (moveDir !== 0) {
        const currentAlong = p.vx * moveDir;
        if (currentAlong < PHYSICS.AIR_CONTROL_CAP) {
          p.vx += moveDir * PHYSICS.AIR_ACCEL * dt;
          if (p.vx * moveDir > PHYSICS.AIR_CONTROL_CAP && currentAlong <= PHYSICS.AIR_CONTROL_CAP) {
            p.vx = moveDir * PHYSICS.AIR_CONTROL_CAP;
          }
        }
      }
    }
  }

  // Handle buffered jump & coyote time
  if (p.grounded) {
    p.coyoteTimer = PHYSICS.COYOTE_TIME;
  } else {
    p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
  }

  if (inputState.jumpPressed) {
    inputState.jumpPressed = false;
    if (p.attachedSwing) {
      releaseFromSwing();
      return;
    }
    p.jumpBufferTimer = PHYSICS.JUMP_BUFFER;
  } else {
    p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
  }

  if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0 && !p.attachedSwing) {
    p.vy = PHYSICS.JUMP_VELOCITY;
    p.grounded = false;
    p.onPlatform = null;
    p.coyoteTimer = 0;
    p.jumpBufferTimer = 0;
    SoundManager.playJump();
    spawnParticles(p.x, p.y + p.radius, "#e2e8f0", 8, 110);
  }

  // Handle Grab / Release button (E or Mobile GRAB)
  if (inputState.grabPressed) {
    inputState.grabPressed = false;
    if (p.attachedSwing) {
      const nextSwing = findNearestSwingAnchor(true);
      if (nextSwing) attachToSwing(nextSwing);
      else releaseFromSwing();
    } else {
      const nearest = findNearestSwingAnchor();
      if (nearest) {
        attachToSwing(nearest);
      }
    }
  }
}

function applyGravityAndPhysics(dt) {
  const p = gameState.player;
  const wind = getWindAtPlayer();

  if (p.attachedSwing) {
    simulatePendulum(dt, wind);
  } else {
    p.vy += (PHYSICS.GRAVITY + wind.wy) * dt;
    p.vx += wind.wx * dt;

    // Gentle terminal speed cap for stability
    if (p.vy > 1050) p.vy = 1050;

    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}

function simulatePendulum(dt, wind) {
  const p = gameState.player;
  const swing = p.attachedSwing;
  const moveDir = (inputState.right ? 1 : 0) - (inputState.left ? 1 : 0);

  // Smoothly adjust rope length toward ideal swing length
  if (p.targetRopeLength !== undefined) {
    const diff = p.targetRopeLength - p.ropeLength;
    p.ropeLength += diff * Math.min(1, dt * 7.5);
  }

  // Sub-step pendulum integration for rock-solid accuracy at any framerate
  const steps = Math.max(1, Math.ceil(dt / PHYSICS.MAX_SUBSTEP_DT));
  const subDt = dt / steps;

  for (let i = 0; i < steps; i++) {
    p.vy += (PHYSICS.GRAVITY + wind.wy) * subDt;
    p.vx += wind.wx * subDt;

    const dx = p.x - swing.x;
    const dy = p.y - swing.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const nx = dx / dist;
    const ny = dy / dist;

    // Tangent pointing rightward at bottom of arc: (ny, -nx)
    const tx = ny;
    const ty = -nx;

    if (moveDir !== 0) {
      p.vx += tx * moveDir * PHYSICS.SWING_PUMP_ACCEL * subDt;
      p.vy += ty * moveDir * PHYSICS.SWING_PUMP_ACCEL * subDt;
    }

    p.x += p.vx * subDt;
    p.y += p.vy * subDt;

    // Enforce taut radial rope constraint
    const cdx = p.x - swing.x;
    const cdy = p.y - swing.y;
    const cdist = Math.max(0.0001, Math.hypot(cdx, cdy));
    const cnx = cdx / cdist;
    const cny = cdy / cdist;

    p.x = swing.x + cnx * p.ropeLength;
    p.y = swing.y + cny * p.ropeLength;

    const radialVel = p.vx * cnx + p.vy * cny;
    p.vx -= radialVel * cnx;
    p.vy -= radialVel * cny;

    // Slight damping to keep physics clean
    const damp = Math.exp(-PHYSICS.SWING_DAMPING * subDt);
    p.vx *= damp;
    p.vy *= damp;
  }

  const speed = Math.hypot(p.vx, p.vy);
  if (speed > 340) {
    SoundManager.playSwingWhoosh(Math.min(1, (speed - 340) / 360));
  }
}

function updateSwingsAndWorld(dt) {
  const worldDt = dt * (gameState.powerups.slowmo > 0 ? 0.48 : 1);
  gameState.worldTime += worldDt;

  // Update swing cooldowns & idle pendulum sway
  for (const swing of gameState.swings) {
    if (swing.cooldown > 0) {
      swing.cooldown = Math.max(0, swing.cooldown - worldDt);
    }
    if (gameState.player.attachedSwing !== swing) {
      // Gentle damped pendulum return
      const angAccel = -(PHYSICS.GRAVITY / swing.length) * Math.sin(swing.idleAngle);
      swing.idleAngVel += angAccel * worldDt;
      swing.idleAngVel *= Math.exp(-1.8 * worldDt);
      swing.idleAngle += swing.idleAngVel * worldDt;
    }
  }

  // Update moving platforms
  for (const plat of gameState.platforms) {
    plat.prevX = plat.x;
    plat.prevY = plat.y;
    if (plat.type === "disappearing") {
      if (plat.disappearState === "crumbling") {
        plat.disappearTimer -= worldDt;
        if (plat.disappearTimer <= 0) {
          plat.disappearState = "hidden";
          plat.disappearTimer = 1.6;
        }
      } else if (plat.disappearState === "hidden") {
        plat.disappearTimer -= worldDt;
        if (plat.disappearTimer <= 0) {
          plat.disappearState = "solid";
        }
      }
    }
    if (plat.type === "moving") {
      const offset = Math.sin(gameState.worldTime * plat.speed + (plat.phase || 0)) * plat.amplitude;
      if (plat.moveAxis === "x") plat.x = plat.baseX + offset;
      else plat.y = plat.baseY + offset;
    }
    plat.dx = plat.x - plat.prevX;
    plat.dy = plat.y - plat.prevY;
  }

  updateObstacles(dt);
  updateBoss(worldDt);

  // Update wind streaks
  for (const streak of gameState.windStreaks) {
    const wz = gameState.windZones.find((z) => z.id === streak.zoneId);
    if (!wz) continue;
    streak.x += wz.windX * 0.9 * streak.speedScale * worldDt;
    streak.y += wz.windY * 0.9 * streak.speedScale * worldDt;

    if (streak.x > wz.x + wz.w) streak.x -= wz.w;
    if (streak.x < wz.x) streak.x += wz.w;
    if (streak.y > wz.y + wz.h) streak.y -= wz.h;
    if (streak.y < wz.y) streak.y += wz.h;
  }
}

function updateObstacles() {
  for (const obs of gameState.obstacles) {
    const offset = Math.sin(gameState.worldTime * obs.speed + (obs.phase || 0)) * obs.amplitude;
    if (obs.moveAxis === "x") {
      obs.x = obs.baseX + offset;
      obs.y = obs.baseY;
    } else {
      obs.x = obs.baseX;
      obs.y = obs.baseY + offset;
    }
  }

  for (const bar of gameState.barriers) {
    const cyclePos = ((gameState.worldTime + (bar.phase || 0)) % bar.cycleDuration) / bar.cycleDuration;
    const activeStart = 1 - bar.activeRatio;
    const warnStart = Math.max(0, activeStart - 0.18);
    if (cyclePos >= activeStart) {
      bar.state = "active";
    } else if (cyclePos >= warnStart) {
      bar.state = "warning";
    } else {
      bar.state = "open";
    }
  }
}

function circleIntersectsRect(cx, cy, r, rx, ry, rw, rh) {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < r * r;
}

function resolvePlatformCollisions() {
  const p = gameState.player;
  const cfg = getCurrentConfig();

  // Keep player within horizontal world boundaries
  if (p.x - p.radius < 0) {
    p.x = p.radius;
    if (p.vx < 0) p.vx = 0;
  }
  if (p.x + p.radius > cfg.worldWidth) {
    p.x = cfg.worldWidth - p.radius;
    if (p.vx > 0) p.vx = 0;
  }

  if (p.attachedSwing) {
    // Allow touching/landing only when unattached; if grazing a platform while swinging, prevent clipping inside solid floor
    for (const plat of gameState.platforms) {
      if (plat.disappearState === "hidden" || (plat.type === "secret" && !plat.revealed)) continue;
      if (circleIntersectsRect(p.x, p.y, p.radius, plat.x, plat.y, plat.w, plat.h)) {
        if (p.y < plat.y + 14 && p.vy > 0) {
          p.y = plat.y - p.radius;
          p.vy = 0;
        }
      }
    }
    p.grounded = false;
    p.onPlatform = null;
    return;
  }

  const wasGrounded = p.grounded;
  p.grounded = false;
  p.onPlatform = null;

  for (const plat of gameState.platforms) {
    if (plat.disappearState === "hidden" || (plat.type === "secret" && !plat.revealed)) continue;
    const crossedTop =
      p.vy >= 0 &&
      p.previousY + p.radius <= plat.y &&
      p.y + p.radius >= plat.y &&
      p.x >= plat.x - p.radius &&
      p.x <= plat.x + plat.w + p.radius;
    if (!crossedTop && !circleIntersectsRect(p.x, p.y, p.radius, plat.x, plat.y, plat.w, plat.h)) {
      continue;
    }

    const overlapTop = p.y + p.radius - plat.y;
    const overlapBottom = plat.y + plat.h - (p.y - p.radius);
    const overlapLeft = p.x + p.radius - plat.x;
    const overlapRight = plat.x + plat.w - (p.x - p.radius);

    const minOverlap = Math.min(overlapTop, overlapBottom, overlapLeft, overlapRight);

    if ((minOverlap === overlapTop || crossedTop) && p.vy >= -40) {
      const impactSpeed = Math.max(0, p.vy);
      p.y = plat.y - p.radius;
      if (!wasGrounded && p.vy > 180) {
        SoundManager.playLand();
        p.landSquashVelocity = Math.max(p.landSquashVelocity, 2.4);
        spawnParticles(p.x, plat.y, "#cbd5e1", 7, 90);
      }
      p.vy = 0;
      p.grounded = true;
      p.onPlatform = plat;

      if (!wasGrounded && impactSpeed > 0 && impactSpeed <= 170) {
        unlockAchievement("perfectLanding");
      }

      if (plat.type === "disappearing" && plat.disappearState === "solid") {
        plat.disappearState = "crumbling";
        plat.disappearTimer = 0.95;
      }

      // Score safe landing on new platforms
      if (!p.visitedPlatforms.has(plat.id)) {
        p.visitedPlatforms.add(plat.id);
        if (plat.type !== "goal") {
          awardScore(100, "Safe Landing!", p.x, p.y);
        }
      }
      p.swingStreak = 0;

      if (plat.type === "goal") {
        completeLevel();
        return;
      }
    } else if (minOverlap === overlapBottom && p.vy < 0) {
      p.y = plat.y + plat.h + p.radius;
      p.vy = 0;
    } else if (minOverlap === overlapLeft) {
      p.x = plat.x - p.radius;
      if (p.vx > 0) p.vx = 0;
    } else if (minOverlap === overlapRight) {
      p.x = plat.x + plat.w + p.radius;
      if (p.vx < 0) p.vx = 0;
    }
  }
}

function checkObstacleCollisions() {
  const p = gameState.player;

  // Check moving blockers (slightly forgiving inner hitbox)
  for (const obs of gameState.obstacles) {
    if (circleIntersectsRect(p.x, p.y, p.radius - 3, obs.x, obs.y, obs.w, obs.h)) {
      if (!blockHazardWithShield(p.x, p.y)) {
        triggerGameOver("Hit a moving canyon blocker!");
        return;
      }
    }
    if (!p.dodgedObstacles.has(obs.id) && p.x > obs.x + obs.w + 25) {
      p.dodgedObstacles.add(obs.id);
      awardScore(100, "Blocker Cleared!", p.x, p.y);
    }
  }

  // Check active timed barriers
  for (const bar of gameState.barriers) {
    if (bar.state === "active" && circleIntersectsRect(p.x, p.y, p.radius - 3, bar.x, bar.y, bar.w, bar.h)) {
      if (!blockHazardWithShield(p.x, p.y)) {
        triggerGameOver("Struck by an active energy barrier!");
        return;
      }
    }
    if (!p.dodgedObstacles.has(bar.id) && p.x > bar.x + bar.w + 25) {
      p.dodgedObstacles.add(bar.id);
      awardScore(125, "Barrier Passed!", p.x, p.y);
    }
  }

  for (const obs of gameState.rotatingObstacles) {
    if (Math.hypot(p.x - obs.x, p.y - obs.y) < obs.radius + p.radius * 0.65) {
      if (!blockHazardWithShield(p.x, p.y)) {
        triggerGameOver("Struck by a rotating blade!");
        return;
      }
    }
  }

  // Check falling into danger zone
  if (p.y - p.radius > DANGER_Y) {
    triggerGameOver("You fell into the canyon below!", "fall");
  }
}

function completeLevel() {
  if (gameState.status !== "playing") return;

  const cfg = getCurrentConfig();
  if (gameState.boss && !gameState.boss.defeated) {
    showFeedbackBanner("Defeat the Storm Warden first!", "warning");
    return;
  }
  const baseCompletionBonus = 300 + cfg.id * 100;
  const timeBonus = Math.max(0, Math.round((cfg.parTime - gameState.timer) * 12));
  const earnedTotal = gameState.levelScore + baseCompletionBonus + timeBonus;

  gameState.levelScore = earnedTotal;
  gameState.totalScore += baseCompletionBonus + timeBonus;
  gameState.completedLevels[cfg.id] = true;

  if (!gameState.bestScores[cfg.id] || earnedTotal > gameState.bestScores[cfg.id]) {
    gameState.bestScores[cfg.id] = earnedTotal;
  }
  const previousBestTime = Number(gameState.bestTimes[cfg.id]) || 0;
  const newBestTime = previousBestTime === 0 || gameState.timer < previousBestTime;
  if (newBestTime) gameState.bestTimes[cfg.id] = gameState.timer;

  if (cfg.id < LEVEL_CONFIGS.length && gameState.unlockedLevel < cfg.id + 1) {
    gameState.unlockedLevel = cfg.id + 1;
  }

  saveProgress();
  unlockAchievement("levelMaster");
  if (LEVEL_CONFIGS.every((level) => gameState.completedLevels[level.id])) {
    unlockAchievement("adventureChampion");
  }
  updateHUD();

  if (cfg.id === LEVEL_CONFIGS.length) {
    SoundManager.playVictory();
    spawnVictoryConfetti();
    dom.victoryScore.textContent = `${gameState.totalScore}`;
    dom.victoryTime.textContent = `${gameState.timer.toFixed(1)}s`;
    setScreen("victory");
  } else {
    SoundManager.playLevelComplete();
    dom.completeTitle.textContent = `Level ${cfg.id}: ${cfg.name} Cleared!`;
    dom.completeScore.textContent = `${earnedTotal}`;
    dom.completeTime.textContent = `${gameState.timer.toFixed(1)}s`;
    dom.completeTotal.textContent = `${gameState.totalScore}`;
    dom.completeBestTime.textContent = `${gameState.bestTimes[cfg.id].toFixed(1)}s${newBestTime ? " · NEW BEST" : ""}`;
    setScreen("levelComplete");
  }
}

function triggerGameOver(reason, cause = "hit") {
  if (gameState.status !== "playing") return;
  if (cause === "fall") {
    SoundManager.playFall();
  } else if (cause === "timeout") {
    SoundManager.playTimeout();
  } else {
    SoundManager.playHit();
  }
  SoundManager.playGameOver();
  spawnParticles(gameState.player.x, gameState.player.y, "#ef476f", 20, 240);
  dom.gameoverReason.textContent = reason;
  setScreen("gameover");
}

function spawnVictoryConfetti() {
  const colors = ["#ffd166", "#06d6a0", "#38bdf8", "#ef476f", "#c084fc", "#ffffff"];
  const baseX = gameState.cameraX + VIRTUAL_WIDTH * 0.5;
  for (let i = 0; i < 110; i++) {
    gameState.confetti.push({
      x: baseX + (Math.random() - 0.5) * 900,
      y: 120 + Math.random() * 260,
      vx: (Math.random() - 0.5) * 260,
      vy: -240 - Math.random() * 260,
      size: 6 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 8,
      color: colors[i % colors.length]
    });
  }
}

function updateParticlesAndPopups(dt) {
  for (let i = gameState.particles.length - 1; i >= 0; i--) {
    const pt = gameState.particles[i];
    pt.vy += 420 * dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) gameState.particles.splice(i, 1);
  }

  for (let i = gameState.popups.length - 1; i >= 0; i--) {
    const pop = gameState.popups[i];
    pop.y -= 36 * dt;
    pop.life -= dt;
    if (pop.life <= 0) gameState.popups.splice(i, 1);
  }

  for (const cf of gameState.confetti) {
    cf.vy += 450 * dt;
    cf.x += cf.vx * dt;
    cf.y += cf.vy * dt;
    cf.rot += cf.rotSpeed * dt;
    if (cf.y > VIRTUAL_HEIGHT + 30) {
      cf.y = -20;
      cf.vy = 80 + Math.random() * 140;
    }
  }
}

function updateCamera(dt) {
  const cfg = getCurrentConfig();
  if (cfg.worldWidth <= VIRTUAL_WIDTH) {
    gameState.cameraX = 0;
    return;
  }
  const targetX = Math.max(
    0,
    Math.min(cfg.worldWidth - VIRTUAL_WIDTH, gameState.player.x - VIRTUAL_WIDTH * 0.36)
  );
  gameState.cameraX += (targetX - gameState.cameraX) * Math.min(1, dt * 6.5);
}

/* ==========================================================================
   9. HUD & CONTEXTUAL PROMPTS
   ========================================================================== */

function updateHUD() {
  const cfg = getCurrentConfig();
  const p = gameState.player;

  dom.hudLevel.textContent = `${cfg.id} / ${LEVEL_CONFIGS.length}`;
  dom.hudLevelName.textContent = `Level ${cfg.id}: ${cfg.name}`;
  dom.hudScore.textContent = `${gameState.totalScore}`;
  dom.hudCoins.textContent = `${gameState.levelCoins}`;
  const trialLimit = Math.ceil(cfg.parTime * 1.6);
  dom.hudTimer.textContent = gameState.timeTrialMode
    ? `${Math.max(0, trialLimit - gameState.timer).toFixed(1)}s`
    : cfg.id === 1
      ? "No Limit"
      : `${gameState.timer.toFixed(1)}s`;

  const bossVisible = Boolean(gameState.boss && !gameState.boss.defeated && p.x > gameState.boss.x - 600);
  dom.bossHealth.classList.toggle("hidden", !bossVisible);
  if (bossVisible) {
    dom.bossName.textContent = gameState.boss.name;
    dom.bossHealthFill.style.width = `${Math.max(0, (gameState.boss.healthLeft / gameState.boss.health) * 100)}%`;
    dom.bossPhase.textContent = gameState.boss.vulnerable ? "CORE EXPOSED — STRIKE!" : "CORE SHIELDED";
    dom.bossHealth.classList.toggle("vulnerable", gameState.boss.vulnerable);
  }

  const powerupMeta = {
    shield: { icon: "⬡", label: "Shield", className: "powerup-shield" },
    booster: { icon: "2×", label: "Score", className: "powerup-booster" },
    slowmo: { icon: "◷", label: "Slow", className: "powerup-slowmo" }
  };
  const powerupMarkup = Object.entries(gameState.powerups)
    .filter(([, remaining]) => remaining > 0)
    .map(([id, remaining]) => {
      const meta = powerupMeta[id];
      return `<span class="powerup-chip ${meta.className}" title="${meta.label} active">${meta.icon} ${Math.ceil(remaining)}s</span>`;
    })
    .join("");
  if (dom.hudPowerups.innerHTML !== powerupMarkup) {
    dom.hudPowerups.innerHTML = powerupMarkup;
  }

  const startX = cfg.spawn.x;
  const goalX = cfg.goal.x;
  const pct = Math.max(0, Math.min(100, Math.round(((p.x - startX) / (goalX - startX)) * 100)));
  dom.hudProgressPct.textContent = `${pct}%`;
  dom.hudProgressFill.style.width = `${pct}%`;

  const nearestSwing = findNearestSwingAnchor();

  if (p.attachedSwing) {
    const swingSpeed = Math.round(Math.hypot(p.vx, p.vy));
    const momentumPct = Math.max(0, Math.min(100, Math.round((swingSpeed / 520) * 100)));
    dom.hudSwingStatus.textContent = `Swinging ${momentumPct}%`;
    dom.hudSwingStatus.className = "swing-badge status-swinging";
    dom.touchGrab.textContent = "RELEASE";
    dom.touchGrab.classList.add("is-attached");
  } else if (nearestSwing) {
    dom.hudSwingStatus.textContent = "Swing Ready!";
    dom.hudSwingStatus.className = "swing-badge status-ready";
    dom.touchGrab.textContent = "GRAB!";
    dom.touchGrab.classList.remove("is-attached");
  } else if (p.grounded) {
    dom.hudSwingStatus.textContent = "On Platform";
    dom.hudSwingStatus.className = "swing-badge status-ground";
    dom.touchGrab.textContent = "GRAB";
    dom.touchGrab.classList.remove("is-attached");
  } else {
    dom.hudSwingStatus.textContent = "Airborne";
    dom.hudSwingStatus.className = "swing-badge status-air";
    dom.touchGrab.textContent = "GRAB";
    dom.touchGrab.classList.remove("is-attached");
  }

  // Contextual control hint
  if (gameState.status === "playing") {
    let hint = "";
    if (p.attachedSwing) {
      hint = gameState.isTouchDevice
        ? "Hold ◀ / ▶ to Pump Momentum • Tap RELEASE or JUMP to Launch!"
        : "Hold A / D to Pump Momentum • Press SPACE or E to Release!";
    } else if (nearestSwing) {
      hint = gameState.isTouchDevice
        ? "Swing in Range! Tap GRAB to Attach!"
        : "Swing in Range! Press E to Attach to Rope!";
    } else if (p.grounded) {
      if (cfg.id === 1) {
        hint = gameState.isTouchDevice
          ? "Tutorial: Move with ◀ / ▶, tap JUMP toward the glowing rope, then tap GRAB!"
          : "Tutorial: Move with A / D (or ◀ / ▶), press SPACE to jump toward the glowing rope!";
      } else {
        hint = gameState.isTouchDevice
          ? "Run with ◀ / ▶ • Tap JUMP to leap across the gap"
          : "Move: A / D • Jump: SPACE • Attach: E • Pause: P • Restart: R";
      }
    } else {
      hint = gameState.isTouchDevice
        ? "Steer in air with ◀ / ▶ • Tap GRAB near a glowing swing ring"
        : "Steer with A / D • Press E when near a glowing swing ring";
    }
    dom.contextHint.textContent = hint;
  }
}

/* ==========================================================================
   10. CANVAS RENDERING (CARTOON ENVIRONMENTS, CHAINS, HERO, OBSTACLES)
   ========================================================================== */

function renderGame() {
  const ctx = dom.ctx;
  const cfg = getCurrentConfig();
  const theme = cfg.theme;

  ctx.clearRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);

  // 1. Sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, VIRTUAL_HEIGHT);
  skyGrad.addColorStop(0, theme.skyTop);
  skyGrad.addColorStop(1, theme.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);

  const nightMix = getNightMix();
  drawDayNightSky(ctx, nightMix);
  drawAtmosphere(ctx, cfg);

  // Sun / Moon
  ctx.save();
  ctx.fillStyle = theme.sunColor;
  ctx.globalAlpha = 0.9 * (1 - nightMix);
  ctx.beginPath();
  ctx.arc(VIRTUAL_WIDTH - 190 - gameState.cameraX * 0.04, 115, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.22 * (1 - nightMix);
  ctx.beginPath();
  ctx.arc(VIRTUAL_WIDTH - 190 - gameState.cameraX * 0.04, 115, 78, 0, Math.PI * 2);
  ctx.fill();
  if (cfg.id === 1 || cfg.id === 2) {
    ctx.globalAlpha = 0.12;
    ctx.strokeStyle = theme.sunColor;
    ctx.lineWidth = 2;
    for (let ray = 0; ray < 12; ray++) {
      const angle = (ray / 12) * Math.PI * 2 + gameState.worldTime * 0.025;
      ctx.beginPath();
      ctx.moveTo(
        VIRTUAL_WIDTH - 190 - gameState.cameraX * 0.04 + Math.cos(angle) * 60,
        115 + Math.sin(angle) * 60
      );
      ctx.lineTo(
        VIRTUAL_WIDTH - 190 - gameState.cameraX * 0.04 + Math.cos(angle) * 92,
        115 + Math.sin(angle) * 92
      );
      ctx.stroke();
    }
  }
  ctx.restore();

  // 2. Parallax Clouds
  drawClouds(ctx, theme.cloudColor);

  // 3. Parallax Mountains
  drawMountainLayer(ctx, theme.mountainFar, 0.16, 420, 125, 290);
  drawMountainLayer(ctx, theme.mountainNear, 0.3, 480, 95, 220);

  // World-space rendering
  ctx.save();
  ctx.translate(-gameState.cameraX, 0);

  // 4. Wind Zones
  drawWindZones(ctx);

  // 5. Platforms & Trees
  drawPlatforms(ctx, cfg);
  drawCheckpoints(ctx);
  drawPortals(ctx);

  // Collectible rewards and temporary power-ups
  drawCollectibles(ctx);

  // 6. Goal Flag / Portal
  drawGoalMarker(ctx, cfg.goal);

  // 7. Timed Barriers & Moving Obstacles
  drawBarriers(ctx);
  drawObstacles(ctx);
  drawRotatingObstacles(ctx);

  // 8. Swing Anchors & Chains
  drawSwings(ctx);
  drawBoss(ctx);

  // 9. Motion trail and player character
  drawPlayerTrail(ctx);
  drawPlayer(ctx);

  // 10. Particles & Floating Score Popups
  drawParticlesAndPopups(ctx);

  // 11. Danger Chasm at bottom
  const chasmGrad = ctx.createLinearGradient(0, DANGER_Y - 55, 0, VIRTUAL_HEIGHT);
  chasmGrad.addColorStop(0, "rgba(0,0,0,0)");
  chasmGrad.addColorStop(0.55, theme.chasmTop);
  chasmGrad.addColorStop(1, theme.chasmBottom);
  ctx.fillStyle = chasmGrad;
  ctx.fillRect(gameState.cameraX, DANGER_Y - 55, VIRTUAL_WIDTH, VIRTUAL_HEIGHT - (DANGER_Y - 55));

  // Level 1 Tutorial Callout Arrows
  if (cfg.id === 1) {
    drawLevel1TutorialCallouts(ctx);
  }

  // Victory Confetti
  if (gameState.status === "victory") {
    drawConfetti(ctx);
  }

  ctx.restore();
  drawWeatherOverlay(ctx);
}

function getNightMix() {
  const cycleDuration = 150;
  return (1 - Math.cos((gameState.worldTime / cycleDuration) * Math.PI * 2)) * 0.5;
}

function drawDayNightSky(ctx, nightMix) {
  // Phase 05: layered horizon glow refresh
  const horizon = ctx.createLinearGradient(0, 0, 0, VIRTUAL_HEIGHT * 0.58);
  horizon.addColorStop(0, "rgba(56, 189, 248, 0.16)");
  horizon.addColorStop(0.62, "rgba(45, 212, 191, 0.08)");
  horizon.addColorStop(1, "rgba(249, 115, 22, 0)");
  ctx.fillStyle = horizon;
  ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT * 0.58);
  if (nightMix <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = nightMix * 0.42;
  const dusk = ctx.createLinearGradient(0, 0, 0, VIRTUAL_HEIGHT);
  dusk.addColorStop(0, "#111b4a");
  dusk.addColorStop(1, "#24153f");
  ctx.fillStyle = dusk;
  ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);

  ctx.globalAlpha = nightMix;
  for (let i = 0; i < 72; i++) {
    const x = (i * 197.3 + 41) % VIRTUAL_WIDTH;
    const y = (i * 83.7 + 24) % 370;
    const twinkle = 0.38 + (Math.sin(gameState.worldTime * 2 + i * 1.9) + 1) * 0.28;
    ctx.globalAlpha = nightMix * twinkle;
    ctx.fillStyle = i % 7 === 0 ? "#b9f4ff" : "#ffffff";
    ctx.beginPath();
    ctx.arc(x, y, i % 7 === 0 ? 1.8 : 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = nightMix * 0.92;
  ctx.fillStyle = "#e0f2fe";
  ctx.shadowColor = "#bfdbfe";
  ctx.shadowBlur = 22;
  ctx.beginPath();
  ctx.arc(150, 112, 31, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
  ctx.beginPath();
  ctx.arc(163, 101, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWeatherOverlay(ctx) {
  const weather = gameState.weather;
  if (!weather || weather.intensity <= 0) return;

  if (weather.type === "rain" || weather.type === "storm") {
    ctx.save();
    const drops = Math.round(weather.intensity * (weather.type === "storm" ? 150 : 105));
    ctx.strokeStyle = weather.type === "storm" ? "rgba(190, 220, 255, 0.34)" : "rgba(220, 244, 255, 0.25)";
    ctx.lineWidth = weather.type === "storm" ? 1.5 : 1;
    for (let i = 0; i < drops; i++) {
      const x = (i * 173 + gameState.worldTime * 300) % (VIRTUAL_WIDTH + 30);
      const y = (i * 97 + gameState.worldTime * (weather.type === "storm" ? 520 : 390)) % VIRTUAL_HEIGHT;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 9, y + 20);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (weather.type === "fog" || weather.type === "storm") {
    const fog = ctx.createLinearGradient(0, VIRTUAL_HEIGHT * 0.38, 0, VIRTUAL_HEIGHT);
    fog.addColorStop(0, "rgba(220, 240, 255, 0)");
    fog.addColorStop(1, `rgba(205, 225, 245, ${weather.intensity * (weather.type === "storm" ? 0.12 : 0.2)})`);
    ctx.fillStyle = fog;
    ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
  }
}

function drawAtmosphere(ctx, cfg) {
  if (cfg.id < 3) return;

  ctx.save();
  for (let i = 0; i < 44; i++) {
    const x = ((i * 197.3 - gameState.cameraX * 0.035) % (VIRTUAL_WIDTH + 24) + VIRTUAL_WIDTH + 24) % (VIRTUAL_WIDTH + 24) - 12;
    const y = 22 + ((i * 83.7) % 300);
    const twinkle = 0.35 + (Math.sin(gameState.worldTime * 1.8 + i * 2.4) + 1) * 0.3;
    ctx.globalAlpha = twinkle;
    ctx.fillStyle = i % 5 === 0 ? "#b9f4ff" : "#ffffff";
    ctx.beginPath();
    ctx.arc(x, y, i % 5 === 0 ? 1.8 : 1, 0, Math.PI * 2);
    ctx.fill();
    if (i % 5 === 0) {
      ctx.fillRect(x - 3, y - 0.5, 6, 1);
      ctx.fillRect(x - 0.5, y - 3, 1, 6);
    }
  }
  ctx.restore();
}

function drawClouds(ctx, cloudColor) {
  ctx.save();
  ctx.fillStyle = cloudColor;
  ctx.shadowColor = cloudColor;
  ctx.shadowBlur = 18;
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 280 - gameState.cameraX * 0.12 + gameState.worldTime * 12) % (VIRTUAL_WIDTH + 240)) - 120;
    const cy = 75 + (i % 3) * 52;
    ctx.beginPath();
    ctx.arc(cx, cy, 26, 0, Math.PI * 2);
    ctx.arc(cx + 24, cy - 10, 32, 0, Math.PI * 2);
    ctx.arc(cx + 52, cy, 24, 0, Math.PI * 2);
    ctx.fill();
  }
  // Phase 06: drifting high-altitude sky ribbons
  ctx.globalAlpha = 0.18;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const y = 38 + i * 27;
    const x = ((gameState.worldTime * (8 + i * 3) + i * 310) % (VIRTUAL_WIDTH + 260)) - 130;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 55, y - 8, x + 115, y + 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMountainLayer(ctx, color, parallax, baseY, amp, step) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, VIRTUAL_HEIGHT);
  const offset = gameState.cameraX * parallax;
  const firstIdx = Math.floor(offset / step) - 1;
  const lastIdx = Math.ceil((offset + VIRTUAL_WIDTH) / step) + 1;
  for (let idx = firstIdx; idx <= lastIdx; idx++) {
    const screenX = idx * step - offset;
    const peakH = baseY - (Math.sin(idx * 2.17) * 0.5 + 0.5) * amp;
    ctx.lineTo(screenX, baseY);
    ctx.lineTo(screenX + step * 0.5, peakH);
  }
  ctx.lineTo(VIRTUAL_WIDTH, baseY);
  ctx.lineTo(VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
  ctx.closePath();
  ctx.fill();
  // Phase 07: premium ridgeline highlights
  ctx.globalAlpha = 0.18;
  ctx.strokeStyle = "#dbeafe";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let idx = firstIdx; idx <= lastIdx; idx++) {
    const screenX = idx * step - offset;
    const peakH = baseY - (Math.sin(idx * 2.17) * 0.5 + 0.5) * amp;
    if (idx === firstIdx) ctx.moveTo(screenX + step * 0.5, peakH);
    else ctx.lineTo(screenX + step * 0.5, peakH);
  }
  ctx.stroke();
  ctx.restore();
}

function drawWindZones(ctx) {
  for (const wz of gameState.windZones) {
    const isTail = wz.windX >= 0;
    ctx.save();
    ctx.fillStyle = isTail ? "rgba(16, 185, 129, 0.1)" : "rgba(56, 189, 248, 0.11)";
    ctx.strokeStyle = isTail ? "rgba(52, 211, 153, 0.35)" : "rgba(125, 211, 252, 0.35)";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.fillRect(wz.x, wz.y, wz.w, wz.h);
    ctx.strokeRect(wz.x, wz.y, wz.w, wz.h);
    ctx.setLineDash([]);

    // Zone Header Badge
    ctx.fillStyle = isTail ? "rgba(6, 95, 70, 0.85)" : "rgba(12, 74, 110, 0.85)";
    ctx.fillRect(wz.x + 12, wz.y + 10, 150, 26);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 13px Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`${isTail ? "💨 >>>" : "❄️ <<<"} ${wz.label}`, wz.x + 20, wz.y + 28);

    // Animated Wind Streaks
    ctx.strokeStyle = isTail ? "rgba(110, 231, 183, 0.65)" : "rgba(186, 230, 253, 0.65)";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    for (const s of gameState.windStreaks) {
      if (s.zoneId !== wz.id) continue;
      const dir = isTail ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x + dir * s.len, s.y + (wz.windY / 350) * s.len);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawPlatforms(ctx, cfg) {
  const theme = cfg.theme;
  for (const plat of gameState.platforms) {
    if (plat.type === "secret" && !plat.revealed) continue;
    ctx.save();
    if (plat.type === "disappearing" && plat.disappearState === "crumbling") {
      ctx.globalAlpha = Math.max(0.18, Math.min(1, plat.disappearTimer / 0.95));
    }
    const rockGradient = ctx.createLinearGradient(plat.x, plat.y, plat.x, plat.y + plat.h);
    rockGradient.addColorStop(0, plat.type === "secret" ? "#6d5aa8" : theme.cliffColor);
    rockGradient.addColorStop(1, "rgba(10, 17, 35, 0.92)");
    ctx.fillStyle = rockGradient;
    ctx.beginPath();
    ctx.roundRect(plat.x, plat.y, plat.w, plat.h, 10);
    ctx.fill();

    // Subtle stone shading
    ctx.fillStyle = "rgba(0, 0, 0, 0.18)";
    ctx.fillRect(plat.x + 12, plat.y + 24, plat.w - 24, Math.max(0, plat.h - 32));
    // Phase 10: premium bevel and anchor details
    ctx.fillStyle = "rgba(226, 232, 240, 0.22)";
    for (let rx = plat.x + 18; rx < plat.x + plat.w - 12; rx += 34) {
      ctx.beginPath();
      ctx.arc(rx, plat.y + 36, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Top turf / cap
    const turfGradient = ctx.createLinearGradient(0, plat.y, 0, plat.y + 16);
    const capColor = plat.type === "goal" ? "#6ee7b7" : plat.type === "secret" ? "#c4b5fd" : theme.grassColor;
    turfGradient.addColorStop(0, capColor);
    turfGradient.addColorStop(1, plat.type === "goal" ? "#059669" : plat.type === "secret" ? "#7c3aed" : theme.cliffColor);
    ctx.fillStyle = turfGradient;
    ctx.beginPath();
    ctx.roundRect(plat.x - 2, plat.y, plat.w + 4, 14, 7);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.46)";
    ctx.fillRect(plat.x + 8, plat.y + 2, Math.max(0, plat.w - 16), 2);

    // Border highlight
    ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(plat.x, plat.y, plat.w, plat.h, 10);
    ctx.stroke();

    // Decorative tree on start/end large cliffs
    if (plat.h > 100) {
      const treeX = plat.type === "goal" ? plat.x + plat.w - 45 : plat.x + 42;
      drawTree(ctx, treeX, plat.y, theme.treeColor);
    }

    // Moving platform indicator arrows
    if (plat.type === "moving") {
      ctx.fillStyle = "#fde047";
      ctx.font = "bold 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(plat.moveAxis === "x" ? "◀ MOVING ▶" : "▲ MOVING ▼", plat.x + plat.w / 2, plat.y + 24);
    } else if (plat.type === "disappearing") {
      ctx.fillStyle = "#fff7ed";
      ctx.font = "bold 11px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(plat.disappearState === "crumbling" ? "⚠ CRUMBLING" : "VANISHING", plat.x + plat.w / 2, plat.y + 24);
    } else if (plat.type === "secret") {
      ctx.strokeStyle = "rgba(221, 214, 254, 0.85)";
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(plat.x + 2, plat.y + 3, plat.w - 4, plat.h - 6);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }
}

function drawCollectibles(ctx) {
  for (const item of gameState.collectibles) {
    if (item.collected || (item.hidden && !item.revealed)) continue;
    const bob = Math.sin(gameState.worldTime * 3.2 + item.bobPhase) * 4;
    const y = item.y + bob;
    const isPowerup = Object.prototype.hasOwnProperty.call(POWERUP_DURATIONS, item.type);
    const color =
      item.type === "coin" ? "#fbbf24" :
      item.type === "star" ? "#fde68a" :
      item.type === "gem" ? "#c084fc" :
      item.type === "shield" ? "#38bdf8" :
      item.type === "booster" ? "#fb923c" : "#2dd4bf";

    ctx.save();
    ctx.translate(item.x, y);
    ctx.rotate(isPowerup ? 0 : Math.sin(gameState.worldTime * 1.4 + item.bobPhase) * 0.12);
    ctx.shadowColor = color;
    ctx.shadowBlur = 12 + Math.sin(gameState.worldTime * 5 + item.bobPhase) * 3;
    ctx.fillStyle = color;
    ctx.strokeStyle = "#fff7ed";
    ctx.lineWidth = 2;

    if (item.type === "coin") {
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 13, Math.sin(gameState.worldTime * 2 + item.bobPhase) * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#fff7c2";
      ctx.fillRect(-1.5, -7, 3, 14);
    } else if (item.type === "star") {
      drawStarShape(ctx, 0, 0, 14, 6);
      ctx.fill();
      ctx.stroke();
    } else if (item.type === "gem") {
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(11, -5);
      ctx.lineTo(8, 10);
      ctx.lineTo(0, 15);
      ctx.lineTo(-8, 10);
      ctx.lineTo(-11, -5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255,255,255,0.65)";
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(0, 12);
      ctx.moveTo(-8, -4);
      ctx.lineTo(8, -4);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#10243f";
      ctx.font = "900 13px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(item.type === "shield" ? "S" : item.type === "booster" ? "2×" : "◷", 0, 1);
    }
    ctx.restore();
  }
}

function drawStarShape(ctx, x, y, outerRadius, points) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / points;
    const radius = i % 2 === 0 ? outerRadius : outerRadius * 0.48;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawPortals(ctx) {
  for (const portal of gameState.portals) {
    const pulse = 1 + Math.sin(gameState.worldTime * 5 + portal.x) * 0.08;
    ctx.save();
    ctx.translate(portal.x, portal.y);
    ctx.shadowColor = portal.color;
    ctx.shadowBlur = 20;
    ctx.strokeStyle = portal.color;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 20 * pulse, 30 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 11 * pulse, 22 * pulse, gameState.worldTime, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = portal.color;
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.ellipse(0, 0, 17 * pulse, 26 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawCheckpoints(ctx) {
  for (const checkpoint of getCurrentConfig().checkpoints || []) {
    const active = gameState.checkpoint && gameState.checkpoint.id === checkpoint.id;
    ctx.save();
    ctx.strokeStyle = active ? "#34d399" : "rgba(226,232,240,0.65)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(checkpoint.x, checkpoint.y + 24);
    ctx.lineTo(checkpoint.x, checkpoint.y - 28);
    ctx.stroke();
    ctx.fillStyle = active ? "#34d399" : "#94a3b8";
    ctx.beginPath();
    ctx.moveTo(checkpoint.x + 2, checkpoint.y - 27);
    ctx.lineTo(checkpoint.x + 23, checkpoint.y - 20);
    ctx.lineTo(checkpoint.x + 2, checkpoint.y - 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = active ? "rgba(52,211,153,0.25)" : "rgba(148,163,184,0.14)";
    ctx.beginPath();
    ctx.arc(checkpoint.x, checkpoint.y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawTree(ctx, x, groundY, foliageColor) {
  ctx.save();
  ctx.fillStyle = "#5c3a21";
  ctx.fillRect(x - 6, groundY - 46, 12, 46);

  ctx.fillStyle = foliageColor;
  ctx.beginPath();
  ctx.moveTo(x, groundY - 102);
  ctx.lineTo(x - 28, groundY - 40);
  ctx.lineTo(x + 28, groundY - 40);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(x, groundY - 128);
  ctx.lineTo(x - 22, groundY - 72);
  ctx.lineTo(x + 22, groundY - 72);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawGoalMarker(ctx, goal) {
  ctx.save();
  const poleX = goal.x;
  const poleY = goal.y;

  // Pole
  ctx.strokeStyle = "#f8fafc";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(poleX, poleY);
  ctx.lineTo(poleX, poleY - 96);
  ctx.stroke();

  // Waving Flag
  const wave = Math.sin(gameState.worldTime * 5) * 5;
  ctx.fillStyle = "#ffd166";
  ctx.beginPath();
  ctx.moveTo(poleX + 2, poleY - 94);
  ctx.quadraticCurveTo(poleX + 28, poleY - 98 + wave, poleX + 58, poleY - 82);
  ctx.lineTo(poleX + 2, poleY - 64);
  ctx.closePath();
  ctx.fill();

  // Glow ring around landing pad
  ctx.fillStyle = "rgba(16, 185, 129, 0.28)";
  ctx.fillRect(poleX - 55, poleY - 6, 110, 6);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 13px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(goal.label, poleX, poleY - 108);
  ctx.restore();
}

function drawObstacles(ctx) {
  for (const obs of gameState.obstacles) {
    ctx.save();
    // Moving track rail hint
    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    if (obs.moveAxis === "x") {
      ctx.moveTo(obs.baseX - obs.amplitude, obs.baseY + obs.h / 2);
      ctx.lineTo(obs.baseX + obs.amplitude + obs.w, obs.baseY + obs.h / 2);
    } else {
      ctx.moveTo(obs.baseX + obs.w / 2, obs.baseY - obs.amplitude);
      ctx.lineTo(obs.baseX + obs.w / 2, obs.baseY + obs.amplitude + obs.h);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Spiked drone body
    ctx.fillStyle = "#ef476f";
    ctx.beginPath();
    ctx.roundRect(obs.x, obs.y, obs.w, obs.h, 8);
    ctx.fill();

    ctx.strokeStyle = "#ffe5ec";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Hazard stripes
    ctx.fillStyle = "#1e1b18";
    for (let sx = obs.x + 8; sx < obs.x + obs.w - 10; sx += 16) {
      ctx.fillRect(sx, obs.y + 6, 7, obs.h - 12);
    }
    ctx.restore();
  }
}

function drawRotatingObstacles(ctx) {
  for (const obstacle of gameState.rotatingObstacles) {
    const angle = gameState.worldTime * obstacle.speed + obstacle.phase;
    ctx.save();
    ctx.translate(obstacle.x, obstacle.y);
    ctx.rotate(angle);
    ctx.shadowColor = "#fb7185";
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#fb7185";
    ctx.strokeStyle = "#ffe4e6";
    ctx.lineWidth = 2;
    for (let blade = 0; blade < 4; blade++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.roundRect(-5, -obstacle.radius, 10, obstacle.radius * 1.55, 5);
      ctx.fill();
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#7f1d3c";
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fff1f2";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
}

function drawBoss(ctx) {
  const boss = gameState.boss;
  if (!boss) return;

  const vulnerable = boss.vulnerable && !boss.defeated;
  ctx.save();
  ctx.translate(boss.x, boss.y);
  ctx.globalAlpha = boss.defeated ? 0.3 : 1;
  ctx.shadowColor = vulnerable ? "#fbbf24" : "#c084fc";
  ctx.shadowBlur = vulnerable ? 24 : 14;
  ctx.fillStyle = "#312e81";
  ctx.strokeStyle = vulnerable ? "#fde68a" : "#ddd6fe";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, boss.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.fillStyle = "#c4b5fd";
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + gameState.worldTime * 0.2;
    const spikeX = Math.cos(angle) * (boss.radius - 2);
    const spikeY = Math.sin(angle) * (boss.radius - 2);
    ctx.beginPath();
    ctx.arc(spikeX, spikeY, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = vulnerable ? "#fff7ae" : "#fb7185";
  ctx.beginPath();
  ctx.arc(0, 0, boss.radius * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#20143f";
  ctx.font = "900 17px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(vulnerable ? "!" : "✦", 0, 1);
  ctx.restore();
}

function drawBarriers(ctx) {
  for (const bar of gameState.barriers) {
    ctx.save();
    // Emitter caps top & bottom
    ctx.fillStyle = "#334155";
    ctx.fillRect(bar.x - 4, bar.y - 10, bar.w + 8, 12);
    ctx.fillRect(bar.x - 4, bar.y + bar.h - 2, bar.w + 8, 12);

    if (bar.state === "active") {
      ctx.fillStyle = "rgba(239, 71, 111, 0.88)";
      ctx.fillRect(bar.x, bar.y, bar.w, bar.h);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(bar.x + bar.w * 0.35, bar.y, bar.w * 0.3, bar.h);
    } else if (bar.state === "warning") {
      const pulse = 0.35 + 0.35 * Math.sin(gameState.worldTime * 22);
      ctx.fillStyle = `rgba(255, 183, 3, ${pulse})`;
      ctx.fillRect(bar.x + 4, bar.y, bar.w - 8, bar.h);
    } else {
      ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
      ctx.setLineDash([4, 6]);
      ctx.strokeRect(bar.x + 6, bar.y, bar.w - 12, bar.h);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }
}

function drawSwings(ctx) {
  const p = gameState.player;
  const nearest = findNearestSwingAnchor();

  for (const swing of gameState.swings) {
    const isAttached = p.attachedSwing === swing;
    const isNearest = nearest === swing;

    const endX = isAttached ? p.x : swing.x + Math.sin(swing.idleAngle) * swing.length;
    const endY = isAttached ? p.y : swing.y + Math.cos(swing.idleAngle) * swing.length;

    ctx.save();
    ctx.shadowColor = isAttached ? "#5eead4" : "rgba(148, 163, 184, 0.65)";
    ctx.shadowBlur = isAttached ? 18 : 6;

    // Overhead support bracket / sky beam
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(swing.x, 0);
    ctx.lineTo(swing.x, swing.y);
    ctx.stroke();

    // Subtle grab range halo when nearby or in Level 1
    if (isNearest || (!isAttached && getCurrentConfig().id === 1)) {
      const pulse = 1 + Math.sin(gameState.worldTime * 6) * 0.06;
      ctx.strokeStyle = isNearest ? "rgba(255, 209, 102, 0.85)" : "rgba(255, 255, 255, 0.25)";
      ctx.lineWidth = isNearest ? 3 : 1.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(endX, endY, (isNearest ? 56 : 44) * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Layered steel chain with individually outlined links
    const dx = endX - swing.x;
    const dy = endY - swing.y;
    const totalLen = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const linkCount = Math.max(4, Math.floor(totalLen / 13));
    const metalGradient = ctx.createLinearGradient(swing.x, swing.y, endX, endY);
    metalGradient.addColorStop(0, "#64748b");
    metalGradient.addColorStop(0.48, "#f8fafc");
    metalGradient.addColorStop(1, "#94a3b8");

    ctx.strokeStyle = "rgba(15, 23, 42, 0.72)";
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(swing.x, swing.y);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.strokeStyle = metalGradient;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(swing.x, swing.y);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    for (let i = 0; i <= linkCount; i++) {
      const t = i / linkCount;
      ctx.save();
      ctx.translate(swing.x + dx * t, swing.y + dy * t);
      ctx.rotate(angle + (i % 2 === 0 ? 0 : Math.PI / 2));
      ctx.fillStyle = i % 2 === 0 ? "#cbd5e1" : "#94a3b8";
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 3.2, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(-0.7, -0.5, 1.4, 2.5, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Anchor Ring Hub
    ctx.fillStyle = isAttached ? "#06d6a0" : "#ffb703";
    ctx.beginPath();
    ctx.arc(swing.x, swing.y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Hanging Handle Ring (when unattached)
    if (!isAttached) {
      ctx.fillStyle = isNearest ? "#ffd166" : "#f8fafc";
      ctx.beginPath();
      ctx.arc(endX, endY, isNearest ? 13 : 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isNearest ? "#fb8500" : "#334155";
      ctx.lineWidth = 3;
      ctx.stroke();

      if (isNearest) {
        ctx.fillStyle = "#0f172a";
        ctx.font = "bold 12px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(gameState.isTouchDevice ? "!" : "E", endX, endY + 0.5);
      }
    }

    ctx.restore();
  }
}

function drawPlayer(ctx) {
  const p = gameState.player;
  const skin = CHARACTER_SKINS.find((item) => item.id === gameState.selectedSkin) || CHARACTER_SKINS[0];
  const swingPose = p.poseSwing;
  const jumpPose = p.poseJump;
  const fallPose = p.poseFall;
  const moving = p.grounded && Math.abs(p.vx) > 35;
  const idle = p.grounded && !moving;
  const stride = moving ? Math.sin(p.animPhase) : 0;
  const tuck = Math.sin(gameState.worldTime * 8) * 2 * swingPose;
  const bob = idle ? Math.sin(gameState.worldTime * 3.2) * 1.3 : 0;
  const blink = (gameState.worldTime + 0.35) % 4.1 < 0.14;

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.bodyTilt);

  // Phase 01: aerodynamic explorer silhouette
  ctx.save();
  ctx.translate(-p.facing * 8, -2);
  ctx.rotate(-p.facing * 0.12);
  ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(-p.facing * 8, 5);
  ctx.lineTo(-p.facing * 3, 11);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  if (gameState.powerups.shield > 0) {
    const pulse = 1 + Math.sin(gameState.worldTime * 8) * 0.045;
    ctx.save();
    ctx.globalAlpha = 0.42 + Math.sin(gameState.worldTime * 6) * 0.08;
    ctx.fillStyle = "rgba(56, 189, 248, 0.2)";
    ctx.strokeStyle = "#bae6fd";
    ctx.lineWidth = 2;
    ctx.shadowColor = "#38bdf8";
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(0, 0, 30 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  const stretch = jumpPose * 0.06 - fallPose * 0.03;
  const squashX = 1 + p.landSquash - stretch;
  const squashY = 1 - p.landSquash * 0.8 + stretch;
  ctx.scale(squashX, squashY);
  ctx.translate(0, bob);

  const scarfDir = p.vx !== 0 ? -Math.sign(p.vx) : -p.facing;
  const flutter = Math.sin(gameState.worldTime * (13 + swingPose * 7)) * (4 + swingPose * 3);
  ctx.fillStyle = skin.scarf;
  ctx.beginPath();
  ctx.moveTo(-5, -12);
  ctx.quadraticCurveTo(scarfDir * 14, -17 + flutter, scarfDir * 24, -10 - flutter);
  ctx.lineTo(scarfDir * 15, -7);
  ctx.quadraticCurveTo(scarfDir * 4, -10 + flutter, -1, -7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const legReach = jumpPose * 5 + fallPose * 8 + swingPose * (6 + tuck);
  const leftLegX = moving ? -5 - stride * 0.58 : -6;
  const rightLegX = moving ? 5 + stride * 0.58 : 6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#172554";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-5, 8);
  ctx.lineTo(leftLegX, 15 + legReach - stride * 0.32);
  ctx.lineTo(leftLegX - 1, 20 + legReach - stride * 0.32);
  ctx.moveTo(5, 8);
  ctx.lineTo(rightLegX, 15 + legReach + stride * 0.32);
  ctx.lineTo(rightLegX + 2, 20 + legReach + stride * 0.32);
  ctx.stroke();

  ctx.fillStyle = "#fbbf24";
  ctx.beginPath();
  ctx.roundRect(leftLegX - 5, 17 + legReach - stride * 0.32, 10, 6, 3);
  ctx.roundRect(rightLegX - 3, 17 + legReach + stride * 0.32, 10, 6, 3);
  ctx.fill();
  ctx.fillStyle = "#fb7185";
  ctx.beginPath();
  ctx.roundRect(leftLegX - 6, 21 + legReach - stride * 0.32, 12, 3, 2);
  ctx.roundRect(rightLegX - 4, 21 + legReach + stride * 0.32, 12, 3, 2);
  ctx.fill();

  const sleeveColor = swingPose > 0.5 ? "#2dd4bf" : skin.suitStart;
  const leftArmLift = -jumpPose * 8 - swingPose * 15 - fallPose * 3 + (moving ? stride * 0.45 : 0);
  const rightArmLift = -jumpPose * 11 - swingPose * 12 - fallPose * 3 - (moving ? stride * 0.45 : 0);
  ctx.strokeStyle = "#12304a";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(-8, -4);
  ctx.lineTo(-14, 2 + leftArmLift);
  ctx.moveTo(8, -4);
  ctx.lineTo(14, 2 + rightArmLift);
  ctx.stroke();
  ctx.strokeStyle = sleeveColor;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-8, -5);
  ctx.lineTo(-14, 1 + leftArmLift);
  ctx.moveTo(8, -5);
  ctx.lineTo(14, 1 + rightArmLift);
  ctx.stroke();

  ctx.fillStyle = "#f8fafc";
  ctx.beginPath();
  ctx.arc(-15, 2 + leftArmLift, 3.5, 0, Math.PI * 2);
  ctx.arc(15, 2 + rightArmLift, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Explorer pack and reinforced suit
  ctx.fillStyle = "#c2413b";
  ctx.beginPath();
  ctx.roundRect(-14 * p.facing, -5, 8, 15, 4);
  ctx.fill();
  const suitGradient = ctx.createLinearGradient(-12, -5, 12, 14);
  suitGradient.addColorStop(0, swingPose > 0.5 ? "#5eead4" : skin.suitStart);
  suitGradient.addColorStop(1, swingPose > 0.5 ? "#0f766e" : skin.suitEnd);
  ctx.fillStyle = suitGradient;
  ctx.beginPath();
  ctx.roundRect(-10, -6, 20, 22, 7);
  ctx.fill();
  ctx.strokeStyle = "#e0f2fe";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#fbbf24";
  ctx.beginPath();
  ctx.roundRect(-2, -3, 5, 12, 2);
  ctx.fill();

  // Helmet, glass visor, and expressive eyes
  ctx.shadowColor = "#7dd3fc";
  ctx.shadowBlur = 10;
  ctx.fillStyle = "#f8fafc";
  ctx.beginPath();
  ctx.arc(0, -13, 12, Math.PI, Math.PI * 2);
  ctx.lineTo(12, -9);
  ctx.quadraticCurveTo(0, -3, -12, -9);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
  ctx.beginPath();
  ctx.ellipse(-6, -15, 3.2, 1.4, -0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#12304a";
  ctx.beginPath();
  ctx.roundRect(-9, -12, 18, 8, 4);
  ctx.fill();
  if (blink) {
    ctx.strokeStyle = "#fde68a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-5, -8);
    ctx.lineTo(-2, -8);
    ctx.moveTo(3, -8);
    ctx.lineTo(6, -8);
    ctx.stroke();
  } else {
    ctx.fillStyle = "#fde68a";
    ctx.beginPath();
    ctx.arc(-3.5, -8, 1.6, 0, Math.PI * 2);
    ctx.arc(4.5, -8, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "#fb7185";
  ctx.beginPath();
  ctx.roundRect(-5, -22, 10, 4, 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.82)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-5, -20);
  ctx.lineTo(5, -20);
  ctx.stroke();

  if (swingPose > 0.35) {
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(3, -7);
    ctx.lineTo(7, -24);
    ctx.stroke();
    ctx.fillStyle = "#fbbf24";
    ctx.beginPath();
    ctx.arc(7, -25, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawPlayerTrail(ctx) {
  for (const mark of gameState.playerTrail) {
    const lifeRatio = Math.max(0, mark.life / mark.maxLife);
    ctx.save();
    ctx.globalAlpha = lifeRatio * 0.35;
    ctx.translate(mark.x, mark.y);
    ctx.rotate(mark.angle);
    ctx.fillStyle = mark.color;
    ctx.shadowColor = mark.color;
    ctx.shadowBlur = 7;
    ctx.beginPath();
    ctx.ellipse(-mark.size * 0.3, 0, mark.size * lifeRatio, mark.size * 0.55 * lifeRatio, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawParticlesAndPopups(ctx) {
  // Phase 20: premium particle bloom
  for (const pt of gameState.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.shadowColor = pt.color;
    ctx.shadowBlur = pt.shape === "spark" ? 8 : 4;
    if (pt.shape === "ring") {
      const progress = 1 - pt.life / pt.maxLife;
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = Math.max(0.8, 2.4 * (1 - progress));
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size + progress * 22, 0, Math.PI * 2);
      ctx.stroke();
    } else if (pt.shape === "spark") {
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = Math.max(0.8, pt.size * (pt.life / pt.maxLife));
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x - pt.vx * 0.035, pt.y - pt.vy * 0.035);
      ctx.stroke();
    } else {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  for (const pop of gameState.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
    ctx.fillStyle = "#ffd166";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 4;
    ctx.font = "bold 17px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }
}

function drawLevel1TutorialCallouts(ctx) {
  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
  ctx.beginPath();
  ctx.roundRect(45, 345, 255, 56, 12);
  ctx.roundRect(390, 62, 195, 44, 10);
  ctx.roundRect(700, 62, 195, 44, 10);
  ctx.fill();

  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 14px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("1. Run & Press SPACE to Jump", 172, 369);
  ctx.fillStyle = "#ffd166";
  ctx.fillText("Aim for the glowing ring →", 172, 389);

  ctx.fillStyle = "#ffffff";
  ctx.fillText("2. Press E to Attach!", 487, 89);
  ctx.fillText("3. Release & Transfer!", 797, 89);
  ctx.restore();
}

function drawConfetti(ctx) {
  for (const cf of gameState.confetti) {
    ctx.save();
    ctx.translate(cf.x, cf.y);
    ctx.rotate(cf.rot);
    ctx.fillStyle = cf.color;
    ctx.fillRect(-cf.size / 2, -cf.size / 3, cf.size, cf.size * 0.66);
    ctx.restore();
  }
}

/* ==========================================================================
   11. MAIN GAME LOOP & INITIALIZATION
   ========================================================================== */

let lastFrameTime = 0;

function gameLoop(timestamp) {
  if (!lastFrameTime) lastFrameTime = timestamp;
  const rawDt = (timestamp - lastFrameTime) / 1000;
  lastFrameTime = timestamp;

  // Clamp dt to prevent huge physics jumps when tab is backgrounded
  const dt = Math.min(rawDt, 0.05);

  if (gameState.status === "playing") {
    gameState.timer += dt;

    updateSwingsAndWorld(dt);
    updatePowerupTimers(dt);
    updatePlayerMovement(dt);
    gameState.player.previousX = gameState.player.x;
    gameState.player.previousY = gameState.player.y;
    applyGravityAndPhysics(dt);
    resolvePlatformCollisions();
    updatePlayerAnimation(dt);
    updatePlayerTrail(dt);

    if (gameState.status === "playing") {
      checkCollectibleCollisions();
      checkPortalCollisions();
      checkCheckpointActivation();
      revealSecretAreas();
      if (gameState.status === "playing") checkBossCollision();
      if (gameState.status === "playing") checkObstacleCollisions();
      const trialLimit = Math.ceil(getCurrentConfig().parTime * 1.6);
      if (gameState.status === "playing" && gameState.timeTrialMode && gameState.timer >= trialLimit) {
        triggerGameOver("Time trial expired! Try a faster route.", "timeout");
      }
      updateCamera(dt);
      updateParticlesAndPopups(dt);
      updateHUD();
    }
  } else if (gameState.status === "victory") {
    gameState.worldTime += dt;
    updateParticlesAndPopups(dt);
  } else {
    // Gentle ambient background sway on menus/overlays
    gameState.worldTime += dt * 0.5;
  }

  renderGame();
  requestAnimationFrame(gameLoop);
}

function ensureRoundRectPolyfill() {
  if (typeof CanvasRenderingContext2D !== "undefined" && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      const radius = typeof r === "number" ? Math.min(r, w / 2, h / 2) : 0;
      this.beginPath();
      this.moveTo(x + radius, y);
      this.arcTo(x + w, y, x + w, y + h, radius);
      this.arcTo(x + w, y + h, x, y + h, radius);
      this.arcTo(x, y + h, x, y, radius);
      this.arcTo(x, y, x + w, y, radius);
      this.closePath();
      return this;
    };
  }
}

function initGame() {
  ensureRoundRectPolyfill();
  cacheDomElements();
  loadSavedProgress();
  SoundManager.bindUnlockListeners();
  updateSoundButtons();
  setupKeyboardControls();
  setupMobileControls();
  setupMenuButtons();

  // Load Level 1 behind the main menu so the live canvas looks vibrant immediately
  const savedCheckpoint = gameState.checkpoint;
  loadLevel(0);
  if (savedCheckpoint) {
    gameState.checkpoint = savedCheckpoint;
    dom.btnContinue.classList.toggle("hidden", savedCheckpoint.id === "spawn");
  }
  setScreen("menu");

  requestAnimationFrame(gameLoop);
}

// Expose safe read-only state hook for automated QA verification
window.__CHAIN_SWING_DEBUG__ = {
  getState: () => gameState,
  getLevels: () => LEVEL_CONFIGS,
  getSoundManager: () => SoundManager,
  loadLevelForTest: (idx) => startLevel(idx, false)
};

window.addEventListener("DOMContentLoaded", initGame);
