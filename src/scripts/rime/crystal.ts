// A snow crystal, grown. The rules are Gravner & Griffeath's 2D model of snow-crystal growth
// (diffusion → freezing → attachment → melting on a hexagonal lattice, Physica D 237, 2008).
// Only one twelfth is computed; the rest is the crystal's own symmetry. Everything is plain
// double arithmetic with no randomness, so the same path of weather always grows the same crystal.

export const RADIUS = 170;          // lattice radius
export const STAGES = 40;           // the weather may change this many times on the way out
const LIMIT = 156;                  // stop before the far boundary is felt
const STAGE_CELLS = LIMIT / STAGES;

export type Weather = { t: number; h: number };      // both 0…1: temperature (0 = −22 °C, 1 = −2 °C), humidity
export const celsius = (t: number) => -22 + t * 20;

// Axial hex coordinates → the fundamental wedge 0 ≤ y ≤ x.
function fold(x: number, y: number): [number, number] {
  while (x < 0 || y < 0) [x, y] = [-y, x + y];
  return y > x ? [y, x] : [x, y];
}
const N = RADIUS + 1;
const cell = (x: number, y: number) => x * N + y;
const HEX = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
let topo: { cells: Int32Array; near: Int32Array } | null = null;
function topology() {
  if (topo) return topo;
  const cells: number[] = [], near = new Int32Array(N * N * 6);
  for (let x = 0; x <= RADIUS; x++) for (let y = 0; y <= x; y++) {
    if (x + y >= RADIUS) continue;
    const i = cell(x, y); cells.push(i);
    HEX.forEach(([dx, dy], k) => { const [a, b] = fold(x + dx, y + dy); near[i * 6 + k] = cell(a, b); });
  }
  return (topo = { cells: Int32Array.from(cells), near });
}

// Weather → model parameters. Shaped after the Nakaya diagram's trend: near −15 °C the crystal
// branches, away from it plates widen; wetter air pushes towards branching everywhere.
function parameters({ t, h }: Weather) {
  const c = celsius(t), dendritic = Math.exp(-(((c + 14.5) / 4.6) ** 2));
  const wet = .15 + h * .85;
  const plate = 1 - dendritic;
  return {
    rho: .44 + .2 * wet + .16 * plate,
    beta: 1.08 + plate * (1.15 - .4 * wet) + .12 * (1 - wet),
    alpha: .08 + .16 * plate,
    theta: .025 + .03 * plate,
    kappa: .0015 + .006 * plate,
    mu: .012 + .045 * plate,
    gamma: .00001,
  };
}

export class Crystal {
  a = new Uint8Array(N * N); b = new Float64Array(N * N); c = new Float64Array(N * N); d = new Float64Array(N * N);
  private e = new Float64Array(N * N); private edge = new Uint8Array(N * N);
  born = new Float32Array(N * N);    // the stage at which each cell froze
  tip = 0; steps = 0; reach = 1;
  path: Weather[] = [];
  now: Weather = { t: .375, h: .7 };
  private p = parameters(this.now);
  private rho: number;
  constructor(first: Weather = { t: .375, h: .7 }) {
    this.now = first; this.p = parameters(first); this.rho = this.p.rho;
    this.d.fill(this.rho); const { near } = topology();
    this.a[0] = 1; this.c[0] = 1; this.d[0] = 0; for (let k = 0; k < 6; k++) this.edge[near[k]] = 1;
    this.path.push({ ...first });
  }
  get stage() { return Math.min(STAGES - 1, Math.floor(this.tip / STAGE_CELLS)); }
  get progress() { return Math.min(1, this.tip / LIMIT); }
  get done() { return this.tip >= LIMIT || this.steps > 24000; }

