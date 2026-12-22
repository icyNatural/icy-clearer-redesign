// One small sound engine for the whole place. The same functions schedule live playback and offline WAV rendering.
type Ctx = BaseAudioContext;
let live: AudioContext | null = null;
export function audio() { live ??= new AudioContext({ latencyHint: 'interactive' }); if (live.state !== 'running') live.resume().catch(() => {}); return live; }
const noises = new WeakMap<Ctx, AudioBuffer>();
function noise(c: Ctx) { let b = noises.get(c); if (!b) { b = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = b.getChannelData(0); let s = 1234567; for (let i = 0; i < d.length; i++) { s = Math.imul(s, 1664525) + 1013904223 | 0; d[i] = s / 2147483648; } noises.set(c, b); } return b; }
export function desk(c: Ctx, out: AudioNode = c.destination) {
  const mix = c.createGain(), comp = c.createDynamicsCompressor(), send = c.createGain(), wet = c.createGain(), room = c.createConvolver();
  comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .16; mix.gain.value = .8; wet.gain.value = .34;
  const len = Math.round(c.sampleRate * 2.2), ir = c.createBuffer(2, len, c.sampleRate); let s = 99; for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { s = Math.imul(s, 1664525) + 1013904223 | 0; const t = i / len; lp += (s / 2147483648 - lp) * (.65 - .5 * t); d[i] = lp * (1 - t) ** 3.2; } }
  room.buffer = ir; send.connect(room).connect(wet).connect(comp); mix.connect(comp).connect(out); return { c, mix, send };
}
export type Desk = ReturnType<typeof desk>;
function env(d: Desk, t: number, a: number, peak: number, decay: number, send = 0) { const g = d.c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setTargetAtTime(0, t + a, decay / 4); g.connect(d.mix); if (send) { const s = d.c.createGain(); s.gain.value = send; g.connect(s).connect(d.send); } return g; }
function osc(d: Desk, type: OscillatorType, f: number, t: number, end: number, to: AudioNode, gain = 1) { const o = d.c.createOscillator(), g = d.c.createGain(); o.type = type; o.frequency.value = f; g.gain.value = gain; o.connect(g).connect(to); o.start(t); o.stop(end); return o; }
function hiss(d: Desk, t: number, dur: number, type: BiquadFilterType, f: number, q: number, to: AudioNode) { const n = d.c.createBufferSource(), b = d.c.createBiquadFilter(); n.buffer = noise(d.c); n.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; n.connect(b).connect(to); n.start(t, (t * 7.3) % .8); n.stop(t + dur); }

/** Struck ice: a few inharmonic partials of a free bar. */
export function glass(d: Desk, t: number, f: number, level = .2, decay = 1.6) { [[1, 1], [2.756, .34], [5.404, .13], [8.93, .05]].forEach(([r, a], i) => { if (f * r > 15000) return; const g = env(d, t, .002, level * a, decay / (1 + i * .9), .5); osc(d, 'sine', f * r, t, t + decay * 2.2, g); }); }
export function kick(d: Desk, t: number, level = .9) { const g = env(d, t, .002, level, .42), o = osc(d, 'sine', 48, t, t + .7, g); o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(48, t + .075); hiss(d, t, .012, 'highpass', 2500, .7, env(d, t, .001, level * .2, .015)); }
export function snare(d: Desk, t: number, level = .5) { hiss(d, t, .5, 'bandpass', 2100, .55, env(d, t, .001, level, .19, .18)); osc(d, 'triangle', 196, t, t + .25, env(d, t, .001, level * .7, .1)); }
export function hat(d: Desk, t: number, level = .12, open = false) { hiss(d, t, .4, 'highpass', 8200, .8, env(d, t, .001, level, open ? .24 : .05)); }
export function bass(d: Desk, t: number, f: number, dur: number, level = .34) { const g = env(d, t, .008, level, dur * 1.5); osc(d, 'sine', f, t, t + dur * 3, g); osc(d, 'triangle', f * 2, t, t + dur * 3, g, .22); }

