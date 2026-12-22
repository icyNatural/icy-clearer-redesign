// Words → syllables → rimes. Pronunciations come from the CMU Pronouncing Dictionary (30,000 common words, North
// American English), one character per sound. Words it does not know are sounded out by rule, and say so.
export type Syllable = { onset: string; vowel: string; coda: string; stress: 0 | 1 | 2; text: string; word: number; whole: string; first: boolean; last: boolean; guessed: boolean };
const VOWELS = 'aAuoWYeREiIOJxU';
const LEGAL = new Set('pl pr bl br tr dr kl kr gl gr fl fr Tr Sr sl sm sn sp st sk sw tw dw kw hw Tw by ky my py fy hy vy spr str skr spl skw'.split(' '));
let lexicon: Map<string, string> | null = null; const order: string[] = [];
export function loadLexicon(text: string) { lexicon = new Map(); for (const line of text.split('\n')) { const k = line.indexOf(' '); const w = line.slice(0, k); lexicon.set(w, line.slice(k + 1)); order.push(w); } }

// Spelling rules for words outside the dictionary: names, slang, inventions.
const RULES: [RegExp, string][] = [[/^tion/, 'Sun'], [/^igh/, 'Y'], [/^eigh/, 'E'], [/^ough/, 'O'], [/^tch/, 'C'], [/^ch/, 'C'], [/^sh/, 'S'], [/^th/, 'T'], [/^ph/, 'f'], [/^wh/, 'w'], [/^ck/, 'k'], [/^ng(?![aeiou])/, 'N'], [/^qu/, 'kw'], [/^dge/, 'j'],
  [/^oo/, 'U'], [/^ee|^ea|^ie(?=[a-z])/, 'I'], [/^ai|^ay|^ei|^ey/, 'E'], [/^oa|^ow$/, 'O'], [/^ou|^ow/, 'W'], [/^oi|^oy/, 'J'], [/^au|^aw/, 'o'], [/^ew|^ue|^ui/, 'U'], [/^ar/, 'ar'], [/^er|^ir|^ur/, 'R'], [/^or/, 'or'],
  [/^a(?=[^aeiouy]e(?:s|d)?$)/, 'E'], [/^e(?=[^aeiouy]e(?:s|d)?$)/, 'I'], [/^i(?=[^aeiouy]e(?:s|d)?$)/, 'Y'], [/^o(?=[^aeiouy]e(?:s|d)?$)/, 'O'], [/^u(?=[^aeiouy]e(?:s|d)?$)/, 'U'], [/^e$/, ''], [/^y$/, 'I'], [/^o$/, 'O'], [/^a$/, 'u'], [/^i$/, 'I'], [/^c(?=[eiy])/, 's'], [/^g(?=[eiy])/, 'j'], [/^x/, 'ks'], [/^j/, 'j'], [/^c/, 'k'], [/^y(?=[aeiou])/, 'y'],
  [/^a/, 'A'], [/^e/, 'e'], [/^i|^y/, 'i'], [/^o/, 'a'], [/^u/, 'u'], [/^([bdfghklmnprstvwz])\1?/, '$']];
