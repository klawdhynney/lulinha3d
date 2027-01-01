// Notas em Ré Mixolídio (escala tradicional do baião nordestino — 8 compassos: Parte A + Parte B)
const BAIAO_MELODY = [
  // Compasso 1 (D)
  293.66, 0, 369.99, 440.00, 0, 440.00, 493.88, 0, 440.00, 0, 392.00, 369.99, 0, 329.63, 293.66, 0,
  // Compasso 2 (C -> G)
  523.25, 0, 493.88, 440.00, 0, 392.00, 440.00, 0, 392.00, 0, 369.99, 329.63, 0, 392.00, 0, 0,
  // Compasso 3 (D -> A)
  440.00, 0, 493.88, 523.25, 0, 587.33, 523.25, 0, 493.88, 0, 440.00, 392.00, 0, 369.99, 440.00, 0,
  // Compasso 4 (G -> C -> D)
  392.00, 0, 369.99, 329.63, 0, 293.66, 329.63, 0, 369.99, 0, 329.63, 293.66, 0, 0, 0, 0,
  // Compasso 5 (Parte B — D agudo)
  587.33, 0, 523.25, 493.88, 0, 440.00, 0, 0, 493.88, 0, 523.25, 493.88, 0, 440.00, 392.00, 0,
  // Compasso 6 (C -> G respira)
  440.00, 0, 0, 392.00, 0, 369.99, 392.00, 0, 440.00, 0, 392.00, 329.63, 0, 0, 0, 0,
  // Compasso 7 (G -> A)
  392.00, 0, 440.00, 493.88, 0, 523.25, 0, 0, 493.88, 0, 440.00, 392.00, 0, 369.99, 329.63, 0,
  // Compasso 8 (D resolução suave)
  293.66, 0, 329.63, 369.99, 0, 440.00, 392.00, 0, 369.99, 0, 329.63, 293.66, 0, 0, 293.66, 0,
];

const BAIAO_BASS = [
  // Baixo de sanfona (D2=73.42, C2=65.41, G2=98.00, A2=110.00) — 8 compassos
  73.42, 0, 0, 110.00, 0, 0, 73.42, 0, 73.42, 0, 0, 110.00, 0, 0, 73.42, 0,
  65.41, 0, 0, 98.00,  0, 0, 98.00, 0, 98.00, 0, 0, 73.42,  0, 0, 98.00, 0,
  73.42, 0, 0, 110.00, 0, 0, 73.42, 0, 110.00, 0, 0, 82.41, 0, 0, 110.00, 0,
  98.00, 0, 0, 65.41,  0, 0, 73.42, 0, 73.42, 0, 0, 110.00, 0, 0, 73.42, 0,
  73.42, 0, 0, 110.00, 0, 0, 98.00, 0, 73.42, 0, 0, 110.00, 0, 0, 98.00, 0,
  65.41, 0, 0, 98.00,  0, 0, 65.41, 0, 98.00, 0, 0, 82.41,  0, 0, 98.00, 0,
  98.00, 0, 0, 110.00, 0, 0, 98.00, 0, 110.00, 0, 0, 82.41, 0, 0, 110.00, 0,
  73.42, 0, 0, 98.00,  0, 0, 73.42, 0, 73.42, 0, 0, 110.00, 0, 0, 73.42, 0,
];

export const MIN_AUDIBLE_DB = -60;
export const MAX_VOLUME_DB = 6;

export const AUDIO_PRIORITY = Object.freeze({
  AMBIENT: 1,
  NORMAL: 2,
  HIGH: 3,
  CRITICAL: 4,
});

export function dbToLinear(db) {
  if (!Number.isFinite(db) || db <= MIN_AUDIBLE_DB) return 0;
  return Math.pow(10, Math.min(MAX_VOLUME_DB, db) / 20);
}

export function linearToDb(linear) {
  if (!(linear > 0.001)) return MIN_AUDIBLE_DB;
  return Math.max(MIN_AUDIBLE_DB, Math.min(MAX_VOLUME_DB, 20 * Math.log10(linear)));
}

export function sliderToDb(norm01, minDb = -42, maxDb = 0) {
  const v = Number(norm01);
  if (!Number.isFinite(v) || v <= 0.001) return MIN_AUDIBLE_DB;
  const clamped = Math.max(0, Math.min(1, v));
  return minDb + clamped * (maxDb - minDb);
}

export function dbToSlider(db, minDb = -42, maxDb = 0) {
  if (!Number.isFinite(db) || db <= MIN_AUDIBLE_DB + 0.5) return 0;
  return Math.max(0, Math.min(1, (db - minDb) / (maxDb - minDb)));
}

