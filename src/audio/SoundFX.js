// Notas em Ré Mixolídio (escala tradicional do baião nordestino)
const BAIAO_MELODY = [
  // Compasso 1 (D)
  293.66, 0, 369.99, 440.00, 0, 440.00, 493.88, 0, 440.00, 0, 392.00, 369.99, 0, 329.63, 293.66, 0,
  // Compasso 2 (C -> G)
  523.25, 0, 493.88, 440.00, 0, 392.00, 440.00, 0, 392.00, 0, 369.99, 329.63, 0, 392.00, 0, 0,
  // Compasso 3 (D -> A)
  440.00, 0, 493.88, 523.25, 0, 587.33, 523.25, 0, 493.88, 0, 440.00, 392.00, 0, 369.99, 440.00, 0,
  // Compasso 4 (G -> C -> D)
  392.00, 0, 369.99, 329.63, 0, 293.66, 329.63, 0, 369.99, 0, 329.63, 293.66, 0, 0, 293.66, 0,
];

const BAIAO_BASS = [
  // Baixo de sanfona (D2=73.42, C2=65.41, G2=98.00, A2=110.00)
  73.42, 0, 0, 110.00, 0, 0, 73.42, 0, 73.42, 0, 0, 110.00, 0, 0, 73.42, 0,
  65.41, 0, 0, 98.00,  0, 0, 98.00, 0, 98.00, 0, 0, 73.42,  0, 0, 98.00, 0,
  73.42, 0, 0, 110.00, 0, 0, 73.42, 0, 110.00, 0, 0, 82.41, 0, 0, 110.00, 0,
  98.00, 0, 0, 65.41,  0, 0, 73.42, 0, 73.42, 0, 0, 110.00, 0, 0, 73.42, 0,
];

