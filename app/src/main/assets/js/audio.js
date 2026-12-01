/**
 * CyberTruck GPS - voice prompts (Spanish) and alert tones.
 * Uses Android TextToSpeech through the bridge, or the Web Speech API in a browser.
 */
'use strict';

class CtAudio {
  constructor() {
    this.muted = !!CtSettings.get('muted');
    this.robotVoice = !!CtSettings.get('robotVoice');
    this.ctx = null;
    CtNative.setRobotVoice(this.robotVoice);
  }

  /** Must be called from a user gesture before Web Audio can play. */
  unlock() {
    try {
      if (!this.ctx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) this.ctx = new Ctx();
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    } catch (e) { /* no audio */ }
  }

  tone(freq, durationS, startOffsetS = 0, type = 'sine', gain = 0.08) {
    if (this.muted || !this.ctx) return;
    const t0 = this.ctx.currentTime + startOffsetS;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + durationS);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + durationS + 0.02);
  }

  chime() {
    this.tone(880, 0.15);
    this.tone(1320, 0.22, 0.12);
  }

  cameraBeep() {
    for (let i = 0; i < 3; i++) this.tone(1500, 0.09, i * 0.16, 'square', 0.06);
  }

  alarm() {
    for (let i = 0; i < 4; i++) this.tone(i % 2 ? 660 : 990, 0.18, i * 0.2, 'sawtooth', 0.05);
  }

  speak(text) {
    if (this.muted || !text) return;
    if (CtNative.speak(text)) return;
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'es-ES';
        u.pitch = this.robotVoice ? 0.7 : 1.0;
        u.rate = this.robotVoice ? 1.05 : 1.0;
        window.speechSynthesis.speak(u);
      } catch (e) { /* speech unavailable */ }
    }
  }

  stop() {
    CtNative.stopSpeech();
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    CtSettings.set('muted', this.muted);
    if (this.muted) this.stop();
    return this.muted;
  }

  toggleRobotVoice() {
    this.robotVoice = !this.robotVoice;
    CtSettings.set('robotVoice', this.robotVoice);
    CtNative.setRobotVoice(this.robotVoice);
    return this.robotVoice;
  }
}

window.ctAudio = new CtAudio();