  // Weather only takes effect when the tip crosses into the next stage: that is what makes a path replayable.
  step(weather: Weather) {
    const { cells, near } = topology(), { a, b, c, d, e, edge } = this;
    const s = this.stage;
    if (s >= this.path.length) {
      this.now = quantise(weather); while (this.path.length <= s) this.path.push({ ...this.now });
      this.p = parameters(this.now);
    }
    const { beta, alpha, theta, kappa, mu, gamma, rho } = this.p;
    this.rho += (rho - this.rho) * .004;
    // only the neighbourhood that can matter yet
    const r = Math.min(RADIUS, (this.reach = Math.min(RADIUS, this.reach + 1)));
    const n = r < RADIUS ? cellsWithin(cells, r) : cells.length;
    for (let q = 0; q < n; q++) {
      const i = cells[q]; if (a[i]) continue; const own = d[i]; let sum = own; const at = i * 6;
      for (let k = 0; k < 6; k++) { const j = near[at + k]; sum += a[j] ? own : d[j]; }
      e[i] = sum / 7;
    }
    const joined: number[] = [];
    for (let q = 0; q < n; q++) {
      const i = cells[q]; if (a[i]) continue;
      if (!edge[i]) { d[i] = e[i]; continue; }
      let v = e[i]; b[i] += (1 - kappa) * v; c[i] += kappa * v; v = 0;
      const at = i * 6; let count = 0, around = e[i];
      for (let k = 0; k < 6; k++) { const j = near[at + k]; if (a[j]) count++; else around += e[j]; }
      if (count >= 4 || (count === 3 && (b[i] >= 1 || (around < theta && b[i] >= alpha))) || (count < 3 && b[i] >= beta)) joined.push(i);
      else { v += mu * b[i] + gamma * c[i]; b[i] *= 1 - mu; c[i] *= 1 - gamma; }
      d[i] = v;
    }
    for (const i of joined) {
      a[i] = 1; c[i] += b[i]; b[i] = 0; d[i] = 0; this.born[i] = s + 1;
      const x = Math.floor(i / N), y = i % N; if (y === 0 && x > this.tip) this.tip = x; else if (x + y > this.tip) this.tip = x + y;
      for (let k = 0; k < 6; k++) { const j = near[i * 6 + k]; if (!a[j]) edge[j] = 1; }
    }
    // the far air stays at the ambient humidity
    for (let q = Math.max(0, cells.length - 1); q >= 0; q--) { const i = cells[q], x = Math.floor(i / N), y = i % N; if (x < RADIUS * .5) break; if (x + y === RADIUS - 1) d[i] = this.rho; }
    this.steps++;
  }
  // Grow for at most `ms`, or until finished.
  run(ms: number, weather: () => Weather, until = LIMIT) {
    const end = performance.now() + ms;
    while (!this.done && this.tip < until) { for (let k = 0; k < 8 && !this.done; k++) this.step(weather()); if (performance.now() > end) break; }
  }
  code() { return encode(this.path); }
}
const within = new Map<number, number>();
function cellsWithin(cells: Int32Array, r: number) {
  let n = within.get(r); if (n !== undefined) return n;
  n = cells.findIndex(i => Math.floor(i / N) > r); if (n < 0) n = cells.length; within.set(r, n); return n;
}

// ── a crystal as a short string ─────────────────────
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';
export const quantise = ({ t, h }: Weather): Weather => ({ t: Math.round(Math.max(0, Math.min(1, t)) * 35) / 35, h: Math.round(Math.max(0, Math.min(1, h)) * 35) / 35 });
export const encode = (path: Weather[]) => path.map(w => DIGITS[Math.round(w.t * 35)] + DIGITS[Math.round(w.h * 35)]).join('');
export function decode(code: string): Weather[] | null {
  if (!/^(?:[0-9a-z]{2}){1,40}$/.test(code)) return null;
  return Array.from({ length: code.length / 2 }, (_, i) => ({ t: DIGITS.indexOf(code[i * 2]) / 35, h: DIGITS.indexOf(code[i * 2 + 1]) / 35 }));
}
export const alongPath = (path: Weather[]) => (stage: number) => path[Math.min(path.length - 1, stage)];

// Words → weather. Each word is a spell of weather lasting as long as the word does: its vowels warm the air,
// its consonants dry it, and its spelling decides the rest. The words cannot be read back out of the crystal.
export function weatherFromWords(text: string): Weather[] {
  let words = text.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N} \n]+/gu, '').split(/\s+/).filter(Boolean);
  if (!words.length) return [quantise({ t: .375, h: .7 })];
  const hash = (s: string, seed: number) => { let v = seed; for (const ch of s) v = Math.imul(v ^ ch.codePointAt(0)!, 16777619) >>> 0; v ^= v >>> 15; return Math.imul(v, 2246822519) >>> 0; };
  // Long letters are folded into at most ten spells, so every word still counts.
  const spells = Array.from({ length: Math.min(10, Math.max(4, words.length)) }, (_, i, all = Math.min(10, Math.max(4, words.length))) => words.length <= all ? words[i % words.length] + (i >= words.length ? i : '') : words.slice(Math.floor(i * words.length / all), Math.floor((i + 1) * words.length / all)).join(' '));
  const weight = spells.map(w => 2 + Math.min(8, w.length)), total = weight.reduce((a, b) => a + b, 0);
  const out: Weather[] = []; let k = 0, spent = weight[0], seed = 2166136261;
  let w = spell(spells[0]);
  function spell(s: string): Weather {
    seed = hash(s, seed); const vowels = (s.match(/[aeiouy]/g)?.length ?? 0) / s.length;
    return { t: ((seed & 1023) / 1023) * .8 + vowels * .25, h: ((seed >>> 10 & 1023) / 1023) * .85 + .1 };
  }
  for (let i = 0; i < STAGES; i++) {
    while ((i + .5) / STAGES * total > spent && k < spells.length - 1) { k++; spent += weight[k]; w = spell(spells[k]); }
    out.push(quantise(w));
  }
  return out;
}

// Rings, read outwards. For each ring: how much of the twelfth is ice, and how many separate branches cross it.
export function rings(crystal: Crystal, count: number) {
  return Array.from({ length: count }, (_, r) => {
    const x = Math.max(1, Math.round((r + .6) / count * crystal.tip)); let ice = 0, branches = 0, was = 0, total = 0;
    for (let y = 0; y <= x / 2; y++) { const [p, q] = fold(x - y, y); const on = crystal.a[cell(p, q)]; total++; ice += on; if (on && !was) branches++; was = on; }
    return { ice: ice / total, branches, x };
  });
}
export const wedge = { size: N };