// First three formants (Hz) for each vowel, after Peterson & Barney / Hillenbrand averages. It hums the vowel; it does not talk.
const FORMANTS: Record<string, number[]> = { a: [730, 1090, 2440], A: [660, 1720, 2410], u: [640, 1190, 2390], o: [570, 840, 2410], W: [700, 1100, 2450], Y: [710, 1200, 2500], e: [530, 1840, 2480], R: [490, 1350, 1690], E: [450, 2100, 2650], i: [390, 1990, 2550], I: [270, 2290, 3010], O: [480, 900, 2400], J: [500, 900, 2400], x: [440, 1020, 2240], U: [300, 870, 2240] };
const GLIDE: Record<string, number[]> = { W: [340, 900, 2300], Y: [320, 2150, 2700], E: [330, 2250, 2850], O: [350, 800, 2300], J: [330, 2150, 2700] };
export function hum(d: Desk, t: number, f: number, dur: number, vowel: string, onset: string, level = .3) {
  if (/[sSzZfTvCj]/.test(onset)) hiss(d, t - .035, .07, 'bandpass', /[SZCj]/.test(onset) ? 3400 : 6200, 1.1, env(d, Math.max(0, t - .035), .012, level * .22, .07)); else if (/[tkpdgb]/.test(onset)) hiss(d, t, .03, 'bandpass', /[td]/.test(onset) ? 4200 : /[kg]/.test(onset) ? 2100 : 1100, .9, env(d, t, .001, level * .5, .02));
  const out = d.c.createGain(), src = d.c.createOscillator(), a = /[mnlrwy]/.test(onset) ? .05 : .016; out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(level, t + a); out.gain.setValueAtTime(level, t + Math.max(a, dur * .62)); out.gain.linearRampToValueAtTime(0, t + dur); out.connect(d.mix); const s = d.c.createGain(); s.gain.value = .22; out.connect(s).connect(d.send);
  src.type = 'sawtooth'; src.frequency.setValueAtTime(f * .97, t); src.frequency.linearRampToValueAtTime(f, t + .04);
  FORMANTS[vowel]?.forEach((F, i) => { const b = d.c.createBiquadFilter(), g = d.c.createGain(); b.type = 'bandpass'; b.Q.value = [7, 11, 14][i]; b.frequency.setValueAtTime(F, t); if (GLIDE[vowel]) b.frequency.linearRampToValueAtTime(GLIDE[vowel][i], t + dur * .85); g.gain.value = [1.5, .9, .4][i]; src.connect(b).connect(g).connect(out); }); src.start(t); src.stop(t + dur + .02);
}
// D minor pentatonic, low to high.
export const note = (k: number) => { const s = [0, 3, 5, 7, 10]; return 146.832 * 2 ** ((s[((k % 5) + 5) % 5] + 12 * Math.floor(k / 5)) / 12); };

export function wav(buffer: AudioBuffer): Blob {
  const n = buffer.length, ch = buffer.numberOfChannels, v = new DataView(new ArrayBuffer(44 + n * ch * 2)); const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, buffer.sampleRate, true); v.setUint32(28, buffer.sampleRate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * ch * 2, true);
  const data = Array.from({ length: ch }, (_, i) => buffer.getChannelData(i)); let peak = .001; for (const d of data) for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i])); const g = .92 / peak;
  for (let i = 0, o = 44; i < n; i++) for (const d of data) { v.setInt16(o, d[i] * g * 32767, true); o += 2; } return new Blob([v.buffer as ArrayBuffer], { type: 'audio/wav' });
}
export function save(blob: Blob, name: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }

/** Play a list of timed events, looping if asked, a little ahead of the clock. `at` is in seconds from the start. */
export function transport(events: { at: number; play: (d: Desk, t: number) => void; seen?: () => void }[], length: number, opts: { loop?: boolean; onEnd?: () => void; onBeat?: (s: number) => void } = {}) {
  const c = audio(), d = desk(c), sorted = [...events].sort((a, b) => a.at - b.at), start = c.currentTime + .09; let k = 0, round = 0, stopped = false, raf = 0; const queue: { t: number; seen: () => void }[] = [];
  const pump = () => { if (stopped) return; while (sorted.length) { if (k >= sorted.length) { if (!opts.loop) break; k = 0; round++; } const e = sorted[k], t = start + round * length + e.at; if (t > c.currentTime + .18) break; if (t > c.currentTime - .05) e.play(d, Math.max(t, c.currentTime)); if (e.seen) queue.push({ t, seen: e.seen }); k++; } if (!opts.loop && c.currentTime > start + length) { stop(); opts.onEnd?.(); } };
  const show = () => { if (stopped) return; const now = c.currentTime; while (queue.length && queue[0].t <= now) queue.shift()!.seen(); opts.onBeat?.(Math.max(0, now - start) % length); raf = requestAnimationFrame(show); };
  const timer = setInterval(pump, 45); pump(); show();
  function stop() { if (stopped) return; stopped = true; clearInterval(timer); cancelAnimationFrame(raf); d.mix.gain.setTargetAtTime(0, c.currentTime, .03); d.send.gain.setTargetAtTime(0, c.currentTime, .03); setTimeout(() => d.mix.disconnect(), 400); }
  return { stop };
}
export async function render(events: { at: number; play: (d: Desk, t: number) => void }[], length: number) { const c = new OfflineAudioContext(2, Math.ceil(44100 * (length + 1.8)), 44100), d = desk(c); for (const e of events) e.play(d, e.at + .04); return wav(await c.startRendering()); }