/**
 * Sistema completo de áudio procedural via Web Audio API (100% offline):
 * - Barramento SFX (pulo, escorregão, moedas com combo, power-ups, escudo, colisão, fauna nordestina).
 * - Barramento Música com ducking automático (baião instrumental de zabumba, triângulo e sanfona com BPM adaptativo).
 */
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.musicDuck = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.musicMuted = false;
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

    // Sequenciador lookahead do baião
    this._musicPlaying = false;
    this._musicTimerId = null;
    this._musicStep = 0;
    this._nextNoteTime = 0;
    this._musicBpm = 112;
  }

  unlock() {
    this._ensureContext();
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
    if (this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, now, 0.02);
    }
    if (this.musicBus) {
      const musicVol = this.muted || this.musicMuted ? 0 : 0.34;
      this.musicBus.gain.setTargetAtTime(musicVol, now, 0.035);
    }
  }

  _ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
      compressor.attack.setValueAtTime(0.005, this.ctx.currentTime);
      compressor.release.setValueAtTime(0.15, this.ctx.currentTime);

      this.master = this.ctx.createGain();
      this.master.gain.setValueAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime);
      this.master.connect(compressor);

      this.musicDuck = this.ctx.createGain();
      this.musicDuck.gain.setValueAtTime(1.0, this.ctx.currentTime);
      this.musicDuck.connect(compressor);

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.setValueAtTime(this.muted || this.musicMuted ? 0 : 0.34, this.ctx.currentTime);
      this.musicBus.connect(this.musicDuck);

      compressor.connect(this.ctx.destination);

      this.noiseBuffer = this._buildNoiseBuffer(this.ctx, 0.8);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  duckMusic(duration = 0.45, level = 0.32) {
    if (!this.ctx || !this.musicDuck || this.muted || this.musicMuted) return;
    const now = this.ctx.currentTime;
    this.musicDuck.gain.cancelScheduledValues(now);
    this.musicDuck.gain.setTargetAtTime(level, now, 0.015);
    this.musicDuck.gain.setTargetAtTime(1.0, now + duration, 0.14);
  }

  setMusicTempo(worldSpeed = 16, isTurbo = false) {
    const speedNorm = Math.max(0, Math.min(1, (worldSpeed - 16) / 18));
    this._musicBpm = 112 + speedNorm * 20 + (isTurbo ? 8 : 0);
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
      this._playBaiaoStep(this._musicStep, this._nextNoteTime);
      const stepDur = 60 / this._musicBpm / 4; // semicolcheia
      this._nextNoteTime += stepDur;
      this._musicStep = (this._musicStep + 1) % BAIAO_MELODY.length;
    }
  }

  _playBaiaoStep(step, t) {
    const stepInBar = step % 16;

    // 1. Zabumba (bumbo sincopado característico do baião + bacalhau no contratempo)
    if (stepInBar === 0 || stepInBar === 3 || stepInBar === 6 || stepInBar === 11 || stepInBar === 14) {
      const strong = stepInBar === 0 || stepInBar === 6;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(strong ? 118 : 98, t);
      osc.frequency.exponentialRampToValueAtTime(48, t + 0.13);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(strong ? 0.34 : 0.20, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(gain);
      gain.connect(this.musicBus);
      osc.start(t);
      osc.stop(t + 0.18);
    }
    if ((stepInBar === 4 || stepInBar === 12) && this.noiseBuffer) {
      // Bacalhau (baqueta seca)
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(980, t);
      bp.Q.setValueAtTime(2.5, t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
      src.connect(bp);
      bp.connect(gain);
      gain.connect(this.musicBus);
      src.start(t);
      src.stop(t + 0.065);
    }

    // 2. Triângulo nordestino (aberto nos contratempos 2, 6, 10, 14; fechado nos pares)
    if (stepInBar % 2 === 0) {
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
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(open ? 0.055 : 0.028, t + 0.003);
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

    // 3. Baixo da sanfona
    const bassFreq = BAIAO_BASS[step];
    if (bassFreq > 0) {
      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(bassFreq * 2, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.musicBus);
      osc.start(t);
      osc.stop(t + 0.24);
    }

    // 4. Melodia suave de sanfona (dupla palheta desafinada + filtro quente)
    const melFreq = BAIAO_MELODY[step];
    if (melFreq > 0) {
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc1.type = 'triangle';
      osc2.type = 'sawtooth';
      osc1.frequency.setValueAtTime(melFreq, t);
      osc2.frequency.setValueAtTime(melFreq * 1.003, t); // leve batimento característico da sanfona

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1250, t);
      lp.Q.setValueAtTime(0.8, t);

      const dur = 0.20;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.085, t + 0.018);
      gain.gain.setValueAtTime(0.072, t + dur * 0.65);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc1.connect(lp);
      osc2.connect(lp);
      lp.connect(gain);
      gain.connect(this.musicBus);
      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + dur + 0.02);
      osc2.stop(t + dur + 0.02);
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

  _playNoise({ startOffset = 0, duration = 0.2, filterType = 'bandpass', freqStart = 900, freqEnd = 400, q = 1.2, volume = 0.12 }) {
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
    gain.connect(this.master);
    src.start(t);
    src.stop(t + duration + 0.02);
  }

  playCoin(tier = 'gold') {
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = performance.now();
    if (now - this._lastCoinAt < 850) {
      this._coinComboCount = Math.min(6, this._coinComboCount + 1);
    } else {
      this._coinComboCount = 0;
    }
    this._lastCoinAt = now;

    const pitchScale = 1 + this._coinComboCount * 0.032;
    const t = ctx.currentTime;

    // Clássico "blim-plim!" metálico brilhante + 3ª nota cristalina para moedas coloridas (safira/esmeralda/ametista/rubi)
    const notes = [
      { freq: 987.77 * pitchScale, offset: 0.0, dur: 0.085, vol: 0.14 },
      { freq: 1318.51 * pitchScale, offset: 0.055, dur: 0.24, vol: 0.16 },
    ];
    if (tier === 'blue') {
      notes.push({ freq: 1567.98 * pitchScale, offset: 0.105, dur: 0.26, vol: 0.14 });
    } else if (tier === 'green') {
      notes.push({ freq: 1760.0 * pitchScale, offset: 0.105, dur: 0.28, vol: 0.15 });
    } else if (tier === 'purple') {
      notes.push({ freq: 1975.53 * pitchScale, offset: 0.105, dur: 0.30, vol: 0.16 });
    } else if (tier === 'red') {
      notes.push({ freq: 2093.0 * pitchScale, offset: 0.10, dur: 0.34, vol: 0.17 });
      notes.push({ freq: 2637.02 * pitchScale, offset: 0.16, dur: 0.30, vol: 0.13 });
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
      gain.connect(this.master);
      harmGain.connect(this.master);

      oscMain.start(start);
      oscHarm.start(start);
      oscMain.stop(start + n.dur + 0.02);
      oscHarm.stop(start + n.dur + 0.02);
    }
  }

  playJump() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, t);
    osc.frequency.exponentialRampToValueAtTime(510, t + 0.13);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.13, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.18);

    this._playNoise({ duration: 0.10, filterType: 'highpass', freqStart: 1200, freqEnd: 2400, volume: 0.035 });
  }

  playLand() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.07);
    gain.gain.setValueAtTime(0.10, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.09);

    this._playNoise({ duration: 0.08, filterType: 'bandpass', freqStart: 520, freqEnd: 240, volume: 0.06 });
  }

  playSlide() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Derrapagem realista na terra batida + vulto do vento
    this._playNoise({
      duration: 0.34,
      filterType: 'bandpass',
      freqStart: 1350,
      freqEnd: 340,
      q: 0.9,
      volume: 0.16,
    });

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(290, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.22);
    gain.gain.setValueAtTime(0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  playNearMiss() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this._playNoise({
      duration: 0.18,
      filterType: 'bandpass',
      freqStart: 550,
      freqEnd: 2100,
      q: 1.5,
      volume: 0.10,
    });

    // Chime curto de recompensa (+5 moedas)
    const t = ctx.currentTime + 0.03;
    [880, 1174.66].forEach((freq, i) => {
      const s = t + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, s);
      gain.gain.setValueAtTime(0.0001, s);
      gain.gain.linearRampToValueAtTime(0.09, s + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, s + 0.12);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(s);
      osc.stop(s + 0.14);
    });
  }

  playPowerup(type = 'shield') {
    const ctx = this._ensureContext();
    if (!ctx) return;
    if (type === 'milk') return this.playMilkDrink();
    if (type === 'mount') return this.playMountRide();
    if (type === 'cart') return this.playCartLegendary();
    if (type === 'dende') return this.playDendeRare();
    if (type === 'fruit') return this.playFruitEat();
    if (type === 'water') return this.playWaterDrink();
    if (type === 'doubleJump') return this.playRocketBoost(true);

    this.duckMusic(0.40, 0.38);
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
      gain.connect(this.master);
      osc.start(s);
      osc.stop(s + 0.24);
    });
  }

  playMilkDrink() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.duckMusic(0.42, 0.36);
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
      gain.connect(this.master);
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
      gain.connect(this.master);
      osc.start(s);
      osc.stop(s + 0.30);
    });
  }

  playMountRide() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.duckMusic(0.45, 0.35);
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
    gain.connect(this.master);
    osc.start(t);
    vib.start(t);
    osc.stop(t + 0.38);
    vib.stop(t + 0.38);

    [0.14, 0.24, 0.33].forEach((off) => {
      this._playNoise({ startOffset: off, duration: 0.045, filterType: 'bandpass', freqStart: 780, freqEnd: 320, q: 2.2, volume: 0.11 });
    });
  }

  playFruitEat() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    // Mordida crocante + 2 notas doces
    this._playNoise({ duration: 0.06, filterType: 'highpass', freqStart: 1600, freqEnd: 900, q: 1.0, volume: 0.09 });
    [783.99, 1046.50].forEach((freq, i) => {
      const s = t + 0.04 + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, s);
      gain.gain.setValueAtTime(0.0001, s);
      gain.gain.linearRampToValueAtTime(0.12, s + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, s + 0.16);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(s);
      osc.stop(s + 0.18);
    });
  }

  playWaterDrink() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.duckMusic(0.45, 0.35);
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
      gain.connect(this.master);
      osc.start(s);
      osc.stop(s + 0.24);
    });
  }

  playRocketBoost(isPickup = false) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    // Propulsão limpa de foguete + brilho agudo
    this._playNoise({
      duration: isPickup ? 0.22 : 0.16,
      filterType: 'bandpass',
      freqStart: 420,
      freqEnd: 2400,
      q: 1.4,
      volume: isPickup ? 0.11 : 0.13,
    });
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(isPickup ? 320 : 410, t);
    osc.frequency.exponentialRampToValueAtTime(isPickup ? 980 : 1240, t + 0.18);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.09, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.20);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.22);
  }

  playCartLegendary() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    // Relincho do cavalinho + fanfarra épica nordestina + estalo de madeira das rodas
    this.playMountRide();
    this.duckMusic(0.75, 0.24);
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
      gain.connect(this.master);
      osc.start(s);
      osc.stop(s + 0.38);
    });
  }

  playCartSmash() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    // Impacto pesado de madeira/pedra quebrando ao passar com a carroça
    this._playNoise({
      duration: 0.18,
      filterType: 'bandpass',
      freqStart: 640,
      freqEnd: 160,
      q: 1.1,
      volume: 0.19,
    });
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.16);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.22, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.20);
  }

  playDendeRare() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.duckMusic(0.65, 0.26);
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
      gain.connect(this.master);
      oscA.start(s);
      oscB.start(s);
      oscA.stop(s + 0.36);
      oscB.stop(s + 0.36);
    });
  }

  playObstacleSmash() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    // Impacto pesado + arremesso vitorioso da barreira quebrada no peito!
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, t);
    osc.frequency.exponentialRampToValueAtTime(58, t + 0.17);
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.21);

    this._playNoise({ duration: 0.14, filterType: 'bandpass', freqStart: 1300, freqEnd: 380, q: 1.1, volume: 0.15 });
  }

  playLevelUp() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.duckMusic(0.55, 0.30);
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
      gain.connect(this.master);
      osc.start(s);
      osc.stop(s + 0.30);
    });
  }

  playShieldBreak() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.duckMusic(0.55, 0.25);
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
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.30);

    this._playNoise({ duration: 0.24, filterType: 'bandpass', freqStart: 1800, freqEnd: 420, q: 1.0, volume: 0.14 });
  }

  playMilestone() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.duckMusic(0.45, 0.35);
    const t = ctx.currentTime;
    // Som de sino/chocalho firme indicando aumento de ritmo a cada 500m
    [659.25, 987.77].forEach((freq, i) => {
      const start = t + i * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }

  playHit() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.duckMusic(0.65, 0.18);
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
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.32);

    this._playNoise({ duration: 0.22, filterType: 'lowpass', freqStart: 780, freqEnd: 180, volume: 0.14 });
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
      // Carcará solta pio agudo de ataque com bater forte de asas
      this._playNoise({ duration: 0.22, filterType: 'bandpass', freqStart: 950, freqEnd: 420, q: 1.2, volume: 0.16 });
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1920, t);
      osc.frequency.exponentialRampToValueAtTime(1020, t + 0.22);
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(2.8, t);
      filter.frequency.setValueAtTime(1600, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.15, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.25);
    }
  }

  playCowBell() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    // Chocalho rústico de ferro/latão pendurado no pescoço da vaca
    [680, 1020].forEach((freq, i) => {
      const start = t + i * 0.08;
      const osc = ctx.createOscillator();
      const oscMod = ctx.createOscillator();
      const modGain = ctx.createGain();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      oscMod.frequency.setValueAtTime(freq * 1.41, start);
      modGain.gain.setValueAtTime(140, start);
      oscMod.connect(modGain);
      modGain.connect(osc.frequency);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.16, start + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);

      osc.connect(gain);
      gain.connect(this.master);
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
    const ctx = this._ensureContext();
    if (!ctx) return;
    this._lastCowAt = now;
    this.duckMusic(0.38, 0.72);

    if (startled) {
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
    mainGain.connect(this.master);
    subGain.connect(this.master);

    mainOsc.start(t);
    subOsc.start(t);
    mainOsc.stop(t + dur + 0.04);
    subOsc.stop(t + dur + 0.04);
  }

  playGoatBleat(startled = false, force = false) {
    const now = performance.now();
    const cooldown = startled ? 600 : 1100;
    if (!force && now - this._lastGoatAt < cooldown) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    this._lastGoatAt = now;
    this.duckMusic(0.40, 0.50);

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
    env.connect(this.master);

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
    const ctx = this._ensureContext();
    if (!ctx) return;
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
      });
    }
  }

  playDonkeyBray(startled = false, force = false) {
    const now = performance.now();
    const cooldown = startled ? 650 : 900;
    if (!force && now - this._lastDonkeyAt < cooldown) return false;
    const ctx = this._ensureContext();
    if (!ctx) return false;
    this._lastDonkeyAt = now;
    this.duckMusic(0.36, 0.78);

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
      gHi.connect(this.master);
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
      gLo.connect(this.master);
      oscLo.start(oStart);
      oscLo.stop(oStart + 0.24);
    }
    return true;
  }

  playBirdCall(species = 'random') {
    const now = performance.now();
    if (now - this._lastBirdAt < 1300) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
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
        gain.connect(this.master);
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
        gain.connect(this.master);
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
      gain.connect(this.master);
      osc.start(s);
      osc.stop(s + n.dur + 0.02);
    }
  }

  playAsaBrancaCall(strong = true) {
    const now = performance.now();
    const cooldown = strong ? 1500 : 2200;
    if (now - this._lastAsaBrancaAt < cooldown) return false;
    const ctx = this._ensureContext();
    if (!ctx) return false;
    this._lastAsaBrancaAt = now;
    if (strong) {
      this.duckMusic(0.32, 0.95);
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
      gain.connect(this.master);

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
      });
    }
    return true;
  }

  playAsaBrancaTakeoff() {
    const ctx = this._ensureContext();
    if (!ctx) return;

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
      });
    }
  }

  playSnakeHiss(force = false) {
    const now = performance.now();
    if (!force && now - this._lastSnakeAt < 550) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    this._lastSnakeAt = now;
    const t = ctx.currentTime;
    const dur = 0.42;
    const sampleCount = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(3400, t);
    filter.frequency.exponentialRampToValueAtTime(5200, t + 0.14);
    filter.frequency.exponentialRampToValueAtTime(2400, t + dur);
    filter.Q.setValueAtTime(3.2, t);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.18, t + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);

    // Chocalho seco sutil (bater de cauda nas folhas secas do Sertão)
    for (let i = 0; i < 6; i++) {
      this._playNoise({
        startOffset: i * 0.048,
        duration: 0.024,
        filterType: 'highpass',
        freqStart: 4800,
        freqEnd: 3200,
        volume: 0.055 * (1 - i * 0.10),
      });
    }
  }

  playWingWhoosh() {
    const now = performance.now();
    if (now - this._lastCarcaraAt < 500) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    this._lastCarcaraAt = now;
    // Batida grave de vento das asas do Carcará passando rasante
    this._playNoise({ duration: 0.24, filterType: 'bandpass', freqStart: 580, freqEnd: 210, q: 1.1, volume: 0.14 });
    this._playNoise({ startOffset: 0.09, duration: 0.16, filterType: 'bandpass', freqStart: 880, freqEnd: 320, q: 1.3, volume: 0.09 });
  }

  playHorseHoof() {
    const now = performance.now();
    if (now - this._lastHoofAt < 230) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    this._lastHoofAt = now;
    // Galope macio em terra batida (dois toques secos "poc-poc")
    this._playNoise({ duration: 0.042, filterType: 'bandpass', freqStart: 420, freqEnd: 190, q: 1.8, volume: 0.075 });
    this._playNoise({ startOffset: 0.095, duration: 0.042, filterType: 'bandpass', freqStart: 360, freqEnd: 165, q: 1.8, volume: 0.062 });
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
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = performance.now();
    const cooldown = force ? 220 : startled ? 520 : 950;
    if (!force && now - this._lastRattleAt < cooldown) return;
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
    this.duckMusic(0.55, dur);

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
    bus.connect(this.master);

    src.start(t);
    src.stop(t + dur + 0.02);
    rattleLfo.start(t);
    rattleLfo.stop(t + dur + 0.02);
  }

  playSpiderHiss(startled = false, force = false) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = performance.now();
    const cooldown = force ? 220 : startled ? 520 : 950;
    if (!force && now - this._lastSpiderAt < cooldown) return;
    this._lastSpiderAt = now;

    // Estridulação áspera das quelíceras + sibilado rápido de bote da armadeira
    this._playNoise({
      duration: startled ? 0.26 : 0.20,
      filterType: 'bandpass',
      freqStart: startled ? 3200 : 2500,
      freqEnd: startled ? 1400 : 1700,
      q: 2.2,
      volume: startled ? 0.22 : 0.14,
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
      gain.connect(this.master);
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
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = performance.now();
    const cooldown = force ? 200 : startled ? 520 : 950;
    if (!force && now - this._lastScorpionAt < cooldown) return;
    this._lastScorpionAt = now;

    const t = ctx.currentTime;
    // Estalar seco de quitina das pinças + chiado rápido de ferroada do escorpião amarelo
    const clicks = startled ? [0, 0.055, 0.11, 0.17] : [0, 0.085, 0.17];
    clicks.forEach((offset, idx) => {
      const start = t + offset;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1650 + idx * 140, start);
      osc.frequency.exponentialRampToValueAtTime(620, start + 0.032);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2400, start);
      filter.Q.setValueAtTime(3.2, start);

      const vol = startled ? 0.22 : 0.15;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(vol, start + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.038);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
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
    const ctx = this._ensureContext();
    if (!ctx) return;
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
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.19);

    this.playSnakeHiss(true);
  }

  playDogBark(force = false) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = performance.now();
    if (!force && now - this._lastDogAt < 650) return;
    this._lastDogAt = now;

    const t = ctx.currentTime;
    this.duckMusic(0.32, 0.55);

    // Latido forte e rústico do Boca-preta-sertanejo ("AU! AU!")
    [0, 0.19].forEach((offset, idx) => {
      const s = t + offset;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const baseFreq = idx === 0 ? 340 : 380;
      osc.frequency.setValueAtTime(baseFreq * 0.72, s);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.38, s + 0.032);
      osc.frequency.exponentialRampToValueAtTime(145, s + 0.14);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(880, s);
      filter.Q.setValueAtTime(2.2, s);

      gain.gain.setValueAtTime(0.0001, s);
      gain.gain.linearRampToValueAtTime(0.34, s + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, s + 0.15);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      osc.start(s);
      osc.stop(s + 0.16);

      this._playNoise({
        startOffset: offset,
        duration: 0.08,
        filterType: 'bandpass',
        freqStart: 1200,
        freqEnd: 520,
        q: 1.4,
        volume: 0.12,
      });
    });
  }
}
