/**
 * Sistema de voz contextual do Lulinha em Português Brasileiro (Web Speech API).
 * - Voz infantil masculina (pitch elevado) com falas nordestinas leves.
 * - Cooldown anti-repetição e respeito a falas em andamento.
 * - Zero custo / sem APIs pagas.
 */
export class VoiceSystem {
  constructor() {
    this.muted = false;
    this._lastSpeakTime = 0;
    this._cooldownMs = 3500;
    this._supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
    this._ptVoice = null;

    if (this._supported) {
      this._loadVoice();
      window.speechSynthesis.onvoiceschanged = () => this._loadVoice();
    }
  }

  _loadVoice() {
    const voices = window.speechSynthesis.getVoices() || [];
    this._ptVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('pt-br')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('pt')) ||
      null;
  }

  setMuted(muted) {
    this.muted = muted;
    if (muted && this._supported) {
      window.speechSynthesis.cancel();
    }
  }

  speak(eventType, force = false) {
    if (this.muted || !this._supported) return;

    const now = performance.now();
    if (!force && (now - this._lastSpeakTime < this._cooldownMs || window.speechSynthesis.speaking)) {
      return;
    }

    const lines = {
      nearMiss: ['Eita!', 'Foi por pouco!'],
      jump: ['Uhuuu!', 'Bora!'],
      coinStreak: ['Oxente, que beleza!', 'Arretado!'],
      newRecord: ['Consegui! Bora!', 'Essa foi arretada!'],
      gameOver: ['Eita, tropecei!', 'Vamos tentar de novo!'],
    };

    const options = lines[eventType];
    if (!options || options.length === 0) return;

    const text = options[Math.floor(Math.random() * options.length)];
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'pt-BR';
    if (this._ptVoice) {
      utterance.voice = this._ptVoice;
    }
    // Tom infantil e ritmo animado
    utterance.pitch = eventType === 'newRecord' ? 1.45 : 1.35;
    utterance.rate = 1.08;
    utterance.volume = 0.85;

    this._lastSpeakTime = now;
    if (force) {
      window.speechSynthesis.cancel();
    }
    window.speechSynthesis.speak(utterance);
  }
}

