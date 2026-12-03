/**
 * CyberTruck GPS - voice prompts (in the UI language) and alert tones.
 *
 * Default voice: Android TextToSpeech through the bridge (Web Speech API as a
 * fallback). Optional recorded voice packs are NOT shipped in this repo. If you
 * add your own (window.CT_VOICE_PACKS or MP3 files), only the chosen pack is
 * loaded on demand and played through Web Audio with a gain stage.
 *
 * Phrases are built from clip keys, e.g. ['d300', 'right', 'lane_right'].
 * If a clip is missing (or voice = 'system') the full sentence is spoken
 * with Android TextToSpeech through the bridge, or the Web Speech API.
 */
'use strict';

const CT_VOICE_KEYS = ['arrive', 'calc', 'd100', 'd1000', 'd200', 'd2000', 'd300', 'd500', 'end_left', 'end_right', 'exit', 'exit_left', 'exit_right', 'fork_left', 'fork_right', 'gps_lost', 'lane_center', 'lane_left', 'lane_right', 'left', 'lim100', 'lim110', 'lim120', 'lim30', 'lim40', 'lim50', 'lim60', 'lim70', 'lim80', 'lim90', 'merge', 'now', 'offroute', 'onramp', 'overspeed', 'radar', 'rb', 'rb1', 'rb2', 'rb3', 'rb4', 'rb5', 'rb6', 'rb_exit', 'reroute', 'rest4', 'rest45', 'right', 'services', 'sharp_left', 'sharp_right', 'slight_left', 'slight_right', 'start', 'straight', 'then', 'uturn', 'voice_on'];

class CtAudio {
  constructor() {
    this.muted = !!CtSettings.get('muted');
    this.voice = CtSettings.get('voice') || 'system';
    if ((this.voice === 'male' || this.voice === 'female') && !CtAudio.hasPacks()) this.voice = 'system';
    this.ctx = null;
    this.master = null;
    this.buffers = {};          // pack -> { key: AudioBuffer }
    this.decoding = {};
    this.current = [];          // playing sources
    this.playingUntil = 0;
    this.playingPriority = 0;
    CtNative.setRobotVoice(this.voice === 'robot');
  }