/**
 * Sistema completo de áudio procedural via Web Audio API (100% offline):
 * - Árvore de barramentos em dB: `masterBus -> compressor -> destination`,
 *   `sfxBus -> masterBus`, `ambienceBus -> ambienceDuck -> sfxBus`,
 *   `musicBus -> musicFilter -> musicDuck -> masterBus`.
 * - Prioridades de canais com voice stealing suave (`AUDIO_PRIORITY`).
 * - Variação anti-repetição (`_vary`) em pitch, ganho e filtro.
 * - Ducking em dB sem pumping (`duckMusicDb`).
 * - Música adaptativa (baião multi-camada com BPM suavizado e filtro espacial).
 */
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.compressor = null;
    this.masterBus = null;
    this.sfxBus = null;
    this.ambienceDuck = null;
    this.ambienceBus = null;
    // Alias de compatibilidade: aponta para sfxBus (-> masterBus -> compressor)
    this.master = null;
    this.musicBus = null;
    this.musicFilter = null;
    this.musicDuck = null;
    this.noiseBuffer = null;

    this.muted = false;
    this.musicMuted = false;

    // Volumes em decibéis (dB)
    this._masterDb = 0;
    this._sfxDb = -1.5;
    this._musicDb = -11.5;
    this._ambienceDb = -2.5;

    // Prioridade e orçamento de vozes
    this.maxVoices = 16;
    this._activeVoices = [];
    this._criticalUntil = 0;

    // Estado de variação anti-metralhadora
    this._lastVariationByCue = new Map();

    // Estado de ducking sem pumping
    this._duckLevelLinear = 1.0;
    this._duckHoldUntil = 0;
    this._duckReleaseEnd = 0;

    this._lastAnimalAt = 0;
    this._lastDogAt = 0;
    this._lastCowAt = 0;
    this._lastGoatAt = 0;
    this._lastDonkeyAt = 0;
    this._lastCarcaraAt = 0;
    this._lastSnakeAt = 0;
    this._lastScorpionAt = 0;
    this._lastBeeAt = 0;
    this._lastSpiderAt = 0;
    this._lastRattleAt = 0;
    this._lastHoofAt = 0;
    this._lastBirdAt = 0;
    this._lastAsaBrancaAt = 0;
    this._coinComboCount = 0;
    this._lastCoinAt = 0;

    // Sequenciador lookahead + camadas adaptativas do baião
    this._musicPlaying = false;
    this._musicTimerId = null;
    this._musicStep = 0;
    this._nextNoteTime = 0;
    this._musicBpm = 112;
    this._targetMusicBpm = 112;
    this._musicIntensity = 0.25;
    this._musicDanger = 0;
    this._musicWarmBiome = 0;
    this._musicRain = 0;
    this._musicInTunnel = false;
    this._musicInMenu = false;
  }

  unlock() {
    this._ensureContext();
  }

  setMasterVolumeDb(db) {
    this._masterDb = Number.isFinite(db) ? Math.max(MIN_AUDIBLE_DB, Math.min(MAX_VOLUME_DB, db)) : 0;
    this._syncBusGains();
  }

  getMasterVolumeDb() {
    return this._masterDb;
  }

  setSfxVolumeDb(db) {
    this._sfxDb = Number.isFinite(db) ? Math.max(MIN_AUDIBLE_DB, Math.min(MAX_VOLUME_DB, db)) : -1.5;
    this._syncBusGains();
  }

  getSfxVolumeDb() {
    return this._sfxDb;
  }

  setMusicVolumeDb(db) {
    this._musicDb = Number.isFinite(db) ? Math.max(MIN_AUDIBLE_DB, Math.min(MAX_VOLUME_DB, db)) : -9.5;
    this._syncBusGains();
  }

  getMusicVolumeDb() {
    return this._musicDb;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this._syncBusGains();
    if (this.muted) {
      this._pauseMusicScheduler();
    } else if (this._musicPlaying) {
      this._resumeMusicScheduler();
    }
  }

  setMusicMuted(muted) {
    this.musicMuted = Boolean(muted);
    this._syncBusGains();
    if (this.musicMuted) {
      this._pauseMusicScheduler();
    } else if (this._musicPlaying && !this.muted) {
      this._ensureContext();
      this._resumeMusicScheduler();
    }
  }

  _syncBusGains() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const masterGain = this.muted ? 0 : dbToLinear(this._masterDb);
    const sfxGain = this.muted ? 0 : dbToLinear(this._sfxDb);
    const ambGain = this.muted ? 0 : dbToLinear(this._ambienceDb);
    const musicGain = this.muted || this.musicMuted ? 0 : dbToLinear(this._musicDb);

    if (this.masterBus) {
      this.masterBus.gain.setTargetAtTime(masterGain, now, 0.025);
    }
    if (this.sfxBus) {
      this.sfxBus.gain.setTargetAtTime(sfxGain, now, 0.025);
    }
    if (this.ambienceBus) {
      this.ambienceBus.gain.setTargetAtTime(ambGain, now, 0.025);
    }
    if (this.musicBus) {
      this.musicBus.gain.setTargetAtTime(musicGain, now, 0.025);
    }
  }

  _ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-12, this.ctx.currentTime);
      compressor.knee.setValueAtTime(16, this.ctx.currentTime);
      compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
      compressor.attack.setValueAtTime(0.004, this.ctx.currentTime);
      compressor.release.setValueAtTime(0.14, this.ctx.currentTime);
      this.compressor = compressor;

      this.masterBus = this.ctx.createGain();
      this.masterBus.gain.setValueAtTime(this.muted ? 0 : dbToLinear(this._masterDb), this.ctx.currentTime);
      this.masterBus.connect(compressor);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.setValueAtTime(this.muted ? 0 : dbToLinear(this._sfxDb), this.ctx.currentTime);
      this.sfxBus.connect(this.masterBus);
      // Compatibilidade com nós internos que usam `this.master`
      this.master = this.sfxBus;

      this.ambienceDuck = this.ctx.createGain();
      this.ambienceDuck.gain.setValueAtTime(1.0, this.ctx.currentTime);
      this.ambienceDuck.connect(this.sfxBus);

      this.ambienceBus = this.ctx.createGain();
      this.ambienceBus.gain.setValueAtTime(this.muted ? 0 : dbToLinear(this._ambienceDb), this.ctx.currentTime);
      this.ambienceBus.connect(this.ambienceDuck);

      this.musicDuck = this.ctx.createGain();
      this.musicDuck.gain.setValueAtTime(1.0, this.ctx.currentTime);
      this.musicDuck.connect(this.masterBus);

      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.setValueAtTime(4200, this.ctx.currentTime);
      this.musicFilter.Q.setValueAtTime(0.7, this.ctx.currentTime);
      this.musicFilter.connect(this.musicDuck);

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.setValueAtTime(this.muted || this.musicMuted ? 0 : dbToLinear(this._musicDb), this.ctx.currentTime);
      this.musicBus.connect(this.musicFilter);

      compressor.connect(this.ctx.destination);

      this.noiseBuffer = this._buildNoiseBuffer(this.ctx, 0.8);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _vary(cueId, { pitchCents = 65, gainDb = 1.0, filterSpread = 0.10 } = {}) {
    const prev = this._lastVariationByCue.get(cueId);
    let u = Math.random() * 2 - 1;
    if (prev !== undefined) {
      let tries = 0;
      while (Math.abs(u - prev) < 0.35 && tries < 6) {
        u = Math.random() * 2 - 1;
        tries += 1;
      }
      if (Math.abs(u - prev) < 0.35) {
        u = prev >= 0 ? -0.65 : 0.65;
      }
    }
    this._lastVariationByCue.set(cueId, u);
    const v = Math.random() * 2 - 1;
    const w = Math.random() * 2 - 1;
    return {
      u,
      pitchMult: Math.pow(2, (u * pitchCents) / 1200),
      gainMult: dbToLinear(v * gainDb),
      filterMult: 1 + w * filterSpread,
    };
  }

  _pruneExpiredVoices(nowMs) {
    for (let i = this._activeVoices.length - 1; i >= 0; i--) {
      if (this._activeVoices[i].endTime <= nowMs) {
        this._activeVoices.splice(i, 1);
      }
    }
  }

  _acquireVoice(cueId, priority = AUDIO_PRIORITY.NORMAL, durationSec = 0.25, bus = 'sfx') {
    const ctx = this._ensureContext();
    if (!ctx) return null;

    const nowMs = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    this._pruneExpiredVoices(nowMs);

    if (priority === AUDIO_PRIORITY.AMBIENT && nowMs < this._criticalUntil) {
      return null;
    }

    if (this._activeVoices.length >= this.maxVoices) {
      let victimIdx = -1;
      let victimPrio = Infinity;
      let victimStart = Infinity;
      for (let i = 0; i < this._activeVoices.length; i++) {
        const v = this._activeVoices[i];
        if (v.priority < victimPrio || (v.priority === victimPrio && v.startTime < victimStart)) {
          victimIdx = i;
          victimPrio = v.priority;
          victimStart = v.startTime;
        }
      }
      if (victimIdx === -1 || victimPrio > priority || (priority === AUDIO_PRIORITY.AMBIENT && victimPrio === priority)) {
        return null;
      }
      const victim = this._activeVoices.splice(victimIdx, 1)[0];
      if (victim?.gainNode?.gain) {
        try {
          victim.gainNode.gain.cancelScheduledValues(ctx.currentTime);
          victim.gainNode.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.005);
        } catch {
          // Ignora se nó já estiver finalizado
        }
      }
    }

    if (priority === AUDIO_PRIORITY.CRITICAL) {
      const holdMs = Math.max(150, durationSec * 1000);
      this._criticalUntil = Math.max(this._criticalUntil, nowMs + holdMs);
      if (this.ambienceDuck) {
        const t = ctx.currentTime;
        this.ambienceDuck.gain.cancelScheduledValues(t);
        this.ambienceDuck.gain.setTargetAtTime(dbToLinear(-10), t, 0.01);
        this.ambienceDuck.gain.setTargetAtTime(1.0, t + Math.max(0.2, durationSec), 0.12);
      }
    }

    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(1.0, ctx.currentTime);
    const targetBus = bus === 'ambience' ? (this.ambienceBus || this.sfxBus) : this.sfxBus;
    voiceGain.connect(targetBus);

    this._activeVoices.push({
      cueId,
      priority,
      startTime: nowMs,
      endTime: nowMs + Math.max(40, durationSec * 1000),
      gainNode: voiceGain,
    });
    return voiceGain;
  }

  _currentDuckEstimate(now) {
    if (now >= this._duckReleaseEnd) return 1.0;
    if (now <= this._duckHoldUntil) return this._duckLevelLinear;
    const span = Math.max(0.01, this._duckReleaseEnd - this._duckHoldUntil);
    const frac = Math.min(1, (now - this._duckHoldUntil) / span);
    return this._duckLevelLinear + (1.0 - this._duckLevelLinear) * frac;
  }

  duckMusicDb(attenuationDb = -9, holdSec = 0.35, attackSec = 0.018, releaseSec = 0.22) {
    if (!this.ctx || !this.musicDuck || this.muted || this.musicMuted) return;
    const now = this.ctx.currentTime;
    const targetLinear = dbToLinear(Math.min(0, attenuationDb));
    const currentEst = this._currentDuckEstimate(now);

    const newHoldUntil = now + Math.max(0.04, holdSec);
    const effectiveLevel = Math.min(targetLinear, currentEst);
    const effectiveHoldUntil = Math.max(this._duckHoldUntil, newHoldUntil);
    const effectiveReleaseEnd = effectiveHoldUntil + Math.max(0.08, releaseSec);

    this._duckLevelLinear = effectiveLevel;
    this._duckHoldUntil = effectiveHoldUntil;
    this._duckReleaseEnd = effectiveReleaseEnd;

    this.musicDuck.gain.cancelScheduledValues(now);
    this.musicDuck.gain.setTargetAtTime(effectiveLevel, now, Math.max(0.004, attackSec / 3));
    this.musicDuck.gain.setTargetAtTime(1.0, effectiveHoldUntil, Math.max(0.02, releaseSec / 3));
  }

  duckMusic(duration = 0.45, level = 0.32) {
    this.duckMusicDb(linearToDb(Math.max(0.001, level)), duration);
  }

  _applyMusicFilter() {
    if (!this.ctx || !this.musicFilter) return;
    let cutoff = 4200 + this._musicIntensity * 1800;
    if (this._musicInMenu) cutoff = 1850;
    if (this._musicRain > 0.1) cutoff = Math.min(cutoff, 2800 - this._musicRain * 900);
    if (this._musicInTunnel) cutoff = Math.min(cutoff, 1450);
    cutoff = Math.max(950, Math.min(6500, cutoff));
    this.musicFilter.frequency.setTargetAtTime(cutoff, this.ctx.currentTime, 0.08);
    this._lastMusicCutoff = cutoff;
  }

  setMusicState({
    speed = 16,
    isTurbo = false,
    danger = 0,
    biome = 'classic',
    rain = 0,
    inTunnel = false,
    inMenu = false,
  } = {}) {
    const speedNorm = Math.max(0, Math.min(1, (speed - 16) / 18));
    this._musicInMenu = Boolean(inMenu);
    this._musicDanger = Math.max(0, Math.min(1, Number(danger) || 0));
    this._musicWarmBiome = biome === 'sertao_brabo' ? 1 : 0;
    this._musicRain = Math.max(0, Math.min(1, Number(rain) || 0));
    this._musicInTunnel = Boolean(inTunnel);
    this._musicIntensity = this._musicInMenu
      ? 0.2
      : Math.max(0, Math.min(1, speedNorm * 0.65 + (isTurbo ? 0.35 : 0)));
    this._targetMusicBpm = this._musicInMenu
      ? 104
      : 112 + speedNorm * 20 + (isTurbo ? 8 : 0) + (this._musicDanger > 0.4 ? 3 : 0);
    this._applyMusicFilter();
  }

  setMusicTempo(worldSpeed = 16, isTurbo = false) {
    this.setMusicState({
      speed: worldSpeed,
      isTurbo,
      danger: this._musicDanger,
      biome: this._musicWarmBiome ? 'sertao_brabo' : 'classic',
      rain: this._musicRain,
      inTunnel: this._musicInTunnel,
      inMenu: this._musicInMenu,
    });
  }

  startMusic() {
    this._musicPlaying = true;
    this._musicStep = 0;
    if (this.muted || this.musicMuted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    this._resumeMusicScheduler();
  }

  stopMusic() {
    this._musicPlaying = false;
    this._pauseMusicScheduler();
  }

  _pauseMusicScheduler() {
    if (this._musicTimerId !== null) {
      clearInterval(this._musicTimerId);
      this._musicTimerId = null;
    }
  }

  _resumeMusicScheduler() {
    if (this._musicTimerId !== null || !this.ctx) return;
    this._nextNoteTime = this.ctx.currentTime + 0.06;
    this._musicTimerId = setInterval(() => this._scheduleMusicChunk(), 50);
  }

  _scheduleMusicChunk() {
    if (!this._musicPlaying || this.muted || this.musicMuted || !this.ctx || !this.musicBus) return;
    if (this.ctx.state !== 'running') {
      this._nextNoteTime = this.ctx.currentTime + 0.06;
      return;
    }
    const lookahead = 0.15;
    if (this._nextNoteTime < this.ctx.currentTime - 0.25) {
      this._nextNoteTime = this.ctx.currentTime + 0.04;
    }
    while (this._nextNoteTime < this.ctx.currentTime + lookahead) {
      this._musicBpm += (this._targetMusicBpm - this._musicBpm) * 0.25;
      this._playBaiaoStep(this._musicStep, this._nextNoteTime);
      const stepDur = 60 / this._musicBpm / 4; // semicolcheia
      this._nextNoteTime += stepDur;
      this._musicStep = (this._musicStep + 1) % BAIAO_MELODY.length;
    }
  }

  _playBaiaoStep(step, t) {
    const stepInBar = step % 16;
    const intensity = this._musicIntensity;
    const barIdx = Math.floor(step / 16);

    // 1. Camada base: Zabumba (bumbo sincopado característico do baião + repique em alta intensidade)
    const isHighRepique = !this._musicInMenu && intensity >= 0.6 && stepInBar === 15 && barIdx % 2 === 1;
    if (stepInBar === 0 || stepInBar === 3 || stepInBar === 6 || stepInBar === 11 || stepInBar === 14 || isHighRepique) {
      const strong = stepInBar === 0 || stepInBar === 6;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(strong ? 118 : isHighRepique ? 108 : 98, t);
      osc.frequency.exponentialRampToValueAtTime(48, t + 0.13);
      const zVol = (strong ? 0.34 : isHighRepique ? 0.24 : 0.20) * (0.85 + this._musicDanger * 0.22);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(zVol, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(gain);
      gain.connect(this.musicBus);
      osc.start(t);
      osc.stop(t + 0.18);
    }
    if (!this._musicInMenu && (stepInBar === 4 || stepInBar === 12) && this.noiseBuffer) {
      // Bacalhau (baqueta seca)
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(980 + this._musicWarmBiome * -120, t);
      bp.Q.setValueAtTime(2.5, t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.08 + intensity * 0.055, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
      src.connect(bp);
      bp.connect(gain);
      gain.connect(this.musicBus);
      src.start(t);
      src.stop(t + 0.065);
    }

    // 2. Camada percussiva: Triângulo nordestino (mais presente conforme a intensidade)
    if (!this._musicInMenu && stepInBar % 2 === 0) {
      const open = stepInBar % 4 === 2;
      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      const hp = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      oscA.type = 'triangle';
      oscB.type = 'sine';
      oscA.frequency.setValueAtTime(3780, t);
      oscB.frequency.setValueAtTime(5420, t);

      hp.type = 'highpass';
      hp.frequency.setValueAtTime(3200, t);

      const dur = open ? 0.11 : 0.04;
      const triScale = 0.65 + intensity * 0.55;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime((open ? 0.052 : 0.026) * triScale, t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      oscA.connect(hp);
      oscB.connect(hp);
      hp.connect(gain);
      gain.connect(this.musicBus);
      oscA.start(t);
      oscB.start(t);
      oscA.stop(t + dur + 0.01);
      oscB.stop(t + dur + 0.01);
    }

    // 3. Baixo da sanfona (acentuado quando há perigo próximo)
    const bassFreq = BAIAO_BASS[step];
    if (bassFreq > 0) {
      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(bassFreq * 2, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420 + this._musicDanger * 160, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.15 + this._musicDanger * 0.04, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.musicBus);
      osc.start(t);
      osc.stop(t + 0.24);
    }

    // 4. Melodia suave de sanfona + harmonia festiva em alta intensidade (Turbo/Carroça/Dendê)
    const melFreq = BAIAO_MELODY[step];
    if (melFreq > 0) {
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc1.type = 'triangle';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(melFreq, t);
      osc2.frequency.setValueAtTime(melFreq * (1.0025 + this._musicWarmBiome * 0.0008), t);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(860 + intensity * 320 - this._musicWarmBiome * 100, t);
      lp.Q.setValueAtTime(0.65, t);

      const dur = 0.21;
      const melVol = this._musicInMenu ? 0.05 : 0.068 + intensity * 0.022;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(melVol, t + 0.024);
      gain.gain.setValueAtTime(melVol * 0.82, t + dur * 0.65);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc1.connect(lp);
      osc2.connect(lp);
      lp.connect(gain);
      gain.connect(this.musicBus);
      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + dur + 0.02);
      osc2.stop(t + dur + 0.02);

      // Camada harmônica extra de terça acima nos momentos de alta intensidade
      if (!this._musicInMenu && intensity >= 0.55) {
        const harmOsc = this.ctx.createOscillator();
        const harmGain = this.ctx.createGain();
        harmOsc.type = 'triangle';
        harmOsc.frequency.setValueAtTime(melFreq * 1.25, t);
        const harmVol = Math.min(0.045, (intensity - 0.45) * 0.075);
        harmGain.gain.setValueAtTime(0.0001, t);
        harmGain.gain.linearRampToValueAtTime(harmVol, t + 0.02);
        harmGain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        harmOsc.connect(lp);
        harmOsc.connect(harmGain);
        harmGain.connect(this.musicBus);
        harmOsc.start(t);
        harmOsc.stop(t + dur + 0.02);
      }
    }
  }

  _buildNoiseBuffer(ctx, seconds) {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  _playNoise({ startOffset = 0, duration = 0.2, filterType = 'bandpass', freqStart = 900, freqEnd = 400, q = 1.2, volume = 0.12, destination = null }) {
    const ctx = this._ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const t = ctx.currentTime + startOffset;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, t);
    filter.frequency.setValueAtTime(Math.max(40, freqStart), t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + Math.min(0.02, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(destination || this.sfxBus || this.master);
    src.start(t);
    src.stop(t + duration + 0.02);
  }

  playCoin(tier = 'gold') {
    const voiceOut = this._acquireVoice('coin', AUDIO_PRIORITY.NORMAL, 0.42, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;

    const now = performance.now();
    if (now - this._lastCoinAt < 850) {
      this._coinComboCount = Math.min(6, this._coinComboCount + 1);
    } else {
      this._coinComboCount = 0;
    }
    this._lastCoinAt = now;

    const v = this._vary('coin', { pitchCents: 16, gainDb: 0.6, filterSpread: 0.05 });
    const pitchScale = (1 + this._coinComboCount * 0.032) * v.pitchMult;
    const t = ctx.currentTime;

    // Clássico "blim-plim!" metálico brilhante + 3ª nota cristalina para moedas coloridas (safira/esmeralda/ametista/rubi)
    const notes = [
      { freq: 987.77 * pitchScale, offset: 0.0, dur: 0.085, vol: 0.14 * v.gainMult },
      { freq: 1318.51 * pitchScale, offset: 0.055, dur: 0.24, vol: 0.16 * v.gainMult },
    ];
    if (tier === 'blue') {
      notes.push({ freq: 1567.98 * pitchScale, offset: 0.105, dur: 0.26, vol: 0.14 * v.gainMult });
    } else if (tier === 'green') {
      notes.push({ freq: 1760.0 * pitchScale, offset: 0.105, dur: 0.28, vol: 0.15 * v.gainMult });
    } else if (tier === 'purple') {
      notes.push({ freq: 1975.53 * pitchScale, offset: 0.105, dur: 0.30, vol: 0.16 * v.gainMult });
    } else if (tier === 'red') {
      notes.push({ freq: 2093.0 * pitchScale, offset: 0.10, dur: 0.34, vol: 0.17 * v.gainMult });
      notes.push({ freq: 2637.02 * pitchScale, offset: 0.16, dur: 0.30, vol: 0.13 * v.gainMult });
    }

    for (const n of notes) {
      const start = t + n.offset;
      const oscMain = ctx.createOscillator();
      const oscHarm = ctx.createOscillator();
      const gain = ctx.createGain();
      const harmGain = ctx.createGain();

      oscMain.type = 'triangle';
      oscMain.frequency.setValueAtTime(n.freq, start);

      oscHarm.type = 'sine';
      oscHarm.frequency.setValueAtTime(n.freq * 2.0, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(n.vol, start + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + n.dur);

      harmGain.gain.setValueAtTime(0.0001, start);
      harmGain.gain.linearRampToValueAtTime(n.vol * 0.35, start + 0.004);
      harmGain.gain.exponentialRampToValueAtTime(0.0001, start + n.dur * 0.65);

      oscMain.connect(gain);
      oscHarm.connect(harmGain);
      gain.connect(voiceOut);
      harmGain.connect(voiceOut);

      oscMain.start(start);
      oscHarm.start(start);
      oscMain.stop(start + n.dur + 0.02);
      oscHarm.stop(start + n.dur + 0.02);
    }
  }

  playJump() {
    const voiceOut = this._acquireVoice('jump', AUDIO_PRIORITY.NORMAL, 0.22, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;
    const v = this._vary('jump', { pitchCents: 65, gainDb: 1.0, filterSpread: 0.10 });
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210 * v.pitchMult, t);
    osc.frequency.exponentialRampToValueAtTime(510 * v.pitchMult, t + 0.13);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.13 * v.gainMult, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(gain);
    gain.connect(voiceOut);
    osc.start(t);
    osc.stop(t + 0.18);

    this._playNoise({
      duration: 0.10,
      filterType: 'highpass',
      freqStart: 1200 * v.filterMult,
      freqEnd: 2400 * v.filterMult,
      volume: 0.035 * v.gainMult,
      destination: voiceOut,
    });
  }

  playLand(impactStrength = 1.0) {
    const voiceOut = this._acquireVoice('land', AUDIO_PRIORITY.NORMAL, 0.14, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;
    const k = Math.max(0.6, Math.min(1.35, Number(impactStrength) || 1.0));
    const v = this._vary('land', { pitchCents: 80, gainDb: 1.2, filterSpread: 0.12 });
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime((115 + (k - 1) * 18) * v.pitchMult, t);
    osc.frequency.exponentialRampToValueAtTime(48 * v.pitchMult, t + 0.07);
    gain.gain.setValueAtTime(0.10 * k * v.gainMult, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    osc.connect(gain);
    gain.connect(voiceOut);
    osc.start(t);
    osc.stop(t + 0.09);

    this._playNoise({
      duration: 0.08,
      filterType: 'bandpass',
      freqStart: 520 * v.filterMult,
      freqEnd: 240 * v.filterMult,
      volume: 0.06 * k * v.gainMult,
      destination: voiceOut,
    });
  }

  playSlide() {
    const voiceOut = this._acquireVoice('slide', AUDIO_PRIORITY.NORMAL, 0.36, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;
    const v = this._vary('slide', { pitchCents: 75, gainDb: 1.0, filterSpread: 0.12 });
    const t = ctx.currentTime;

    // Derrapagem realista na terra batida + vulto do vento
    this._playNoise({
      duration: 0.34,
      filterType: 'bandpass',
      freqStart: 1350 * v.filterMult,
      freqEnd: 340 * v.filterMult,
      q: 0.9,
      volume: 0.16 * v.gainMult,
      destination: voiceOut,
    });

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(290 * v.pitchMult, t);
    osc.frequency.exponentialRampToValueAtTime(95 * v.pitchMult, t + 0.22);
    gain.gain.setValueAtTime(0.09 * v.gainMult, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    osc.connect(gain);
    gain.connect(voiceOut);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  playNearMiss() {
    const voiceOut = this._acquireVoice('near_miss', AUDIO_PRIORITY.HIGH, 0.26, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;
    const v = this._vary('near_miss', { pitchCents: 55, gainDb: 0.9, filterSpread: 0.10 });
    this._playNoise({
      duration: 0.18,
      filterType: 'bandpass',
      freqStart: 550 * v.filterMult,
      freqEnd: 2100 * v.filterMult,
      q: 1.5,
      volume: 0.10 * v.gainMult,
      destination: voiceOut,
    });

    // Chime curto de recompensa (+5 moedas)
    const t = ctx.currentTime + 0.03;
    [880, 1174.66].forEach((freq, i) => {
      const s = t + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * v.pitchMult, s);
      gain.gain.setValueAtTime(0.0001, s);
      gain.gain.linearRampToValueAtTime(0.09 * v.gainMult, s + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, s + 0.12);
      osc.connect(gain);
      gain.connect(voiceOut);
      osc.start(s);
      osc.stop(s + 0.14);
    });
  }

  playPowerup(type = 'shield') {
    if (type === 'milk') return this.playMilkDrink();
    if (type === 'mount') return this.playMountRide();
    if (type === 'cart') return this.playCartLegendary();
    if (type === 'dende') return this.playDendeRare();
    if (type === 'fruit') return this.playFruitEat();
    if (type === 'water') return this.playWaterDrink();
    if (type === 'doubleJump') return this.playRocketBoost(true);

    const voiceOut = this._acquireVoice(`powerup_${type}`, AUDIO_PRIORITY.HIGH, 0.48, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;
    this.duckMusicDb(-7.5, 0.40);
    const t = ctx.currentTime;
    const chords = {
      shield: [587.33, 739.99, 880.00, 1174.66],
      magnet: [523.25, 659.25, 783.99, 1046.50],
      turbo: [659.25, 880.00, 1174.66, 1479.98],
    };
    const seq = chords[type] || chords.shield;
    seq.forEach((freq, i) => {
      const s = t + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, s);
      gain.gain.setValueAtTime(0.0001, s);
      gain.gain.linearRampToValueAtTime(0.14, s + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, s + 0.22);
      osc.connect(gain);
      gain.connect(voiceOut);
      osc.start(s);
      osc.stop(s + 0.24);
    });
  }

  playMilkDrink() {
    const voiceOut = this._acquireVoice('milk', AUDIO_PRIORITY.HIGH, 0.56, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;
    this.duckMusicDb(-7.5, 0.42);
    const t = ctx.currentTime;
    // Dois goles refrescantes seguidos de acorde firme de força
    [0, 0.095].forEach((off) => {
      const s = t + off;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, s);
      osc.frequency.exponentialRampToValueAtTime(620, s + 0.075);
      gain.gain.setValueAtTime(0.0001, s);
      gain.gain.linearRampToValueAtTime(0.14, s + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, s + 0.085);
      osc.connect(gain);
      gain.connect(voiceOut);
      osc.start(s);
      osc.stop(s + 0.095);
    });
    [293.66, 440.00, 587.33].forEach((freq, i) => {
      const s = t + 0.19 + i * 0.035;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, s);
      gain.gain.setValueAtTime(0.0001, s);
      gain.gain.linearRampToValueAtTime(0.13, s + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, s + 0.28);
      osc.connect(gain);
      gain.connect(voiceOut);
      osc.start(s);
      osc.stop(s + 0.30);
    });
  }

  playMountRide() {
    const voiceOut = this._acquireVoice('mount', AUDIO_PRIORITY.HIGH, 0.46, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;
    this.duckMusicDb(-7.5, 0.45);
    const t = ctx.currentTime;
    // Relincho alegre de cavalinho/jumentinho + 3 batidas rápidas de casco
    const osc = ctx.createOscillator();
    const vib = ctx.createOscillator();
    const vibG = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.linearRampToValueAtTime(760, t + 0.11);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.34);
    vib.frequency.setValueAtTime(22, t);
    vibG.gain.setValueAtTime(24, t);
    vib.connect(vibG);
    vibG.connect(osc.frequency);
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(2.0, t);
    filter.frequency.setValueAtTime(1150, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.13, t + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(voiceOut);
    osc.start(t);
    vib.start(t);
    osc.stop(t + 0.38);
    vib.stop(t + 0.38);

    [0.14, 0.24, 0.33].forEach((off) => {
      this._playNoise({ startOffset: off, duration: 0.045, filterType: 'bandpass', freqStart: 780, freqEnd: 320, q: 2.2, volume: 0.11, destination: voiceOut });
    });
  }

  playFruitEat() {
    const voiceOut = this._acquireVoice('fruit', AUDIO_PRIORITY.NORMAL, 0.28, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;
    const v = this._vary('fruit', { pitchCents: 45, gainDb: 0.8 });
    const t = ctx.currentTime;
    // Mordida crocante + 2 notas doces
    this._playNoise({ duration: 0.06, filterType: 'highpass', freqStart: 1600 * v.filterMult, freqEnd: 900 * v.filterMult, q: 1.0, volume: 0.09 * v.gainMult, destination: voiceOut });
    [783.99, 1046.50].forEach((freq, i) => {
      const s = t + 0.04 + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * v.pitchMult, s);
      gain.gain.setValueAtTime(0.0001, s);
      gain.gain.linearRampToValueAtTime(0.12 * v.gainMult, s + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, s + 0.16);
      osc.connect(gain);
      gain.connect(voiceOut);
      osc.start(s);
      osc.stop(s + 0.18);
    });
  }

  playWaterDrink() {
    const voiceOut = this._acquireVoice('water', AUDIO_PRIORITY.HIGH, 0.50, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;
    this.duckMusicDb(-7.5, 0.45);
    const t = ctx.currentTime;
    // Bolhas cristalinas ascendentes + acorde refrescante 2× Energia
    [420, 560, 740, 1110, 1480].forEach((freq, i) => {
      const s = t + i * 0.048;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i < 3 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq * 0.9, s);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, s + 0.09);
      gain.gain.setValueAtTime(0.0001, s);
      gain.gain.linearRampToValueAtTime(0.12, s + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, s + 0.22);
      osc.connect(gain);
      gain.connect(voiceOut);
      osc.start(s);
      osc.stop(s + 0.24);
    });
  }

  playRocketBoost(isPickup = false) {
    const prio = isPickup ? AUDIO_PRIORITY.HIGH : AUDIO_PRIORITY.NORMAL;
    const voiceOut = this._acquireVoice('rocket', prio, 0.28, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;
    const v = this._vary('rocket', { pitchCents: 45, gainDb: 0.9 });
    const t = ctx.currentTime;
    // Propulsão limpa de foguete + brilho agudo
    this._playNoise({
      duration: isPickup ? 0.22 : 0.16,
      filterType: 'bandpass',
      freqStart: 420 * v.filterMult,
      freqEnd: 2400 * v.filterMult,
      q: 1.4,
      volume: (isPickup ? 0.11 : 0.13) * v.gainMult,
      destination: voiceOut,
    });
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime((isPickup ? 320 : 410) * v.pitchMult, t);
    osc.frequency.exponentialRampToValueAtTime((isPickup ? 980 : 1240) * v.pitchMult, t + 0.18);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.09 * v.gainMult, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.20);
    osc.connect(gain);
    gain.connect(voiceOut);
    osc.start(t);
    osc.stop(t + 0.22);
  }

  playCartLegendary() {
    const voiceOut = this._acquireVoice('cart_legendary', AUDIO_PRIORITY.CRITICAL, 0.78, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;
    // Relincho do cavalinho + fanfarra épica nordestina + estalo de madeira das rodas
    this.playMountRide();
    this.duckMusicDb(-11, 0.55);
    const t = ctx.currentTime;
    [392.0, 493.88, 587.33, 783.99, 987.77].forEach((freq, i) => {
      const s = t + 0.08 + i * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i >= 3 ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, s);
      gain.gain.setValueAtTime(0.0001, s);
      gain.gain.linearRampToValueAtTime(i >= 3 ? 0.14 : 0.09, s + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, s + 0.36);
      osc.connect(gain);
      gain.connect(voiceOut);
      osc.start(s);
      osc.stop(s + 0.38);
    });
  }

  playCartSmash() {
    const voiceOut = this._acquireVoice('cart_smash', AUDIO_PRIORITY.HIGH, 0.24, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;
    const v = this._vary('cart_smash', { pitchCents: 75, gainDb: 1.0, filterSpread: 0.12 });
    this.duckMusicDb(-5.5, 0.22);
    const t = ctx.currentTime;
    // Impacto pesado de madeira/pedra quebrando ao passar com a carroça
    this._playNoise({
      duration: 0.18,
      filterType: 'bandpass',
      freqStart: 640 * v.filterMult,
      freqEnd: 160 * v.filterMult,
      q: 1.1,
      volume: 0.19 * v.gainMult,
      destination: voiceOut,
    });
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165 * v.pitchMult, t);
    osc.frequency.exponentialRampToValueAtTime(48 * v.pitchMult, t + 0.16);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.22 * v.gainMult, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(gain);
    gain.connect(voiceOut);
    osc.start(t);
    osc.stop(t + 0.20);
  }

  playDendeRare() {
    const voiceOut = this._acquireVoice('dende_rare', AUDIO_PRIORITY.CRITICAL, 0.68, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;
    this.duckMusicDb(-11, 0.55);
    const t = ctx.currentTime;
    // Fanfarra épica brilhante em Ré Mixolídio para o item RARO Azeite de Dendê!
    const notes = [587.33, 739.99, 880.00, 1046.50, 1174.66, 1479.98];
    notes.forEach((freq, i) => {
      const s = t + i * 0.055;
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const gain = ctx.createGain();
      oscA.type = 'triangle';
      oscB.type = 'sine';
      oscA.frequency.setValueAtTime(freq, s);
      oscB.frequency.setValueAtTime(freq * 1.5, s);
      gain.gain.setValueAtTime(0.0001, s);
      gain.gain.linearRampToValueAtTime(0.13, s + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, s + 0.34);
      oscA.connect(gain);
      oscB.connect(gain);
      gain.connect(voiceOut);
      oscA.start(s);
      oscB.start(s);
      oscA.stop(s + 0.36);
      oscB.stop(s + 0.36);
    });
  }

  playObstacleSmash() {
    const voiceOut = this._acquireVoice('obstacle_smash', AUDIO_PRIORITY.HIGH, 0.24, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;
    const v = this._vary('obstacle_smash', { pitchCents: 70, gainDb: 1.0, filterSpread: 0.12 });
    this.duckMusicDb(-5.5, 0.22);
    const t = ctx.currentTime;
    // Impacto pesado + arremesso vitorioso da barreira quebrada no peito!
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195 * v.pitchMult, t);
    osc.frequency.exponentialRampToValueAtTime(58 * v.pitchMult, t + 0.17);
    gain.gain.setValueAtTime(0.22 * v.gainMult, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
    osc.connect(gain);
    gain.connect(voiceOut);
    osc.start(t);
    osc.stop(t + 0.21);

    this._playNoise({ duration: 0.14, filterType: 'bandpass', freqStart: 1300 * v.filterMult, freqEnd: 380 * v.filterMult, q: 1.1, volume: 0.15 * v.gainMult, destination: voiceOut });
  }

  playLevelUp() {
    const voiceOut = this._acquireVoice('level_up', AUDIO_PRIORITY.CRITICAL, 0.62, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;
    this.duckMusicDb(-10, 0.55);
    const t = ctx.currentTime;
    [587.33, 739.99, 880.00, 1174.66].forEach((freq, i) => {
      const s = t + i * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, s);
      gain.gain.setValueAtTime(0.0001, s);
      gain.gain.linearRampToValueAtTime(0.15, s + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, s + 0.28);
      osc.connect(gain);
      gain.connect(voiceOut);
      osc.start(s);
      osc.stop(s + 0.30);
    });
  }

  playShieldBreak() {
    const voiceOut = this._acquireVoice('shield_break', AUDIO_PRIORITY.CRITICAL, 0.45, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;
    this.duckMusicDb(-11, 0.55);
    const t = ctx.currentTime;

    // Estouro protetor com queda de pitch + brilho metálico
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.26);
    gain.gain.setValueAtTime(0.20, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    osc.connect(gain);
    gain.connect(voiceOut);
    osc.start(t);
    osc.stop(t + 0.30);

    this._playNoise({ duration: 0.24, filterType: 'bandpass', freqStart: 1800, freqEnd: 420, q: 1.0, volume: 0.14, destination: voiceOut });
  }

  playMilestone() {
    const voiceOut = this._acquireVoice('milestone', AUDIO_PRIORITY.HIGH, 0.40, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;
    this.duckMusicDb(-7.5, 0.40);
    const t = ctx.currentTime;
    // Som de sino/chocalho firme indicando aumento de ritmo a cada 500m
    [659.25, 987.77].forEach((freq, i) => {
      const start = t + i * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
      osc.connect(gain);
      gain.connect(voiceOut);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }

  playHit() {
    const voiceOut = this._acquireVoice('hit', AUDIO_PRIORITY.CRITICAL, 0.55, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;
    this.duckMusicDb(-14, 0.65);
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.28);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, t);
    filter.frequency.exponentialRampToValueAtTime(120, t + 0.28);

    gain.gain.setValueAtTime(0.20, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.30);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(voiceOut);
    osc.start(t);
    osc.stop(t + 0.32);

    this._playNoise({ duration: 0.22, filterType: 'lowpass', freqStart: 780, freqEnd: 180, volume: 0.14, destination: voiceOut });
  }

  playAnimalCollision(obsType) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    if (obsType === 'cow') {
      // Vaca berra forte e grave assustada com o impacto e balança o chocalho!
      this.playCowMoo(true, true);
      return;
    }

    if (obsType === 'donkey' || obsType === 'jumento_branco') {
      // Burro / Jumento Branco solta zurro "I-ÓÓ!" bem alto e rasgado no choque
      this.playDonkeyBray(true, true);
      return;
    }

    if (obsType === 'goat') {
      // Bode solta berrado gaguejado agudo e bem alto ao levar trombada
      this.playGoatBleat(true, true);
      return;
    }

    if (obsType === 'jararaca') {
      this.playSnakeBite();
      return;
    }

    if (obsType === 'escorpiao') {
      this.playScorpionClick(true, true);
      return;
    }

    if (obsType === 'cascavel') {
      this.playRattlesnake(true, true);
      return;
    }

    if (obsType === 'carcara_swoop') {
      const voiceOut = this._acquireVoice('carcara_hit', AUDIO_PRIORITY.HIGH, 0.28, 'sfx');
      if (!voiceOut) return;
      const v = this._vary('carcara_hit', { pitchCents: 65, gainDb: 1.0, filterSpread: 0.10 });
      // Carcará solta pio agudo de ataque com bater forte de asas
      this._playNoise({ duration: 0.22, filterType: 'bandpass', freqStart: 950 * v.filterMult, freqEnd: 420 * v.filterMult, q: 1.2, volume: 0.16 * v.gainMult, destination: voiceOut });
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1920 * v.pitchMult, t);
      osc.frequency.exponentialRampToValueAtTime(1020 * v.pitchMult, t + 0.22);
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(2.8, t);
      filter.frequency.setValueAtTime(1600 * v.filterMult, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.15 * v.gainMult, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(voiceOut);
      osc.start(t);
      osc.stop(t + 0.25);
    }
  }

  playCowBell() {
    const voiceOut = this._acquireVoice('cow_bell', AUDIO_PRIORITY.AMBIENT, 0.32, 'ambience');
    if (!voiceOut) return;
    const ctx = this.ctx;
    const v = this._vary('cow_bell', { pitchCents: 40, gainDb: 0.8 });
    const t = ctx.currentTime;
    // Chocalho rústico de ferro/latão pendurado no pescoço da vaca
    [680, 1020].forEach((freq, i) => {
      const start = t + i * 0.08;
      const osc = ctx.createOscillator();
      const oscMod = ctx.createOscillator();
      const modGain = ctx.createGain();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq * v.pitchMult, start);
      oscMod.frequency.setValueAtTime(freq * 1.41 * v.pitchMult, start);
      modGain.gain.setValueAtTime(140, start);
      oscMod.connect(modGain);
      modGain.connect(osc.frequency);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.16 * v.gainMult, start + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);

      osc.connect(gain);
      gain.connect(voiceOut);
      osc.start(start);
      oscMod.start(start);
      osc.stop(start + 0.23);
      oscMod.stop(start + 0.23);
    });
  }

  playCowMoo(startled = false, force = false) {
    const now = performance.now();
    const cooldown = startled ? 650 : 1200;
    if (!force && now - this._lastCowAt < cooldown) return;
    const prio = startled ? AUDIO_PRIORITY.HIGH : AUDIO_PRIORITY.AMBIENT;
    const voiceOut = this._acquireVoice('cow_moo', prio, startled ? 0.90 : 1.10, startled ? 'sfx' : 'ambience');
    if (!voiceOut) return;
    const ctx = this.ctx;
    this._lastCowAt = now;
    if (startled) {
      this.duckMusicDb(-3.5, 0.35);
      this.playCowBell();
    }

    // MUGIDO GRAVE, LONGO E PROFUNDO ("MUUUUUUUU!") com corpo sub-grave + formante de peito aberto
    const t = ctx.currentTime;
    const dur = startled ? 0.85 : 1.05;
    const peakVol = startled ? 0.44 : 0.36;
    const baseF = startled ? 104 : 88;

    const mainOsc = ctx.createOscillator();
    mainOsc.type = 'sawtooth';
    mainOsc.frequency.setValueAtTime(baseF * 0.90, t);
    mainOsc.frequency.linearRampToValueAtTime(baseF * 1.32, t + 0.22);
    mainOsc.frequency.setValueAtTime(baseF * 1.24, t + dur * 0.58);
    mainOsc.frequency.exponentialRampToValueAtTime(baseF * 0.78, t + dur);

    // Sub-grave quente dando peso de vaca grande (bem diferente do bode agudo e do burro alternado!)
    const subOsc = ctx.createOscillator();
    subOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(baseF * 0.45, t);
    subOsc.frequency.linearRampToValueAtTime(baseF * 0.66, t + 0.22);
    subOsc.frequency.exponentialRampToValueAtTime(baseF * 0.39, t + dur);

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(340, t);
    lowpass.frequency.linearRampToValueAtTime(640, t + 0.26);
    lowpass.frequency.exponentialRampToValueAtTime(260, t + dur);
    lowpass.Q.setValueAtTime(1.8, t);

    const chestFormant = ctx.createBiquadFilter();
    chestFormant.type = 'bandpass';
    chestFormant.Q.setValueAtTime(1.9, t);
    chestFormant.frequency.setValueAtTime(260, t);
    chestFormant.frequency.linearRampToValueAtTime(490, t + 0.26);
    chestFormant.frequency.linearRampToValueAtTime(240, t + dur);

    const mainGain = ctx.createGain();
    mainGain.gain.setValueAtTime(0.0001, t);
    mainGain.gain.linearRampToValueAtTime(peakVol, t + 0.14);
    mainGain.gain.setValueAtTime(peakVol * 0.90, t + dur * 0.60);
    mainGain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.0001, t);
    subGain.gain.linearRampToValueAtTime(peakVol * 0.62, t + 0.12);
    subGain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    mainOsc.connect(lowpass);
    lowpass.connect(mainGain);
    mainOsc.connect(chestFormant);
    chestFormant.connect(mainGain);
    subOsc.connect(subGain);
    mainGain.connect(voiceOut);
    subGain.connect(voiceOut);

    mainOsc.start(t);
    subOsc.start(t);
    mainOsc.stop(t + dur + 0.04);
    subOsc.stop(t + dur + 0.04);
  }

  playGoatBleat(startled = false, force = false) {
    const now = performance.now();
    const cooldown = startled ? 600 : 1100;
    if (!force && now - this._lastGoatAt < cooldown) return;
    const prio = startled ? AUDIO_PRIORITY.HIGH : AUDIO_PRIORITY.AMBIENT;
    const voiceOut = this._acquireVoice('goat_bleat', prio, startled ? 0.55 : 0.65, startled ? 'sfx' : 'ambience');
    if (!voiceOut) return;
    const ctx = this.ctx;
    this._lastGoatAt = now;
    if (startled) {
      this.duckMusicDb(-5.0, 0.35);
    }

    // BERRADO NASAL E GAGUEJADO DO BODE ("MÉ-É-É-É!") com pulso rápido de amplitude (staccato!)
    const t = ctx.currentTime;
    const dur = startled ? 0.48 : 0.58;
    const peakVol = startled ? 0.40 : 0.34;
    const baseF = startled ? 420 : 355;

    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.setValueAtTime(baseF, t);
    oscA.frequency.linearRampToValueAtTime(baseF * 1.15, t + 0.08);
    oscA.frequency.exponentialRampToValueAtTime(baseF * 0.86, t + dur);

    const oscB = ctx.createOscillator();
    oscB.type = 'square';
    oscB.frequency.setValueAtTime(baseF * 1.008, t);
    oscB.frequency.linearRampToValueAtTime(baseF * 1.16, t + 0.08);
    oscB.frequency.exponentialRampToValueAtTime(baseF * 0.865, t + dur);

    // Tremor vocal característico de bode (corta o volume rápido em "é-é-é-é"!)
    const tremolo = ctx.createOscillator();
    const tremGain = ctx.createGain();
    const gate = ctx.createGain();
    tremolo.type = 'triangle';
    tremolo.frequency.setValueAtTime(startled ? 19 : 14.5, t);
    tremGain.gain.setValueAtTime(0.48, t);
    gate.gain.setValueAtTime(0.55, t);
    tremolo.connect(tremGain);
    tremGain.connect(gate.gain);

    // Duplo formante nasal agudo ("ÉÉÉ")
    const nasalLow = ctx.createBiquadFilter();
    nasalLow.type = 'bandpass';
    nasalLow.Q.setValueAtTime(3.2, t);
    nasalLow.frequency.setValueAtTime(startled ? 1280 : 1120, t);

    const nasalHi = ctx.createBiquadFilter();
    nasalHi.type = 'bandpass';
    nasalHi.Q.setValueAtTime(3.8, t);
    nasalHi.frequency.setValueAtTime(startled ? 2550 : 2250, t);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peakVol, t + 0.02);
    env.gain.setValueAtTime(peakVol * 0.90, t + dur * 0.72);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const mix = ctx.createGain();
    mix.gain.setValueAtTime(0.75, t);
    oscA.connect(nasalLow);
    oscB.connect(nasalHi);
    nasalLow.connect(mix);
    nasalHi.connect(mix);
    mix.connect(gate);
    gate.connect(env);
    env.connect(voiceOut);

    oscA.start(t);
    oscB.start(t);
    tremolo.start(t);
    oscA.stop(t + dur + 0.03);
    oscB.stop(t + dur + 0.03);
    tremolo.stop(t + dur + 0.03);
  }

  playBirdFlush() {
    const now = performance.now();
    if (now - this._lastBirdAt < 1200) return;
    const voiceOut = this._acquireVoice('bird_flush', AUDIO_PRIORITY.AMBIENT, 0.38, 'ambience');
    if (!voiceOut) return;
    this._lastBirdAt = now;

    // Bater rápido de asas de pombas asa-branca levantando voo na beira da pista
    for (let i = 0; i < 4; i++) {
      this._playNoise({
        startOffset: i * 0.075,
        duration: 0.07,
        filterType: 'bandpass',
        freqStart: 620 + i * 90,
        freqEnd: 340,
        q: 1.4,
        volume: 0.065 * (1 - i * 0.15),
        destination: voiceOut,
      });
    }
  }

  playDonkeyBray(startled = false, force = false) {
    const now = performance.now();
    const cooldown = startled ? 650 : 900;
    if (!force && now - this._lastDonkeyAt < cooldown) return false;
    const prio = startled ? AUDIO_PRIORITY.HIGH : AUDIO_PRIORITY.AMBIENT;
    const voiceOut = this._acquireVoice('donkey_bray', prio, 0.95, startled ? 'sfx' : 'ambience');
    if (!voiceOut) return false;
    const ctx = this.ctx;
    this._lastDonkeyAt = now;
    if (startled) {
      this.duckMusicDb(-3.0, 0.32);
    }

    // ZURRO DRAMÁTICO E BEM DISTINTO DO BURRO ("HIII... ÓÓÓ! HIII... ÓÓÓ!")
    // Salto extremo > 2 oitavas entre o guincho inspirado agudo + ar e o ronco grave!
    const baseTime = ctx.currentTime;
    const cycles = startled ? 2 : 2;
    const pitchBoost = startled ? 1.12 : 1.0;
    const peakVol = startled ? 0.44 : 0.36;

    for (let i = 0; i < cycles; i++) {
      const cycleStart = baseTime + i * 0.44;

      // 1) "HIIIII!" (bem agudo, rasgado, inspirado com ar!)
      const oscHi = ctx.createOscillator();
      const fHi = ctx.createBiquadFilter();
      const gHi = ctx.createGain();
      oscHi.type = 'sawtooth';
      oscHi.frequency.setValueAtTime((780 - i * 40) * pitchBoost, cycleStart);
      oscHi.frequency.exponentialRampToValueAtTime((1120 - i * 50) * pitchBoost, cycleStart + 0.14);
      fHi.type = 'bandpass';
      fHi.Q.setValueAtTime(3.0, cycleStart);
      fHi.frequency.setValueAtTime(1750, cycleStart);
      gHi.gain.setValueAtTime(0.0001, cycleStart);
      gHi.gain.linearRampToValueAtTime(peakVol * 0.85, cycleStart + 0.025);
      gHi.gain.exponentialRampToValueAtTime(0.0001, cycleStart + 0.17);
      oscHi.connect(fHi);
      fHi.connect(gHi);
      gHi.connect(voiceOut);
      oscHi.start(cycleStart);
      oscHi.stop(cycleStart + 0.18);

      // Ar agudo da inspiração do burro
      this._playNoise({
        startOffset: i * 0.44,
        duration: 0.15,
        filterType: 'bandpass',
        freqStart: 2200,
        freqEnd: 1400,
        q: 2.0,
        volume: peakVol * 0.28,
        destination: voiceOut,
      });

      // 2) Pausa curta respirada -> "ÓÓÓÓÓ!" (grave, rouco, descendente!)
      const oStart = cycleStart + 0.19;
      const oscLo = ctx.createOscillator();
      const fLo = ctx.createBiquadFilter();
      const gLo = ctx.createGain();
      oscLo.type = 'sawtooth';
      oscLo.frequency.setValueAtTime((195 - i * 12) * pitchBoost, oStart);
      oscLo.frequency.exponentialRampToValueAtTime(98 * pitchBoost, oStart + 0.22);
      fLo.type = 'bandpass';
      fLo.Q.setValueAtTime(2.6, oStart);
      fLo.frequency.setValueAtTime(520, oStart);
      fLo.frequency.exponentialRampToValueAtTime(280, oStart + 0.22);
      gLo.gain.setValueAtTime(0.0001, oStart);
      gLo.gain.linearRampToValueAtTime(peakVol, oStart + 0.02);
      gLo.gain.exponentialRampToValueAtTime(0.0001, oStart + 0.23);
      oscLo.connect(fLo);
      fLo.connect(gLo);
      gLo.connect(voiceOut);
      oscLo.start(oStart);
      oscLo.stop(oStart + 0.24);
    }
    return true;
  }

  playBirdCall(species = 'random') {
    const now = performance.now();
    if (now - this._lastBirdAt < 1300) return;
    const voiceOut = this._acquireVoice('bird_call', AUDIO_PRIORITY.AMBIENT, 0.45, 'ambience');
    if (!voiceOut) return;
    const ctx = this.ctx;
    this._lastBirdAt = now;

    const chosen =
      species === 'random'
        ? ['asa_branca', 'bem_te_vi', 'sabia', 'carcara'][Math.floor(Math.random() * 4)]
        : species;
    const t = ctx.currentTime;

    if (chosen === 'carcara') {
      // Pio raspado do Carcará sobrevoando o sertão
      for (let i = 0; i < 2; i++) {
        const s = t + i * 0.17;
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1650 - i * 120, s);
        osc.frequency.exponentialRampToValueAtTime(980, s + 0.13);
        filter.type = 'bandpass';
        filter.Q.setValueAtTime(3.0, s);
        filter.frequency.setValueAtTime(1500, s);
        gain.gain.setValueAtTime(0.0001, s);
        gain.gain.linearRampToValueAtTime(0.085, s + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, s + 0.14);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(voiceOut);
        osc.start(s);
        osc.stop(s + 0.15);
      }
      return;
    }

    if (chosen === 'bem_te_vi') {
      // Canto típico em 3 sílabas: "Bem - te - VI!"
      const seq = [
        { f0: 1480, f1: 1520, offset: 0.0, dur: 0.075 },
        { f0: 1320, f1: 1340, offset: 0.11, dur: 0.075 },
        { f0: 1620, f1: 2150, offset: 0.22, dur: 0.17 },
      ];
      for (const n of seq) {
        const s = t + n.offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.f0, s);
        osc.frequency.exponentialRampToValueAtTime(n.f1, s + n.dur);
        gain.gain.setValueAtTime(0.0001, s);
        gain.gain.linearRampToValueAtTime(0.065, s + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, s + n.dur);
        osc.connect(gain);
        gain.connect(voiceOut);
        osc.start(s);
        osc.stop(s + n.dur + 0.02);
      }
      return;
    }

    if (chosen === 'asa_branca') {
      this.playAsaBrancaCall(false);
      return;
    }

    // Sabiá / passeriforme melodioso da caatinga
    const sabiaseq = [
      { f0: 1550, f1: 1920, off: 0.0, dur: 0.10 },
      { f0: 1850, f1: 1420, off: 0.13, dur: 0.11 },
      { f0: 1620, f1: 2100, off: 0.27, dur: 0.13 },
    ];
    for (const n of sabiaseq) {
      const s = t + n.off;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.f0, s);
      osc.frequency.exponentialRampToValueAtTime(n.f1, s + n.dur);
      gain.gain.setValueAtTime(0.0001, s);
      gain.gain.linearRampToValueAtTime(0.055, s + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, s + n.dur);
      osc.connect(gain);
      gain.connect(voiceOut);
      osc.start(s);
      osc.stop(s + n.dur + 0.02);
    }
  }

  playAsaBrancaCall(strong = true) {
    const now = performance.now();
    const cooldown = strong ? 1500 : 2200;
    if (now - this._lastAsaBrancaAt < cooldown) return false;
    const voiceOut = this._acquireVoice('asa_branca', AUDIO_PRIORITY.AMBIENT, 1.0, 'ambience');
    if (!voiceOut) return false;
    const ctx = this.ctx;
    this._lastAsaBrancaAt = now;
    if (strong) {
      this.duckMusicDb(-1.5, 0.30);
    }

    // Canto característico forte e ressonante da Pomba Asa-Branca (Patagioenas picazuro):
    // "CÚÚ... cu-cú... cúúú-cú!" com timbre encorpado de peito (400–575 Hz) + vibrato gutural
    const t = ctx.currentTime;
    const volScale = strong ? 1.0 : 0.65;
    const phrases = [
      { off: 0.00, dur: 0.23, fStart: 390, fPeak: 525, fEnd: 445, amp: 0.28 * volScale },
      { off: 0.25, dur: 0.14, fStart: 415, fPeak: 475, fEnd: 410, amp: 0.21 * volScale },
      { off: 0.41, dur: 0.19, fStart: 430, fPeak: 560, fEnd: 465, amp: 0.27 * volScale },
      { off: 0.62, dur: 0.36, fStart: 470, fPeak: 545, fEnd: 355, amp: 0.30 * volScale },
    ];

    for (const p of phrases) {
      const s = t + p.off;
      const mid = s + p.dur * 0.42;

      const oscMain = ctx.createOscillator();
      const oscSub = ctx.createOscillator();
      const vib = ctx.createOscillator();
      const vibGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      oscMain.type = 'triangle';
      oscSub.type = 'sine';
      oscMain.frequency.setValueAtTime(p.fStart, s);
      oscMain.frequency.exponentialRampToValueAtTime(p.fPeak, mid);
      oscMain.frequency.exponentialRampToValueAtTime(p.fEnd, s + p.dur);

      oscSub.frequency.setValueAtTime(p.fStart * 0.5, s);
      oscSub.frequency.exponentialRampToValueAtTime(p.fPeak * 0.5, mid);
      oscSub.frequency.exponentialRampToValueAtTime(p.fEnd * 0.5, s + p.dur);

      // Vibrato gutural sutil típico do arrulho da pomba
      vib.type = 'sine';
      vib.frequency.setValueAtTime(22, s);
      vibGain.gain.setValueAtTime(14, s);
      vib.connect(vibGain);
      vibGain.connect(oscMain.frequency);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(640, s);
      filter.frequency.exponentialRampToValueAtTime(480, s + p.dur);
      filter.Q.setValueAtTime(1.4, s);

      gain.gain.setValueAtTime(0.0001, s);
      gain.gain.linearRampToValueAtTime(p.amp, s + 0.028);
      gain.gain.setValueAtTime(p.amp * 0.92, s + p.dur * 0.65);
      gain.gain.exponentialRampToValueAtTime(0.0001, s + p.dur);

      oscMain.connect(filter);
      oscSub.connect(filter);
      filter.connect(gain);
      gain.connect(voiceOut);

      oscMain.start(s);
      oscSub.start(s);
      vib.start(s);
      oscMain.stop(s + p.dur + 0.02);
      oscSub.stop(s + p.dur + 0.02);
      vib.stop(s + p.dur + 0.02);

      // Leve sopro de ressonância aérea no ataque do arrulho
      this._playNoise({
        startOffset: p.off,
        duration: Math.min(0.11, p.dur * 0.6),
        filterType: 'bandpass',
        freqStart: 880,
        freqEnd: 620,
        q: 2.2,
        volume: 0.045 * volScale,
        destination: voiceOut,
      });
    }
    return true;
  }

  playAsaBrancaTakeoff() {
    const voiceOut = this._acquireVoice('asa_branca_takeoff', AUDIO_PRIORITY.AMBIENT, 0.45, 'ambience');
    if (!voiceOut) return;

    // Estalo forte e apressado das asas batendo ao levantar voo da travessa/porteira + canto forte
    this.playAsaBrancaCall(true);
    for (let i = 0; i < 5; i++) {
      this._playNoise({
        startOffset: i * 0.062,
        duration: 0.065,
        filterType: 'bandpass',
        freqStart: 780 + i * 85,
        freqEnd: 320,
        q: 1.35,
        volume: 0.145 * (1 - i * 0.13),
        destination: voiceOut,
      });
    }
  }

  playSnakeHiss(force = false) {
    const now = performance.now();
    if (!force && now - this._lastSnakeAt < 550) return;
    const voiceOut = this._acquireVoice('snake_hiss', AUDIO_PRIORITY.NORMAL, 0.44, 'sfx');
    if (!voiceOut) return;
    this._lastSnakeAt = now;
    const ctx = this.ctx;
    const v = this._vary('snake_hiss', { pitchCents: 55, gainDb: 1.0, filterSpread: 0.12 });
    const t = ctx.currentTime;
    const dur = 0.42;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(3400 * v.filterMult, t);
    filter.frequency.exponentialRampToValueAtTime(5200 * v.filterMult, t + 0.14);
    filter.frequency.exponentialRampToValueAtTime(2400 * v.filterMult, t + dur);
    filter.Q.setValueAtTime(3.2, t);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.18 * v.gainMult, t + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(voiceOut);
    src.start(t);
    src.stop(t + dur + 0.02);

    // Chocalho seco sutil (bater de cauda nas folhas secas do Sertão)
    for (let i = 0; i < 6; i++) {
      this._playNoise({
        startOffset: i * 0.048,
        duration: 0.024,
        filterType: 'highpass',
        freqStart: 4800 * v.filterMult,
        freqEnd: 3200 * v.filterMult,
        volume: 0.055 * v.gainMult * (1 - i * 0.10),
        destination: voiceOut,
      });
    }
  }

  playWingWhoosh() {
    const now = performance.now();
    if (now - this._lastCarcaraAt < 500) return;
    const voiceOut = this._acquireVoice('wing_whoosh', AUDIO_PRIORITY.AMBIENT, 0.30, 'ambience');
    if (!voiceOut) return;
    this._lastCarcaraAt = now;
    const v = this._vary('wing_whoosh', { pitchCents: 60, gainDb: 1.0, filterSpread: 0.12 });
    // Batida grave de vento das asas do Carcará passando rasante
    this._playNoise({ duration: 0.24, filterType: 'bandpass', freqStart: 580 * v.filterMult, freqEnd: 210 * v.filterMult, q: 1.1, volume: 0.14 * v.gainMult, destination: voiceOut });
    this._playNoise({ startOffset: 0.09, duration: 0.16, filterType: 'bandpass', freqStart: 880 * v.filterMult, freqEnd: 320 * v.filterMult, q: 1.3, volume: 0.09 * v.gainMult, destination: voiceOut });
  }

  playHorseHoof() {
    const now = performance.now();
    if (now - this._lastHoofAt < 230) return;
    const voiceOut = this._acquireVoice('horse_hoof', AUDIO_PRIORITY.AMBIENT, 0.18, 'ambience');
    if (!voiceOut) return;
    this._lastHoofAt = now;
    const v = this._vary('horse_hoof', { pitchCents: 85, gainDb: 1.2, filterSpread: 0.14 });
    // Galope macio em terra batida (dois toques secos "poc-poc")
    this._playNoise({ duration: 0.042, filterType: 'bandpass', freqStart: 420 * v.filterMult, freqEnd: 190 * v.filterMult, q: 1.8, volume: 0.075 * v.gainMult, destination: voiceOut });
    this._playNoise({ startOffset: 0.095, duration: 0.042, filterType: 'bandpass', freqStart: 360 * v.filterMult, freqEnd: 165 * v.filterMult, q: 1.8, volume: 0.062 * v.gainMult, destination: voiceOut });
  }

  playHorseSnort() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    // Bufada simpática do cavalinho ao saltar barreiras
    this._playNoise({ duration: 0.14, filterType: 'bandpass', freqStart: 920, freqEnd: 260, q: 1.5, volume: 0.09 });
  }

  playAnimalStartled(obsType) {
    if (obsType === 'cow') {
      this.playCowMoo(true);
    } else if (obsType === 'donkey' || obsType === 'jumento_branco') {
      this.playDonkeyBray(true);
    } else if (obsType === 'goat') {
      this.playGoatBleat(true);
    } else if (obsType === 'carcara_swoop') {
      this.playWingWhoosh();
      this.playBirdCall('carcara');
    } else if (obsType === 'jararaca') {
      this.playSnakeHiss();
    } else if (obsType === 'escorpiao') {
      this.playScorpionClick(true);
    } else if (obsType === 'cascavel') {
      this.playRattlesnake(true);
    }
  }

  playRattlesnake(startled = false, force = false) {
    const now = performance.now();
    const cooldown = force ? 220 : startled ? 520 : 950;
    if (!force && now - this._lastRattleAt < cooldown) return;
    const prio = startled ? AUDIO_PRIORITY.HIGH : AUDIO_PRIORITY.AMBIENT;
    const voiceOut = this._acquireVoice('rattlesnake', prio, startled ? 0.72 : 1.0, startled ? 'sfx' : 'ambience');
    if (!voiceOut) return;
    const ctx = this.ctx;
    this._lastRattleAt = now;

    if (!this.noiseBuffer) {
      const len = Math.floor(ctx.sampleRate * 1.1);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
    }

    const t = ctx.currentTime;
    const dur = startled ? 0.68 : 0.96;
    if (startled) {
      this.duckMusicDb(-5.0, 0.35);
    }

    // Som típico do guizo/chocalho da cascavel: rajada rápida de estalos secos (38-46 Hz) em 4800-6800 Hz
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(startled ? 6200 : 5200, t);
    hp.Q.setValueAtTime(2.4, t);

    const bus = ctx.createGain();
    const vol = startled ? 0.28 : 0.22;
    bus.gain.setValueAtTime(0.0001, t);
    bus.gain.linearRampToValueAtTime(vol, t + 0.04);
    bus.gain.setValueAtTime(vol * 0.9, t + dur * 0.72);
    bus.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const rattleLfo = ctx.createOscillator();
    const rattleGain = ctx.createGain();
    rattleLfo.type = 'triangle';
    rattleLfo.frequency.setValueAtTime(startled ? 46 : 38, t);
    rattleGain.gain.setValueAtTime(vol * 0.75, t);
    rattleLfo.connect(rattleGain);
    rattleGain.connect(bus.gain);

    src.connect(hp);
    hp.connect(bus);
    bus.connect(voiceOut);

    src.start(t);
    src.stop(t + dur + 0.02);
    rattleLfo.start(t);
    rattleLfo.stop(t + dur + 0.02);
  }

  playSpiderHiss(startled = false, force = false) {
    const now = performance.now();
    const cooldown = force ? 220 : startled ? 520 : 950;
    if (!force && now - this._lastSpiderAt < cooldown) return;
    const voiceOut = this._acquireVoice('spider_hiss', startled ? AUDIO_PRIORITY.HIGH : AUDIO_PRIORITY.NORMAL, 0.28, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;
    this._lastSpiderAt = now;

    // Estridulação áspera das quelíceras + sibilado rápido de bote da armadeira
    this._playNoise({
      duration: startled ? 0.26 : 0.20,
      filterType: 'bandpass',
      freqStart: startled ? 3200 : 2500,
      freqEnd: startled ? 1400 : 1700,
      q: 2.2,
      volume: startled ? 0.22 : 0.14,
      destination: voiceOut,
    });

    const t = ctx.currentTime;
    const pulses = startled ? [0, 0.06, 0.12] : [0, 0.075];
    pulses.forEach((offset, idx) => {
      const start = t + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(980 + idx * 190, start);
      osc.frequency.exponentialRampToValueAtTime(340, start + 0.045);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(startled ? 0.16 : 0.10, start + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.052);
      osc.connect(gain);
      gain.connect(voiceOut);
      osc.start(start);
      osc.stop(start + 0.06);
    });
  }

  playBeeSwarm(startled = false, force = false) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = performance.now();
    const cooldown = force ? 250 : startled ? 520 : 850;
    if (!force && now - this._lastBeeAt < cooldown) return;
    this._lastBeeAt = now;

    const t = ctx.currentTime;
    const dur = startled ? 0.50 : 0.72;
    this.duckMusic(0.90, dur);

    // Zumbido realista de abelhas-africanas em volume bem suave e equilibrado
    const wingFreqs = startled
      ? [236, 244, 251, 260, 272]
      : [218, 226, 234, 241, 249];

    const bus = ctx.createGain();
    const vol = startled ? 0.048 : 0.024;
    bus.gain.setValueAtTime(0.0001, t);
    bus.gain.linearRampToValueAtTime(vol, t + 0.08);
    bus.gain.setValueAtTime(vol * 0.90, t + dur * 0.68);
    bus.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    // Formante nasal/zumbido típico de enxame (destaca harmônicos de 450–1800 Hz sem soar como órgão)
    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(startled ? 920 : 760, t);
    formant.frequency.linearRampToValueAtTime(startled ? 1180 : 940, t + dur * 0.42);
    formant.frequency.linearRampToValueAtTime(startled ? 680 : 580, t + dur);
    formant.Q.setValueAtTime(1.15, t);

    // LFO FM sutil simulando várias abelhas passando em efeito Doppler
    const fmLfo = ctx.createOscillator();
    const fmGain = ctx.createGain();
    fmLfo.type = 'sine';
    fmLfo.frequency.setValueAtTime(startled ? 14 : 9.5, t);
    fmGain.gain.setValueAtTime(startled ? 15 : 10, t);
    fmLfo.connect(fmGain);

    formant.connect(bus);
    bus.connect(this.master);

    wingFreqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      // Pequena curva Doppler (sobe quando chega, cai quando passa)
      osc.frequency.setValueAtTime(f * 0.96, t);
      osc.frequency.linearRampToValueAtTime(f * (startled ? 1.12 : 1.05), t + dur * 0.42);
      osc.frequency.linearRampToValueAtTime(f * 0.90, t + dur);
      if (idx % 2 === 0) {
        fmGain.connect(osc.frequency);
      }
      osc.connect(formant);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    });

    fmLfo.start(t);
    fmLfo.stop(t + dur + 0.03);

    // Textura aérea das asas batendo (ruído filtrado em 1600-3000 Hz)
    this._playNoise({
      duration: dur * 0.92,
      filterType: 'bandpass',
      freqStart: startled ? 2200 : 1750,
      freqEnd: startled ? 1450 : 1200,
      q: 1.4,
      volume: startled ? 0.018 : 0.010,
    });
  }

  playScorpionClick(startled = false, force = false) {
    const now = performance.now();
    const cooldown = force ? 200 : startled ? 520 : 950;
    if (!force && now - this._lastScorpionAt < cooldown) return;
    const prio = startled ? AUDIO_PRIORITY.HIGH : AUDIO_PRIORITY.AMBIENT;
    const voiceOut = this._acquireVoice('scorpion', prio, 0.28, startled ? 'sfx' : 'ambience');
    if (!voiceOut) return;
    const ctx = this.ctx;
    this._lastScorpionAt = now;
    const v = this._vary('scorpion', { pitchCents: 60, gainDb: 0.9 });

    const t = ctx.currentTime;
    // Estalar seco de quitina das pinças + chiado rápido de ferroada do escorpião amarelo
    const clicks = startled ? [0, 0.055, 0.11, 0.17] : [0, 0.085, 0.17];
    clicks.forEach((offset, idx) => {
      const start = t + offset;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime((1650 + idx * 140) * v.pitchMult, start);
      osc.frequency.exponentialRampToValueAtTime(620 * v.pitchMult, start + 0.032);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2400 * v.filterMult, start);
      filter.Q.setValueAtTime(3.2, start);

      const vol = (startled ? 0.22 : 0.15) * v.gainMult;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(vol, start + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.038);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(voiceOut);
      osc.start(start);
      osc.stop(start + 0.045);
    });

    if (startled) {
      this._playNoise({
        duration: 0.18,
        filterType: 'highpass',
        freqStart: 2800,
        freqEnd: 4600,
        q: 2.0,
        volume: 0.14,
      });
    }
  }

  playSnakeBite() {
    const voiceOut = this._acquireVoice('snake_bite', AUDIO_PRIORITY.CRITICAL, 0.35, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    // Estalo seco do bote + sibilo agudo rápido
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.14);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.24, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
    osc.connect(gain);
    gain.connect(voiceOut);
    osc.start(t);
    osc.stop(t + 0.19);

    this.playSnakeHiss(true);
  }

  playDogBark(force = false) {
    const now = performance.now();
    if (!force && now - this._lastDogAt < 650) return;
    const voiceOut = this._acquireVoice('dog_bark', AUDIO_PRIORITY.NORMAL, 0.38, 'sfx');
    if (!voiceOut) return;
    const ctx = this.ctx;
    this._lastDogAt = now;
    const v = this._vary('dog_bark', { pitchCents: 65, gainDb: 1.0, filterSpread: 0.10 });

    const t = ctx.currentTime;
    this.duckMusicDb(-5.0, 0.32);

    // Latido forte e rústico do Boca-preta-sertanejo ("AU! AU!")
    [0, 0.19].forEach((offset, idx) => {
      const s = t + offset;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const baseFreq = (idx === 0 ? 340 : 380) * v.pitchMult;
      osc.frequency.setValueAtTime(baseFreq * 0.72, s);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.38, s + 0.032);
      osc.frequency.exponentialRampToValueAtTime(145 * v.pitchMult, s + 0.14);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(880 * v.filterMult, s);
      filter.Q.setValueAtTime(2.2, s);

      gain.gain.setValueAtTime(0.0001, s);
      gain.gain.linearRampToValueAtTime(0.34 * v.gainMult, s + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, s + 0.15);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(voiceOut);
      osc.start(s);
      osc.stop(s + 0.16);

      this._playNoise({
        startOffset: offset,
        duration: 0.08,
        filterType: 'bandpass',
        freqStart: 1200 * v.filterMult,
        freqEnd: 520 * v.filterMult,
        q: 1.4,
        volume: 0.12 * v.gainMult,
        destination: voiceOut,
      });
    });
  }
}
