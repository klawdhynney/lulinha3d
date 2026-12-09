/**
 * Sistema completo de efeitos sonoros procedurais via Web Audio API (offline-first).
 * Inclui SFX de ações (pulo, escorregão na terra, moedas, colisão, marco de 500m)
 * e paisagem sonora da fauna nordestina (vaca, jegue/jumento, carcará, bem-te-vi, asa-branca, sabiá).
 */
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.muted = false;
    this._lastAnimalAt = 0;
    this._lastBirdAt = 0;
    this._coinComboCount = 0;
    this._lastCoinAt = 0;
  }

  unlock() {
    this._ensureContext();
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.02);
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
      compressor.connect(this.ctx.destination);

      this.noiseBuffer = this._buildNoiseBuffer(this.ctx, 0.8);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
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

  playCoin() {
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

    // Clássico "blim-plim!" metálico brilhante de moeda dourada
    const notes = [
      { freq: 987.77 * pitchScale, offset: 0.0, dur: 0.085, vol: 0.14 },
      { freq: 1318.51 * pitchScale, offset: 0.055, dur: 0.24, vol: 0.16 },
    ];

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
  }

  playMilestone() {
    const ctx = this._ensureContext();
    if (!ctx) return;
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
      // Vaca berra forte assustada com o impacto e balança o chocalho!
      this.playCowBell();
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const formant = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(175, t);
      osc.frequency.linearRampToValueAtTime(220, t + 0.12);
      osc.frequency.exponentialRampToValueAtTime(98, t + 0.65);

      lfo.frequency.setValueAtTime(9.5, t);
      lfoGain.gain.setValueAtTime(6.0, t);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      formant.type = 'bandpass';
      formant.Q.setValueAtTime(2.2, t);
      formant.frequency.setValueAtTime(680, t);
      formant.frequency.exponentialRampToValueAtTime(300, t + 0.65);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.24, t + 0.04);
      gain.gain.setValueAtTime(0.20, t + 0.32);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.68);

      osc.connect(formant);
      formant.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      lfo.start(t);
      osc.stop(t + 0.70);
      lfo.stop(t + 0.70);
      return;
    }

    if (obsType === 'donkey') {
      // Jegue dá zurro agudo e forte de susto no choque
      const oscHi = ctx.createOscillator();
      const fHi = ctx.createBiquadFilter();
      const gHi = ctx.createGain();
      oscHi.type = 'sawtooth';
      oscHi.frequency.setValueAtTime(560, t);
      oscHi.frequency.linearRampToValueAtTime(820, t + 0.14);
      oscHi.frequency.exponentialRampToValueAtTime(140, t + 0.48);
      fHi.type = 'bandpass';
      fHi.Q.setValueAtTime(2.1, t);
      fHi.frequency.setValueAtTime(1150, t);
      fHi.frequency.exponentialRampToValueAtTime(480, t + 0.48);
      gHi.gain.setValueAtTime(0.0001, t);
      gHi.gain.linearRampToValueAtTime(0.20, t + 0.025);
      gHi.gain.exponentialRampToValueAtTime(0.0001, t + 0.50);
      oscHi.connect(fHi);
      fHi.connect(gHi);
      gHi.connect(this.master);
      oscHi.start(t);
      oscHi.stop(t + 0.52);
      return;
    }

    if (obsType === 'goat') {
      // Bode solta berrado agudo trêmulo ao levar trombada
      const osc = ctx.createOscillator();
      const vibrato = ctx.createOscillator();
      const vibGain = ctx.createGain();
      const formant = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(340, t);
      osc.frequency.linearRampToValueAtTime(410, t + 0.10);
      osc.frequency.exponentialRampToValueAtTime(245, t + 0.46);

      vibrato.frequency.setValueAtTime(32, t);
      vibGain.gain.setValueAtTime(32, t);
      vibrato.connect(vibGain);
      vibGain.connect(osc.frequency);

      formant.type = 'bandpass';
      formant.Q.setValueAtTime(2.2, t);
      formant.frequency.setValueAtTime(1080, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.20, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);

      osc.connect(formant);
      formant.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      vibrato.start(t);
      osc.stop(t + 0.50);
      vibrato.stop(t + 0.50);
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
      const start = t + i * 0.065;
      const osc = ctx.createOscillator();
      const oscMod = ctx.createOscillator();
      const modGain = ctx.createGain();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      oscMod.frequency.setValueAtTime(freq * 1.41, start);
      modGain.gain.setValueAtTime(110, start);
      oscMod.connect(modGain);
      modGain.connect(osc.frequency);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.075, start + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);

      osc.connect(gain);
      gain.connect(this.master);
      osc.start(start);
      oscMod.start(start);
      osc.stop(start + 0.17);
      oscMod.stop(start + 0.17);
    });
  }

  playCowMoo(startled = false) {
    const now = performance.now();
    if (now - this._lastAnimalAt < 1650) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    this._lastAnimalAt = now;

    if (startled) {
      this.playCowBell();
    }

    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const formant = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    const baseF = startled ? 132 : 118;
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseF, t);
    osc.frequency.linearRampToValueAtTime(baseF * 1.24, t + 0.16);
    osc.frequency.linearRampToValueAtTime(baseF * 1.12, t + 0.42);
    osc.frequency.exponentialRampToValueAtTime(98, t + 0.68);

    lfo.frequency.setValueAtTime(5.5, t);
    lfoGain.gain.setValueAtTime(3.2, t);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    formant.type = 'bandpass';
    formant.Q.setValueAtTime(2.6, t);
    formant.frequency.setValueAtTime(360, t);
    formant.frequency.linearRampToValueAtTime(540, t + 0.2);
    formant.frequency.linearRampToValueAtTime(310, t + 0.68);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.17, t + 0.08);
    gain.gain.setValueAtTime(0.15, t + 0.42);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);

    osc.connect(formant);
    formant.connect(gain);
    gain.connect(this.master);

    osc.start(t);
    lfo.start(t);
    osc.stop(t + 0.74);
    lfo.stop(t + 0.74);
  }

  playGoatBleat() {
    const now = performance.now();
    if (now - this._lastAnimalAt < 1500) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    this._lastAnimalAt = now;

    // Berrado trêmulo típico de bode/cabrito nordestino ("Béééé!")
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const vibrato = ctx.createOscillator();
    const vibGain = ctx.createGain();
    const formant = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(295, t);
    osc.frequency.linearRampToValueAtTime(335, t + 0.14);
    osc.frequency.exponentialRampToValueAtTime(255, t + 0.42);

    vibrato.frequency.setValueAtTime(26, t);
    vibGain.gain.setValueAtTime(24, t);
    vibrato.connect(vibGain);
    vibGain.connect(osc.frequency);

    formant.type = 'bandpass';
    formant.Q.setValueAtTime(2.4, t);
    formant.frequency.setValueAtTime(980, t);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.13, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.44);

    osc.connect(formant);
    formant.connect(gain);
    gain.connect(this.master);

    osc.start(t);
    vibrato.start(t);
    osc.stop(t + 0.46);
    vibrato.stop(t + 0.46);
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

  playDonkeyBray() {
    const now = performance.now();
    if (now - this._lastAnimalAt < 1800) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    this._lastAnimalAt = now;

    // Zurro característico do jegue/jumento ("I-ÓÓ! I-ÓÓ!")
    const baseTime = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const cycleStart = baseTime + i * 0.34;

      // Parte aguda inspirada ("Iiii...")
      const oscHi = ctx.createOscillator();
      const fHi = ctx.createBiquadFilter();
      const gHi = ctx.createGain();
      oscHi.type = 'sawtooth';
      oscHi.frequency.setValueAtTime(520 - i * 35, cycleStart);
      oscHi.frequency.linearRampToValueAtTime(710 - i * 40, cycleStart + 0.11);
      fHi.type = 'bandpass';
      fHi.Q.setValueAtTime(2.4, cycleStart);
      fHi.frequency.setValueAtTime(1200, cycleStart);
      gHi.gain.setValueAtTime(0.0001, cycleStart);
      gHi.gain.linearRampToValueAtTime(0.11, cycleStart + 0.025);
      gHi.gain.exponentialRampToValueAtTime(0.0001, cycleStart + 0.14);
      oscHi.connect(fHi);
      fHi.connect(gHi);
      gHi.connect(this.master);
      oscHi.start(cycleStart);
      oscHi.stop(cycleStart + 0.15);

      // Parte grave ("...Óóó")
      const oStart = cycleStart + 0.13;
      const oscLo = ctx.createOscillator();
      const fLo = ctx.createBiquadFilter();
      const gLo = ctx.createGain();
      oscLo.type = 'sawtooth';
      oscLo.frequency.setValueAtTime(245 - i * 20, oStart);
      oscLo.frequency.exponentialRampToValueAtTime(135, oStart + 0.19);
      fLo.type = 'bandpass';
      fLo.Q.setValueAtTime(2.0, oStart);
      fLo.frequency.setValueAtTime(620, oStart);
      gLo.gain.setValueAtTime(0.0001, oStart);
      gLo.gain.linearRampToValueAtTime(0.13, oStart + 0.02);
      gLo.gain.exponentialRampToValueAtTime(0.0001, oStart + 0.21);
      oscLo.connect(fLo);
      fLo.connect(gLo);
      gLo.connect(this.master);
      oscLo.start(oStart);
      oscLo.stop(oStart + 0.22);
    }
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
      // Arrulho suave e nostálgico da Asa-Branca sertaneja
      const seq = [
        { f: 620, off: 0.0, dur: 0.18 },
        { f: 740, off: 0.17, dur: 0.20 },
        { f: 640, off: 0.36, dur: 0.24 },
        { f: 520, off: 0.59, dur: 0.30 },
      ];
      for (const n of seq) {
        const s = t + n.off;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.f * 0.96, s);
        osc.frequency.linearRampToValueAtTime(n.f, s + n.dur * 0.45);
        osc.frequency.linearRampToValueAtTime(n.f * 0.94, s + n.dur);
        gain.gain.setValueAtTime(0.0001, s);
        gain.gain.linearRampToValueAtTime(0.055, s + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, s + n.dur);
        osc.connect(gain);
        gain.connect(this.master);
        osc.start(s);
        osc.stop(s + n.dur + 0.02);
      }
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
}