function guess(word: string) {
  if (/^[^aeiouy]+$/.test(word)) return [...word].map(c => ({ b: "bI'", c: "sI'", d: "dI'", f: "e'f", g: "jI'", h: "E'C", j: "jE'", k: "kE'", l: "e'l", m: "e'm", n: "e'n", p: "pI'", q: "kyU'", r: "a'r", s: "e's", t: "tI'", v: "vI'", w: "du'bulyU,", x: "e'ks", z: "zI'" } as Record<string, string>)[c] ?? '').join('');
  let s = word, out = ''; while (s) { const hit = RULES.find(([r]) => r.test(s)); if (!hit) { s = s.slice(1); continue; } const m = s.match(hit[0])![0]; out += hit[1] === '$' ? m[0] : hit[1]; s = s.slice(m.length); }
  let first = true; return [...out].map(c => VOWELS.includes(c) && first ? (first = false, c + "'") : c).join('') || "u'";
}
export function pronounce(raw: string): { sound: string; guessed: boolean } {
  const w = raw.toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z']/g, ''); if (!w || w === "'") return { sound: '', guessed: false };
  const get = (x: string) => lexicon?.get(x);
  const direct = get(w) ?? get(w.replace(/'/g, '')) ?? get(w.replace(/^'+|'+$/g, '')); if (direct) return { sound: direct, guessed: false };
  if (/in'?$/.test(w)) { const g = get(w.replace(/in'?$/, 'ing')); if (g) return { sound: g.replace(/N$/, 'n'), guessed: false }; }
  const tail: [RegExp, string][] = [[/'?s$/, 'z'], [/ed$/, 'd'], [/d$/, 'd'], [/er$/, 'R'], [/a$/, 'R'], [/ly$/, 'lI'], [/ing$/, 'iN'], [/z$/, 'z']];
  for (const [r, add] of tail) if (r.test(w)) { const stem = w.replace(r, ''), g = get(stem) ?? (/ing$|ed$|er$/.test(w) ? get(stem + 'e') ?? get(stem.replace(/(.)\1$/, '$1')) : undefined); if (g && stem.length > 1) return { sound: g + (add === 'd' && /[td]$/.test(g) ? 'id' : add), guessed: false }; }
  for (let k = w.length - 3; k >= 3; k--) { const a = get(w.slice(0, k)), b = get(w.slice(k)); if (a && b) return { sound: a + b.replace("'", ','), guessed: false }; }
  return { sound: guess(w.replace(/'/g, '')), guessed: true };
}

export function syllables(raw: string, word: number): Syllable[] {
  const { sound, guessed } = pronounce(raw); if (!sound) return [];
  const parts: { v: string; s: 0 | 1 | 2 }[] = [], gaps = ['']; 
  for (let i = 0; i < sound.length; i++) { const c = sound[i]; if (c === "'") parts[parts.length - 1].s = 1; else if (c === ',') parts[parts.length - 1].s = 2; else if (VOWELS.includes(c)) { parts.push({ v: c, s: 0 }); gaps.push(''); } else gaps[gaps.length - 1] += c; }
  if (!parts.length) return [];
  const out = parts.map((p, i) => ({ onset: i ? '' : gaps[0], vowel: p.v, coda: i === parts.length - 1 ? gaps[i + 1] : '', stress: (parts.length === 1 && !STOP.has(raw.toLowerCase()) ? p.s || 1 : p.s) as 0 | 1 | 2, text: '', word, whole: raw, first: i === 0, last: i === parts.length - 1, guessed }));
  for (let i = 1; i < parts.length; i++) { const g = gaps[i]; let k = Math.max(0, g.length - 1); while (k > 0 && LEGAL.has(g.slice(k - 1))) k--; if (g === 'N') k = 1; out[i - 1].coda = g.slice(0, k); out[i].onset = g.slice(k); }
  // share the spelling out over the syllables: cut between vowel groups
  const text = raw, groups = [...text.matchAll(/[aeiouy]+/gi)].map(m => [m.index!, m.index! + m[0].length]); if (groups.length > out.length && /[^aeiouyl]e[sd]?$/i.test(text)) groups.pop();
  for (let k = 0; groups.length > out.length && k < groups.length - 1; k++) if (k && /^e$/i.test(text.slice(groups[k][0], groups[k][1]))) groups.splice(k--, 1); // silent e in the middle: some·thing
  if (groups.length === out.length) { let from = 0; for (let i = 0; i < out.length; i++) { let to = text.length; if (i < out.length - 1) { const a = groups[i][1], b = groups[i + 1][0]; to = b - a <= 1 ? a : a + Math.min(b - a - 1, Math.ceil((b - a) / 2)); if (/^(th|sh|ch|ph|ck|ng)$/i.test(text.slice(to - 1, to + 1))) to += /^(ck|ng)$/i.test(text.slice(to - 1, to + 1)) ? 1 : -1; } out[i].text = text.slice(from, to); from = to; } }
  else out.forEach((s, i) => { s.text = text.slice(Math.round(i * text.length / out.length), Math.round((i + 1) * text.length / out.length)); });
  return out;
}
// Little words that carry no beat unless they rhyme.
const STOP = new Set('a an the to of in on at is it and or but for my i as if so by from was be are am its it\'s that than with you your his her we he she they them me do did has had have can will'.split(' '));

// Two syllables rhyme when vowel and ending match; near-rhymes let voiced and unvoiced endings meet (back / bag, time / mine).
const SOFT: Record<string, string> = { b: 'P', p: 'P', d: 'T', t: 'T', g: 'K', k: 'K', z: 's', s: 's', S: 's', Z: 's', C: 'T', j: 'T', v: 'F', f: 'F', T: 'F', D: 'F', m: 'n', n: 'n', N: 'n' };
export const rime = (s: Syllable) => s.vowel + s.coda;
export const near = (s: Syllable) => s.vowel.replace('o', 'a') + [...s.coda].map(c => SOFT[c] ?? c).join('').replace(/(?<=.)[sT]$/, '');
export type Family = { key: string; members: number[] };
export function families(all: Syllable[]): (number | null)[] {
  const weak = (s: Syllable) => s.stress === 0 && (('ui'.includes(s.vowel) && !(s.last && s.coda === 'N')) || !s.last || STOP.has(s.text.toLowerCase()));
  const groups = new Map<string, number[]>(); all.forEach((s, i) => { if (!weak(s)) { const k = near(s); groups.set(k, [...groups.get(k) ?? [], i]); } });
  const kept = [...groups.values()].filter(g => new Set(g.map(i => all[i].word)).size > 1 && new Set(g.map(i => all[i].onset + rime(all[i]))).size > 0).sort((a, b) => b.length - a.length || a[0] - b[0]).slice(0, 8).sort((a, b) => a[0] - b[0]);
  const out: (number | null)[] = all.map(() => null); kept.forEach((g, f) => g.forEach(i => (out[i] = f))); return out;
}
const SKIP = /piss|puk(?:e|ing)|fuck|shit|bitch|whor|slut|^ass$|cock|dick|ching$|^ling$/, COMMON = new Set('go no so be he me we see do to my by i oh up us it is in on at'.split(' '));
/** Words that end on the same sound, commonest first; perfect rhymes before near ones. */
export function rhymesFor(s: Syllable, limit = 22): { word: string; perfect: boolean }[] {
  if (!lexicon) return []; const perfect: string[] = [], close: string[] = [], want = rime(s), soft = near(s);
  for (const w of order) {
    const sound = lexicon.get(w)!, m = sound.match(/([aAuoWYeREiIOJxU])(['",]?)([^aAuoWYeREiIOJxU'",]*)$/); if (!m || !m[2] || SKIP.test(w) || w === s.whole.toLowerCase() || (w.length < 3 && !COMMON.has(w)) || w.includes("'") || (m[2] === '' && 'ui'.includes(m[1]))) continue;
    if (m[1] + m[3] === want) perfect.push(w); else if (close.length < limit && near({ vowel: m[1], coda: m[3] } as Syllable) === soft) close.push(w);
    if (perfect.length >= limit) break;
  }
  return [...perfect.map(word => ({ word, perfect: true })), ...close.map(word => ({ word, perfect: false }))].slice(0, limit);
}

// ── a line becomes a bar ───────────────────────────
export type Placed = Syllable & { step: number; bar: number; family: number | null; hold: number };
export type Verse = { bars: number; notes: Placed[]; lines: Placed[][]; families: number };
// Steps are 32nd notes. The last syllable lands on beat four; the rest are pulled so that stressed syllables meet strong beats.
function place(line: Syllable[]): number[] {
  const n = line.length, end = 24; if (n === 1) return [end];
  const grid = n <= 13 ? 2 : 1, slots = end / grid, weight = (g: number) => { const t = g * grid; return t % 8 === 0 ? 1 : t % 4 === 0 ? .6 : t % 2 === 0 ? .25 : 0; };
  const cost = Array.from({ length: n }, () => new Float64Array(slots + 1).fill(1e9)), from = Array.from({ length: n }, () => new Int16Array(slots + 1));
  const local = (i: number, g: number) => { const strong = line[i].stress === 1 ? 1 : line[i].stress === 2 ? .6 : .15; return Math.abs(strong - weight(g)) * 1.5; };
  for (let g = 0; g <= Math.min(4 / grid * 2, slots); g++) cost[0][g] = local(0, g) + g * grid * .16;
  const ideal = slots / (n - 1);
  for (let i = 1; i < n; i++) for (let g = i; g <= slots; g++) for (let p = i - 1; p < g; p++) { const v = cost[i - 1][p] + local(i, g) + ((g - p - ideal) / Math.max(1, ideal)) ** 2 * .9; if (v < cost[i][g]) { cost[i][g] = v; from[i][g] = p; } }
  const out = Array<number>(n); let g = slots; for (let i = n - 1; i >= 0; i--) { out[i] = g * grid; g = from[i][g]; } return out;
}
export function compose(text: string): Verse {
  let word = 0; const lines = text.split('\n').map(l => l.trim()).filter(Boolean).slice(0, 24).flatMap(l => { const s = l.split(/[\s—–-]+/).filter(Boolean).flatMap(w => syllables(w.replace(/^[^\p{L}']+|[^\p{L}']+$/gu, ''), word++)); if (s.length <= 25) return s.length ? [s] : []; const out: Syllable[][] = []; while (s.length) out.push(s.splice(0, s.length > 25 ? Math.min(18, Math.ceil(s.length / 2)) : s.length)); return out; });
  const fam = families(lines.flat()); let k = 0;
  const placed = lines.map((l, bar) => { const at = place(l); return l.map((s, i) => ({ ...s, bar, step: at[i], hold: (at[i + 1] ?? 32) - at[i], family: fam[k++] })); });
  return { bars: placed.length, lines: placed, notes: placed.flat(), families: new Set(fam.filter(f => f !== null)).size };
}
