// audio.js — zero-asset Web Audio procedural synth: pin clank, voltage hum,
// snap crack, klaxon, bassline. No audio files, no network. Lazily created on
// the first user gesture (autoplay policy); silent in headless capture.
export function createAudio() {
  const audio = {
    ctx: null,
    humOsc: null,
    humGain: null,
    muted: false,
    init() {
      if (this.ctx) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        // Low voltage hum bed (very quiet) while playing.
        this.humOsc = this.ctx.createOscillator();
        this.humOsc.type = 'sawtooth';
        this.humOsc.frequency.value = 55;
        this.humGain = this.ctx.createGain();
        this.humGain.gain.value = 0.0;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 220;
        this.humOsc.connect(lp);
        lp.connect(this.humGain);
        this.humGain.connect(this.ctx.destination);
        this.humOsc.start();
      } catch {
        this.ctx = null;
      }
    },
    setHum(level) {
      if (this.ctx && this.humGain) {
        this.humGain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.1);
      }
    },
    blip(freq, dur, type, gain) {
      if (!this.ctx || this.muted) return;
      try {
        const t = this.ctx.currentTime;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(freq, t);
        o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * 0.6), t + dur);
        g.gain.setValueAtTime(gain || 0.12, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.connect(g);
        g.connect(this.ctx.destination);
        o.start(t);
        o.stop(t + dur + 0.02);
      } catch { /* audio is cosmetic */ }
    },
    noise(dur, gain, freq) {
      if (!this.ctx || this.muted) return;
      try {
        const t = this.ctx.currentTime;
        const len = Math.floor(this.ctx.sampleRate * dur);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const flt = this.ctx.createBiquadFilter();
        flt.type = 'highpass';
        flt.frequency.value = freq || 800;
        const g = this.ctx.createGain();
        g.gain.value = gain || 0.2;
        src.connect(flt);
        flt.connect(g);
        g.connect(this.ctx.destination);
        src.start(t);
      } catch { /* audio is cosmetic */ }
    },
    clank() { this.blip(220, 0.09, 'square', 0.14); this.blip(440, 0.05, 'square', 0.08); },
    snap() { this.noise(0.16, 0.3, 1200); this.blip(180, 0.12, 'sawtooth', 0.18); },
    whoosh() { this.noise(0.14, 0.12, 500); },
    klaxon() { this.blip(520, 0.16, 'square', 0.12); setTimeout(() => this.blip(392, 0.16, 'square', 0.12), 170); },
    telegraph() { this.blip(660, 0.07, 'triangle', 0.1); },
    ram() { this.noise(0.2, 0.16, 300); },
    lob() { this.blip(300, 0.12, 'sine', 0.1); },
    thud() { this.blip(90, 0.15, 'sine', 0.2); },
    surge() { this.blip(980, 0.1, 'sawtooth', 0.12); },
  };
  return audio;
}
