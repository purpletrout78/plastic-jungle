const clamp01 = (x: number) => Math.max(0, Math.min(1, Number.isFinite(x) ? x : 0));
const clampPan = (x: number) => (Number.isFinite(x) ? Math.max(-1, Math.min(1, x)) : 0);
const SOFT_SFX_VOICES = 40;
const MAX_SFX_VOICES = 56;

/** Every sound is synthesised here: no samples, no licences, nothing to download. */
export class Sound {
  ctx: AudioContext | null = null; private out!: GainNode; private sfx!: GainNode; private mus!: GainNode; private amb!: GainNode; private noise!: AudioBuffer; private last: Record<string, number> = {}; volume = 0.8; music = 0.5; muted = false; heat = 0; playing = true; private next = 0; private beat = 0; private timer: ReturnType<typeof setInterval> | null = null;
  private rot: { g: GainNode; o: OscillatorNode } | null = null;
  private bed: { wind: GainNode; creek: GainNode; rain: GainNode } | null = null;
  private eng: { g: GainNode; saw: OscillatorNode; sub: OscillatorNode; lp: BiquadFilterNode } | null = null;
  private ambActive = false; private ambHeat = 0; private creekLvl = 0; private rainLvl = 0; private nextChirp = 0;
  private voices = 0;
  start() {
    if (this.ctx) {
      if (this.ctx.state === 'closed') {
        if (this.timer !== null) { clearInterval(this.timer); this.timer = null; }
        this.ctx = null; this.rot = null; this.bed = null; this.eng = null;
        this.voices = 0; this.last = {};
      } else {
        if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => { /* ignore */ });
        return;
      }
    }
    try {
      const c = (this.ctx = new AudioContext()), comp = c.createDynamicsCompressor();
      this.voices = 0; this.last = {};
      this.out = c.createGain(); this.sfx = c.createGain(); this.mus = c.createGain(); this.amb = c.createGain(); this.amb.gain.value = 1;
      comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2;
      this.sfx.connect(this.out); this.mus.connect(this.out); this.amb.connect(this.out); this.out.connect(comp); comp.connect(c.destination);
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.next = c.currentTime + 0.2; this.nextChirp = c.currentTime + 1.2 + Math.random() * 1.8; this.level();
      // Continuous helicopter rotor loop.
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), o = c.createOscillator(); s.buffer = this.noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = 0; o.type = 'square'; o.frequency.value = 13; const am = c.createGain(); am.gain.value = 0.5; o.connect(am.gain); s.connect(f); f.connect(am); am.connect(g); g.connect(this.sfx); s.start(); o.start(); this.rot = { g, o };
      // Continuous ambient garden & rain beds (grass wind, creek babble, rain patter).
      const loop = (offset: number, filter: BiquadFilterNode, extra?: BiquadFilterNode) => {
        const src = c.createBufferSource(), lg = c.createGain();
        src.buffer = this.noise; src.loop = true; lg.gain.value = 0;
        src.connect(filter); if (extra) { filter.connect(extra); extra.connect(lg); } else filter.connect(lg);
        lg.connect(this.amb); src.start(0, offset); return lg;
      };
      const lfo = (freq: number, depth: number, target: AudioParam) => {
        const lo = c.createOscillator(), lg = c.createGain();
        lo.type = 'sine'; lo.frequency.value = freq; lg.gain.value = depth; lo.connect(lg); lg.connect(target); lo.start();
      };
      const wf = c.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 420; wf.Q.value = 0.9; lfo(0.18, 115, wf.frequency);
      const cf = c.createBiquadFilter(); cf.type = 'bandpass'; cf.frequency.value = 1400; cf.Q.value = 1.8; lfo(1.7, 280, cf.frequency);
      const rf = c.createBiquadFilter(); rf.type = 'bandpass'; rf.frequency.value = 2600; rf.Q.value = 0.5;
      const rs = c.createBiquadFilter(); rs.type = 'highshelf'; rs.frequency.value = 4600; rs.gain.value = -5;
      this.bed = { wind: loop(0, wf), creek: loop(0.63, cf), rain: loop(1.27, rf, rs) };
      if (this.ambActive) this.ambience(this.creekLvl, this.ambHeat, this.rainLvl, true);
      // Continuous tank engine & tread rumble.
      const saw = c.createOscillator(), lp = c.createBiquadFilter(), sawG = c.createGain();
      const sub = c.createOscillator(), subG = c.createGain(), tg = c.createGain();
      saw.type = 'sawtooth'; saw.frequency.value = 46; lp.type = 'lowpass'; lp.frequency.value = 140; lp.Q.value = 1.4; sawG.gain.value = 0.65;
      sub.type = 'sine'; sub.frequency.value = 32; subG.gain.value = 0.55; tg.gain.value = 0;
      saw.connect(lp); lp.connect(sawG); sawG.connect(tg); sub.connect(subG); subG.connect(tg); tg.connect(this.sfx);
      saw.start(); sub.start(); this.eng = { g: tg, saw, sub, lp };
      if (this.timer !== null) clearInterval(this.timer);
      this.timer = setInterval(() => this.tick(), 60);
    } catch {
      if (this.timer !== null) { clearInterval(this.timer); this.timer = null; }
      try { void this.ctx?.close(); } catch { /* ignore */ }
      this.ctx = null; this.rot = null; this.bed = null; this.eng = null;
      this.voices = 0; this.last = {};
    }
  }
  level() {
    const c = this.ctx; if (!c || c.state === 'closed' || !this.out || !this.mus) return;
    const t = c.currentTime;
    this.out.gain.setTargetAtTime(this.muted ? 0 : clamp01(this.volume), t, 0.03);
    this.mus.gain.setTargetAtTime(clamp01(this.music) * 0.5, t, 0.1);
  }
  rotor(v: number) {
    const c = this.ctx; if (!this.rot || !c || c.state === 'closed') return;
    this.rot.g.gain.setTargetAtTime(clamp01(v) * 0.5, c.currentTime, 0.15);
  }
  ambience(creekNear: number, heat: number, rainLevel: number, active: boolean): void {
    const k = clamp01(creekNear), h = clamp01(heat), r = clamp01(rainLevel);
    this.ambActive = active; this.creekLvl = k; this.ambHeat = h; this.rainLvl = r;
    const c = this.ctx; if (!c || c.state === 'closed' || !this.bed) return;
    const t = c.currentTime;
    this.bed.wind.gain.setTargetAtTime(active ? 0.16 * (1 - 0.4 * h) : 0, t, 0.25);
    this.bed.creek.gain.setTargetAtTime(active ? 0.22 * k : 0, t, 0.22);
    this.bed.rain.gain.setTargetAtTime(active ? 0.1 * r : 0, t, 0.35);
  }
  tank(v: number, moving: boolean): void {
    const c = this.ctx; if (!this.eng || !c || c.state === 'closed') return;
    const t = c.currentTime, lv = clamp01(v), rev = moving && lv > 0.01;
    this.eng.g.gain.setTargetAtTime(lv * (rev ? 0.34 : 0.22), t, 0.14);
    this.eng.saw.frequency.setTargetAtTime(rev ? 68 : 46, t, 0.18);
    this.eng.sub.frequency.setTargetAtTime(rev ? 44 : 32, t, 0.18);
    this.eng.lp.frequency.setTargetAtTime(rev ? 220 : 140, t, 0.18);
  }
  private tone(f: number, t: number, len: number, g: number, type: OscillatorType = 'triangle', to = f, cut = 0, bus = this.sfx, pan = 0) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    if (!Number.isFinite(f) || f <= 0 || !Number.isFinite(len) || len <= 0.001 || !Number.isFinite(g) || g <= 0) return;
    const pk = Math.max(0.0002, Math.min(2, g)), isSfx = bus === this.sfx;
    if (isSfx && (this.voices >= MAX_SFX_VOICES || (this.voices >= SOFT_SFX_VOICES && pk < 0.12))) return;
    const nyq = c.sampleRate * 0.5, st = Number.isFinite(t) ? Math.max(0, t) : c.currentTime;
    const f0 = Math.min(nyq, Math.max(20, f)), f1 = Number.isFinite(to) && to > 0 ? Math.min(nyq, Math.max(20, to)) : f0;
    const pVal = clampPan(pan);
    const o = c.createOscillator(), a = c.createGain();
    let b: BiquadFilterNode | null = null, p: StereoPannerNode | null = null;
    o.type = type;
    o.frequency.setValueAtTime(f0, st);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, st + len);
    a.gain.setValueAtTime(0.0001, st);
    a.gain.exponentialRampToValueAtTime(pk, st + Math.min(0.008, len / 4));
    a.gain.exponentialRampToValueAtTime(0.0001, st + len);
    let n: AudioNode = a;
    o.connect(a);
    if (Number.isFinite(cut) && cut > 0) {
      b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = Math.min(nyq, Math.max(20, cut));
      n.connect(b); n = b;
    }
    if (pVal !== 0) {
      p = c.createStereoPanner(); p.pan.value = pVal;
      n.connect(p); n = p;
    }
    n.connect(bus);
    let done = false, counted = false;
    const clean = () => {
      if (done) return; done = true;
      o.onended = null;
      try { o.disconnect(); } catch { /* ignore */ }
      try { a.disconnect(); } catch { /* ignore */ }
      if (b) try { b.disconnect(); } catch { /* ignore */ }
      if (p) try { p.disconnect(); } catch { /* ignore */ }
      if (counted && this.voices > 0) this.voices--;
    };
    o.onended = clean;
    try {
      o.start(st);
      o.stop(st + len + 0.02);
      if (isSfx) { this.voices++; counted = true; }
    } catch { clean(); }
  }
  private hiss(t: number, len: number, g: number, f: number, to = f, type: BiquadFilterType = 'bandpass', bus = this.sfx, pan = 0) {
    const c = this.ctx; if (!c || c.state !== 'running' || !this.noise) return;
    if (!Number.isFinite(f) || f <= 0 || !Number.isFinite(len) || len <= 0.001 || !Number.isFinite(g) || g <= 0) return;
    const pk = Math.max(0.0002, Math.min(2, g)), isSfx = bus === this.sfx;
    if (isSfx && (this.voices >= MAX_SFX_VOICES || (this.voices >= SOFT_SFX_VOICES && pk < 0.12))) return;
    const nyq = c.sampleRate * 0.5, st = Number.isFinite(t) ? Math.max(0, t) : c.currentTime;
    const f0 = Math.min(nyq, Math.max(30, f)), f1 = Number.isFinite(to) && to > 0 ? Math.min(nyq, Math.max(30, to)) : f0;
    const pVal = clampPan(pan);
    const s = c.createBufferSource(), b = c.createBiquadFilter(), a = c.createGain();
    let p: StereoPannerNode | null = null;
    s.buffer = this.noise; s.loop = true;
    b.type = type;
    b.frequency.setValueAtTime(f0, st);
    if (f1 !== f0) b.frequency.exponentialRampToValueAtTime(f1, st + len);
    a.gain.setValueAtTime(0.0001, st);
    a.gain.linearRampToValueAtTime(pk, st + Math.min(0.002, len / 4));
    a.gain.exponentialRampToValueAtTime(0.0001, st + len);
    s.connect(b); b.connect(a);
    let n: AudioNode = a;
    if (pVal !== 0) {
      p = c.createStereoPanner(); p.pan.value = pVal;
      n.connect(p); n = p;
    }
    n.connect(bus);
    let done = false, counted = false;
    const clean = () => {
      if (done) return; done = true;
      s.onended = null;
      try { s.disconnect(); } catch { /* ignore */ }
      try { b.disconnect(); } catch { /* ignore */ }
      try { a.disconnect(); } catch { /* ignore */ }
      if (p) try { p.disconnect(); } catch { /* ignore */ }
      if (counted && this.voices > 0) this.voices--;
    };
    s.onended = clean;
    try {
      const offset = this.noise.duration > 0 ? Math.random() * this.noise.duration : 0;
      s.start(st, offset);
      s.stop(st + len + 0.02);
      if (isSfx) { this.voices++; counted = true; }
    } catch { clean(); }
  }
  /** `near` is 1 beside the listener and 0 out of earshot; `pan` runs from -1 to 1. */
  fx(n: string, near = 1, pan = 0, v = 0) {
    const c = this.ctx; if (!c || c.state !== 'running' || !Number.isFinite(near) || near < 0.04) return;
    const t = c.currentTime, gap = ({ rifle: 0.04, mg: 0.06, gun: 0.1, flame: 0.09, bite: 0.07, squish: 0.05, boom: 0.06, crack: 0.05, step: 0.12, whistle: 0.45, whiz: 0.14, radio: 0.25 } as Record<string, number>)[n] ?? 0.03;
    const prev = this.last[n] ?? -Infinity;
    if (t - prev < gap) return;
    this.last[n] = t;
    const j = 0.93 + Math.random() * 0.14, nr = clamp01(near), g = nr * nr, pn = clampPan(pan);
    const T = (f: number, l: number, a: number, ty?: OscillatorType, to?: number, cut?: number, d = 0) => this.tone(f, t + d, l, a, ty, to, cut, this.sfx, pn), H = (l: number, a: number, f: number, to?: number, ty?: BiquadFilterType, d = 0) => this.hiss(t + d, l, a, f, to, ty, this.sfx, pn);
    switch (n) {
      case 'myrifle': H(0.13, 0.5, 2600 * j, 500); T(190 * j, 0.1, 0.42, 'triangle', 60); H(0.03, 0.3, 6000, 4000, 'highpass'); break;
      case 'rifle': H(0.11, 0.3 * g, 1900 * j, 400); T(160 * j, 0.07, 0.16 * g, 'triangle', 60); break;
      case 'mg': case 'gun': H(0.08, 0.3 * g, 1300 * j, 400); T(120 * j, 0.07, 0.22 * g, 'square', 60, 700); break;
      case 'myshotgun': case 'shotgun': { const q = n === 'myshotgun' ? 1 : g * 0.7; H(0.3, 0.95 * q, 1900 * j, 160, 'lowpass'); H(0.05, 0.4 * q, 5200, 3000, 'highpass'); T(110 * j, 0.24, 0.7 * q, 'triangle', 34); T(520, 0.04, 0.14 * q, 'square', 360, 2400, 0.34); T(760, 0.05, 0.15 * q, 'square', 520, 2600, 0.46); break; }
      case 'mysniper': case 'sniper': { const q = n === 'mysniper' ? 1 : g * 0.8; H(0.07, 0.7 * q, 5200 * j, 1800, 'highpass'); H(0.7, 0.55 * q, 1500, 180, 'lowpass'); T(150 * j, 0.3, 0.6 * q, 'triangle', 36); T(900, 0.04, 0.12 * q, 'square', 640, 3000, 0.55); T(1200, 0.05, 0.12 * q, 'square', 900, 3000, 0.72); break; }
      case 'head': T(1320, 0.05, 0.18, 'triangle', 1320, 5000); T(1980, 0.09, 0.18, 'triangle', 1980, 6000, 0.05); T(2640, 0.16, 0.14, 'triangle', 2640, 7000, 0.1); break;
      case 'mine': T(320, 0.05, 0.2 * g, 'square', 240, 1600); T(980, 0.07, 0.14 * g, 'square', 980, 3000, 0.12); T(980, 0.07, 0.14 * g, 'square', 980, 3000, 0.26); break;
      case 'mypistol': case 'pistol': { const q = n === 'mypistol' ? 1 : g * 0.6; H(0.09, 0.5 * q, 3200 * j, 700); T(260 * j, 0.09, 0.34 * q, 'triangle', 70); H(0.02, 0.25 * q, 7000, 4500, 'highpass'); break; }
      case 'mysmg': case 'smg': { const q = n === 'mysmg' ? 1 : g * 0.6; H(0.06, 0.36 * q, 3600 * j, 900); T(230 * j, 0.05, 0.26 * q, 'triangle', 90); break; }
      case 'ram': T(110 * j, 0.22, 0.75 * g, 'sine', 38); H(0.16, 0.55 * g, 1700 * j, 260); T(300 * j, 0.16, 0.2 * g, 'sawtooth', 120, 1100, 0.03); break;
      case 'hoof': T(92 * j, 0.07, 0.34 * g, 'sine', 46); H(0.05, 0.13 * g, 900 * j, 260); break;
      case 'swing': H(0.14, 0.3 * g, 900 * j, 2600); break;
      case 'bash': T(150 * j, 0.14, 0.6 * g, 'sine', 50); H(0.07, 0.5 * g, 2600 * j, 700); T(720 * j, 0.05, 0.2 * g, 'square', 320, 2600); break;
      case 'level': [0, 5, 9, 12].forEach((s, i) => T(523 * 2 ** (s / 12), 0.12, 0.15, 'square', undefined, 2600, i * 0.055)); break;
      case 'rocket': H(0.55, 0.45 * g, 900, 2600); T(130, 0.2, 0.3 * g, 'sawtooth', 50, 600); break;
      case 'cannon': H(0.4, 0.7 * g, 1200, 90, 'lowpass'); T(120, 0.35, 0.6 * g, 'sine', 32); break;
      case 'mortar': T(210, 0.16, 0.5 * g, 'sine', 70); H(0.12, 0.25 * g, 700); break;
      case 'throw': H(0.16, 0.2 * g, 700, 1900); break;
      case 'boom': H(0.75, 0.85 * g, 1100, 60, 'lowpass'); T(95, 0.6, 0.7 * g, 'sine', 26); H(0.3, 0.22 * g, 3000, 700, 'bandpass', 0.05); break;
      case 'flame': H(0.2, 0.25 * g, 700 * j, 420); break;
      case 'bite': H(0.05, 0.22 * g, 3200 * j, 1500); T(330 * j, 0.05, 0.08 * g, 'square', 180, 1400); break;
      case 'squish': H(0.14, 0.3 * g, 1500 * j, 300); T(420 * j, 0.12, 0.12 * g, 'sawtooth', 90, 1300); if (v) { T(90, 0.5, 0.4 * g, 'sawtooth', 35, 500); } break;
      case 'crack': T(900 * j, 0.04, 0.16 * g, 'square', 400, 2600); T(620 * j, 0.06, 0.14 * g, 'square', 300, 2200, 0.05); break;
      case 'step': if (v === 1) { H(0.11, 0.16 * g, 1800 * j, 600, 'bandpass'); H(0.045, 0.06 * g, 3400 * j, 1600, 'highpass', 0.012); } else { H(0.05, 0.11 * g, 650 * j, 480 * j, 'bandpass'); } break;
      case 'whistle': T(920 * j, 0.48, 0.22 * g, 'triangle', 310 * j, 2200); H(0.42, 0.04 * g, 1100 * j, 420, 'bandpass'); break;
      case 'whiz': H(0.08, 0.24 * g, 3200 * j, 900, 'bandpass'); H(0.025, 0.16 * g, 5200 * j, 3400, 'highpass'); break;
      case 'radio': H(0.055, 0.18 * g, 2400, 2100, 'bandpass'); T(1450, 0.025, 0.14 * g, 'square', 1450, 3200, 0.015); break;
      case 'hit': T(1500, 0.045, 0.13, 'square', 1200, 4000); break;
      case 'kill': T(1100, 0.06, 0.16, 'square', 1100, 4000); T(1650, 0.1, 0.16, 'square', 1650, 4000, 0.06); break;
      case 'hurt': T(210 * j, 0.16, 0.34, 'sawtooth', 80, 900); H(0.08, 0.2, 800); break;
      case 'down': T(390, 0.9, 0.3, 'sawtooth', 50, 1100); break;
      case 'click': T(1700, 0.03, 0.1, 'square', 1200, 3000); break;
      case 'reload': T(700, 0.04, 0.12, 'square', 500, 2500); T(1000, 0.05, 0.14, 'square', 700, 3000, 0.12); break;
      case 'ui': T(620, 0.06, 0.1); T(930, 0.08, 0.08, 'triangle', 930, 0, 0.04); break;
      case 'no': T(170, 0.13, 0.18, 'square', 125, 900); break;
      case 'buy': [0, 4, 7].forEach((s, i) => T(440 * 2 ** (s / 12), 0.13, 0.12, 'triangle', undefined, 0, i * 0.05)); break;
      case 'order': T(784, 0.07, 0.12, 'square', 784, 2600); T(1046, 0.1, 0.12, 'square', 1046, 2600, 0.08); break;
      case 'deploy': [0, 0, 7].forEach((s, i) => T(392 * 2 ** (s / 12), 0.11, 0.14, 'sawtooth', undefined, 1800, i * 0.09)); break;
      case 'take': [0, 4, 7, 12].forEach((s, i) => T(392 * 2 ** (s / 12), 0.24, 0.16, 'sawtooth', undefined, 2200, i * 0.1)); break;
      case 'lose': [7, 3, 0].forEach((s, i) => T(294 * 2 ** (s / 12), 0.26, 0.16, 'sawtooth', undefined, 1400, i * 0.13)); break;
      case 'swarm': for (let i = 0; i < 9; i++) H(0.07, 0.22, 2400 + (i % 3) * 700, 900, 'bandpass', i * 0.075); T(98, 1.2, 0.3, 'sawtooth', 92, 500); T(104, 1.2, 0.3, 'sawtooth', 99, 500); break;
      case 'win': [0, 4, 7, 12, 7, 12, 16].forEach((s, i) => T(392 * 2 ** (s / 12), i === 6 ? 1 : 0.2, 0.18, 'sawtooth', undefined, 2600, i * 0.15)); break;
      case 'defeat': [7, 5, 3, 0].forEach((s, i) => T(262 * 2 ** (s / 12), 0.5, 0.18, 'sawtooth', undefined, 1200, i * 0.28)); break;
    }
  }
  private tick() {
    const c = this.ctx; if (!c) return;
    if (c.state === 'closed') { if (this.timer !== null) { clearInterval(this.timer); this.timer = null; } return; }
    if (c.state !== 'running') return;
    const now = c.currentTime;
    if (!Number.isFinite(this.next) || this.next < now) this.next = now + 0.05;
    while (this.next < now + 0.18) { if (this.playing) this.bar(this.next, this.beat); this.beat++; this.next += 60 / 112 / 4; }
    if (this.ambActive && !this.muted && this.ambHeat < 0.45 && this.rainLvl < 0.4) {
      if (now >= this.nextChirp) {
        const t = now + 0.04 + Math.random() * 0.06, f = 4200 + Math.random() * 600, pan = Math.random() * 1.6 - 0.8;
        const g = 0.018 * (0.65 + 0.35 * (1 - this.ambHeat / 0.45)), pulses = 2 + Math.floor(Math.random() * 3), f2 = Math.min(10000, f * 2);
        for (let i = 0; i < pulses; i++) {
          this.tone(f, t + i * 0.055, 0.032, g * 0.8, 'sine', f, 0, this.amb, pan);
          this.tone(f2, t + i * 0.055, 0.024, g * 0.2, 'sine', f2, 0, this.amb, pan);
        }
        this.nextChirp = now + 1.6 + Math.random() * 2.8;
      }
    } else if (this.nextChirp < now + 0.8) {
      this.nextChirp = now + 0.8 + Math.random() * 1.2;
    }
  }
  /** Toy-box march: hand drums and a marimba line, with a snare that joins when the shooting is close. */
  private bar(t: number, b: number) {
    const s = b & 15, bar = (b >> 4) & 7, r = 196 * 2 ** ([0, 0, 5, 0, -2, -2, 3, 5][bar] / 12), n = (x: number) => r * 2 ** (x / 12), h = clamp01(this.heat), M = this.mus;
    if (s === 0 || s === 10 || (h > 0.5 && s === 6)) this.tone(98, t, 0.2, 0.5, 'sine', 48, 0, M); if (s % 4 === 2 || s === 7) this.tone(230, t, 0.09, 0.16, 'sine', 170, 0, M, 0.3); if (s === 12 || s === 15) this.tone(310, t, 0.07, 0.14, 'sine', 240, 0, M, -0.3); if (s % 2 === 0) this.hiss(t, 0.03, 0.05, 7500, 6000, 'highpass', M, 0.2);
    if (h > 0.25 && (s === 4 || s === 12 || ((s === 14 || s === 15) && bar % 2))) this.hiss(t, 0.1, 0.1 + h * 0.14, 2200, 1400, 'bandpass', M);
    const mel = [0, -1, 7, -1, 4, 7, -1, 9, 12, -1, 9, 7, -1, 4, 2, -1][(s + (bar % 2) * 4) & 15]; if (mel >= 0 && bar % 4 !== 3) { this.tone(n(12 + mel), t, 0.2, 0.11, 'sine', n(12 + mel), 0, M, -0.15); this.tone(n(24 + mel), t, 0.05, 0.04, 'triangle', n(24 + mel), 0, M, -0.15); } if (s % 8 === 0 || s === 6) this.tone(n(0) / 2, t, 0.24, 0.22, 'triangle', n(0) / 2, 500, M); if (bar > 3 && s === 0) for (const x of [0, 4, 7]) this.tone(n(x), t, 1.8, 0.04, 'sawtooth', n(x), 700, M, 0.2);
  }
}