  /** Must be called from a user gesture before Web Audio can play. */
  unlock() {
    try {
      if (!this.ctx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        this.ctx = new Ctx({ latencyHint: 'playback' });
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -20;
        comp.knee.value = 8;
        comp.ratio.value = 8;
        comp.attack.value = 0.003;
        comp.release.value = 0.2;
        this.master = this.ctx.createGain();
        this.master.gain.value = 1;
        this.master.connect(comp).connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      if (this.usesClips()) this.preload(this.packName());
    } catch (e) { /* no audio */ }
  }

  static hasPacks() { return !!window.CT_VOICE_PACKS && Object.keys(window.CT_VOICE_PACKS).length > 0; }

  packName(voice = this.voice) {
    return voice === 'female' ? 'female' : 'male';
  }

  /** Recorded clips are Spanish: other UI languages speak with the phone's TTS in that language. */
  usesClips() { return this.voice !== 'system' && (!window.CtI18n || CtI18n.lang === 'es'); }

  clipUrl(pack, key) {
    const base = (CT_CONFIG.assetHost || '.').replace(/\/$/, '');
    return `${base}/voice/${pack}/${key}.mp3`;
  }

  /** Loads the chosen voice only (58 small MP3 files), a few at a time. */
  async preload(pack) {
    if (!this.ctx || this.buffers[pack] || this.decoding[pack]) return;
    if (!this.usesClips()) return;
    // Build without the new Java host: clips are embedded as base64 in js/voice-*.js
    const embedded = (window.CT_VOICE_PACKS || {})[pack];
    if (embedded) {
      this.decoding[pack] = true;
      const out = {};
      await Promise.all(Object.keys(embedded).map(async (k) => {
        try {
          const bin = atob(embedded[k]);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          out[k] = await this.ctx.decodeAudioData(bytes.buffer);
        } catch (e) { /* falls back to TTS */ }
      }));
      Object.keys(this.buffers).forEach((p) => { if (p !== pack) delete this.buffers[p]; });
      this.buffers[pack] = out;
      this.decoding[pack] = false;
      return;
    }
    this.decoding[pack] = true;
    const out = {};
    const queue = CT_VOICE_KEYS.slice();
    const worker = async () => {
      while (queue.length) {
        const k = queue.shift();
        try {
          const res = await fetch(this.clipUrl(pack, k));
          if (!res.ok) continue;
          out[k] = await this.ctx.decodeAudioData(await res.arrayBuffer());
        } catch (e) { /* missing clip: that phrase falls back to TTS */ }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    this.buffers[pack] = out;
    this.decoding[pack] = false;
    // free the other voice
    Object.keys(this.buffers).forEach((p) => { if (p !== pack) delete this.buffers[p]; });
  }

  hasClips(keys) {
    const b = this.buffers[this.packName()];
    return !!(b && keys.length && keys.every((k) => b[k]));
  }

  tone(freq, durationS, startOffsetS = 0, type = 'sine', gain = 0.12) {
    if (this.muted || !this.ctx) return;
    const t0 = this.ctx.currentTime + startOffsetS;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + durationS);
    osc.connect(g).connect(this.master || this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + durationS + 0.02);
  }

  chime() {
    this.tone(880, 0.15);
    this.tone(1320, 0.22, 0.12);
  }

  /** Short "ding" before a maneuver prompt, like car navigators. */
  ding() { this.tone(1046, 0.18, 0, 'sine', 0.1); }

  cameraBeep() {
    for (let i = 0; i < 3; i++) this.tone(1500, 0.09, i * 0.16, 'square', 0.09);
  }

  alarm() {
    for (let i = 0; i < 4; i++) this.tone(i % 2 ? 660 : 990, 0.18, i * 0.2, 'sawtooth', 0.08);
  }

  /** Builds the voice chain for one clip: gain (+ robot effect) -> master. */
  chain(dest) {
    const vol = Math.min(2.5, Math.max(0.6, Number(CtSettings.get('voiceVolume')) || 1.6));
    const g = this.ctx.createGain();
    // the male take is ~2 dB quieter than the female one after normalisation
    g.gain.value = vol * (this.packName() === 'male' ? 1.26 : 1);
    g.connect(dest);
    if (this.voice !== 'robot') return { input: g, extra: [] };
    // Robot: ring modulator + short metallic comb filter.
    const input = this.ctx.createGain();
    const ring = this.ctx.createGain();
    ring.gain.value = 0;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 52;
    lfo.connect(ring.gain);
    lfo.start();
    const dry = this.ctx.createGain();
    dry.gain.value = 0.35;
    const delay = this.ctx.createDelay(0.05);
    delay.delayTime.value = 0.009;
    const fb = this.ctx.createGain();
    fb.gain.value = 0.45;
    input.connect(ring);
    input.connect(dry);
    ring.connect(delay);
    delay.connect(fb).connect(delay);
    ring.connect(g);
    delay.connect(g);
    dry.connect(g);
    return { input, extra: [lfo] };
  }

  /**
   * Speaks a sequence of clips. text = full sentence for the TTS fallback.
   * priority: 2 = maneuver/radar (interrupts), 1 = info (waits if busy).
   */
  say(keys, text, { priority = 2, tail = '' } = {}) {
    if (this.muted) return;
    const now = this.ctx ? this.ctx.currentTime : 0;
    if (this.ctx && now < this.playingUntil && priority < this.playingPriority) return;
    if (CtNative.isInCall()) return;   // never talk over a phone call
    if (this.usesClips() && this.ctx && this.hasClips(keys)) {
      if (!CtNative.duck(true)) return;   // audio focus refused (call / alarm): stay silent
      this.stop();
      if (this.ctx.state === 'suspended') this.ctx.resume();
      const bufs = this.buffers[this.packName()];
      const rate = this.voice === 'robot' ? 0.95 : 1;
      let t = this.ctx.currentTime + 0.05;
      keys.forEach((k, i) => {
        const b = bufs[k];
        const src = this.ctx.createBufferSource();
        src.buffer = b;
        src.playbackRate.value = rate;
        const c = this.chain(this.master);
        src.connect(c.input);
        src.start(t);
        src.onended = () => c.extra.forEach((o) => { try { o.stop(); } catch (e) { /* */ } });
        this.current.push(src);
        t += b.duration / rate + (i < keys.length - 1 ? 0.06 : 0);
      });
      this.playingUntil = t;
      this.playingPriority = priority;
      // focus was taken above: release it when the prompt ends
      clearTimeout(this.duckTimer);
      this.duckTimer = setTimeout(() => CtNative.duck(false), Math.max(0, (t - this.ctx.currentTime) * 1000 + 350));
      if (tail && CtSettings.get('speakStreetNames')) {
        setTimeout(() => this.tts(tail), Math.max(0, (t - this.ctx.currentTime) * 1000 + 100));
      }
      return;
    }
    this.tts(tail && CtSettings.get('speakStreetNames') ? `${text} ${tail}` : text);
  }

  /** Free text (no clip available): system TTS. */
  speak(text) {
    if (this.muted || !text) return;
    this.tts(text);
  }

  tts(text) {
    if (this.muted || !text) return;
    if (CtNative.speak(text)) return;
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = (window.CtI18n && CtI18n.TAGS[CtI18n.lang]) || 'es-ES';
        u.volume = 1;
        u.pitch = this.voice === 'robot' ? 0.7 : (this.voice === 'female' ? 1.15 : 1.0);
        u.rate = 1.0;
        window.speechSynthesis.speak(u);
      } catch (e) { /* speech unavailable */ }
    }
  }

  stop() {
    this.current.forEach((s) => { try { s.stop(); } catch (e) { /* */ } });
    this.current = [];
    this.playingUntil = 0;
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

  /** Cycles male -> female -> robot -> system. Returns the new voice. */
  setVoice(v) {
    this.voice = v;
    CtSettings.set('voice', v);
    CtSettings.set('robotVoice', v === 'robot');
    CtNative.setRobotVoice(v === 'robot');
    if (this.ctx && this.usesClips()) this.preload(this.packName());
    return v;
  }

  cycleVoice() {
    const order = CtAudio.hasPacks() ? ['male', 'female', 'robot', 'system'] : ['system', 'robot'];
    return this.setVoice(order[(order.indexOf(this.voice) + 1) % order.length]);
  }

  static voiceLabel(v) {
    return { male: 'HOMBRE', female: 'MUJER', robot: 'ROBOT', system: 'SISTEMA' }[v] || 'VOZ';
  }
}

window.ctAudio = new CtAudio();
