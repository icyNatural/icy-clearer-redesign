// ICY Listening — a sonification instrument over the shared ICY Field.
import { createViewer, paintGrid, type FEntry, type FIdea } from './field-viewer';

type RGB = [number, number, number];
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22]; // minor pentatonic over ~2 octaves
const hsl = ([r, g, b]: RGB) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
  if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; } return [h, s, l]; };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

function columns(e: FEntry): RGB[] {
  const m = e.media!; const out: RGB[] = [];
  for (let c = 0; c < m.cols; c++) { let r = 0, g = 0, b = 0; for (let y = 0; y < m.rows; y++) { const v = parseInt(m.contact.slice((y * m.cols + c) * 6, (y * m.cols + c) * 6 + 6), 16); r += v >> 16 & 255; g += v >> 8 & 255; b += v & 255; } out.push([r / m.rows, g / m.rows, b / m.rows]); }
  return out;
}
const avg = (e: FEntry): RGB => { const cs = columns(e); return [0, 1, 2].map(i => cs.reduce((a, c) => a + c[i], 0) / cs.length) as RGB; };

export function startListening() {
  const data = JSON.parse(document.getElementById('ls-data')!.textContent!) as { entries: FEntry[]; ideas: FIdea[] };
  const entries = data.entries, ideas = new Map(data.ideas.map(i => [i.id, i]));
  const list = document.querySelector<HTMLElement>('.ls-rows')!;
  const rows = new Map([...list.querySelectorAll<HTMLElement>('.ls-row')].map(li => [li.dataset.id!, li]));
  for (const e of entries) { const c = rows.get(e.id)?.querySelector('canvas'); if (c && e.media) paintGrid(c, e.media); }
  const viewer = createViewer({ entries, ideas, here: 'listen', author: !!(data as any).author, onClose: e => rows.get(e.id)?.querySelector<HTMLElement>('.ls-hit')?.focus() });

  // ── sound engine ─────────────────────────────────
  let ac: AudioContext | null = null, master: GainNode;
  const ctx = () => { if (!ac) { ac = new AudioContext(); master = ac.createGain(); master.gain.value = .5; const comp = ac.createDynamicsCompressor(); master.connect(comp).connect(ac.destination); } if (ac.state === 'suspended') ac.resume(); return ac; };
  function tone(freq: number, at: number, dur: number, gain: number, bright: number) {
    const a = ctx(); const o1 = a.createOscillator(), o2 = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain();
    o1.type = 'triangle'; o2.type = 'sine'; o1.frequency.value = freq; o2.frequency.value = freq * 2.001;
    f.type = 'lowpass'; f.frequency.value = 600 + bright * 4200; f.Q.value = .7;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + .015); g.gain.exponentialRampToValueAtTime(.0008, at + dur);
    const g2 = a.createGain(); g2.gain.value = .25; o2.connect(g2).connect(f); o1.connect(f).connect(g).connect(master);
    o1.start(at); o2.start(at); o1.stop(at + dur + .05); o2.stop(at + dur + .05);
  }
  const noteOf = ([h, s, l]: number[], base = 146.83) => base * 2 ** ((SCALE[Math.floor(h * SCALE.length) % SCALE.length] + (l < .3 ? -12 : l > .7 ? 12 : 0)) / 12);
  let audioEl: HTMLAudioElement | null = null; const timers: number[] = [];
  const stopAll = () => { timers.splice(0).forEach(clearTimeout); audioEl?.pause(); audioEl = null; rows.forEach(r => r.classList.remove('is-playing')); document.querySelectorAll<HTMLElement>('.ls-head').forEach(h => h.style.opacity = '0'); };

  // play one piece; returns its duration in seconds
  function play(e: FEntry, opts: { compact?: boolean; strum?: boolean } = {}): number {
    const a = ctx(); const t = a.currentTime + .03; const row = rows.get(e.id)!; const head = row.querySelector<HTMLElement>('.ls-head')!;
    if (e.kind === 'sound' && e.audio && !opts.strum) {
      audioEl?.pause(); audioEl = new Audio(e.audio); audioEl.play().catch(() => {});
      row.classList.add('is-playing'); const len = opts.compact ? 6 : 30;
      timers.push(window.setTimeout(() => { if (opts.compact) audioEl?.pause(); row.classList.remove('is-playing'); }, len * 1000));
      return len;
    }
    if (e.media) {
      const cs = columns(e).map(c => hsl(c)); const step = opts.strum ? .03 : opts.compact ? .14 : .26;
      if (opts.strum) { cs.slice(0, 4).forEach((c, i) => tone(noteOf(c), t + i * step, .9, .07 + c[2] * .06, c[1])); return .3; }
      const drone = hsl(avg(e)); tone(noteOf(drone, 73.42), t, cs.length * step + .8, .05, .15);
      cs.forEach((c, i) => tone(noteOf(c), t + i * step, step * 2.4, .06 + c[2] * .1, c[1]));
      row.classList.add('is-playing'); head.style.opacity = '1';
      cs.forEach((_, i) => timers.push(window.setTimeout(() => { head.style.left = `${(i + .5) / cs.length * 100}%`; }, i * step * 1000)));
      const dur = cs.length * step + .6; timers.push(window.setTimeout(() => { row.classList.remove('is-playing'); head.style.opacity = '0'; }, dur * 1000));
      return dur;
    }
    const words = (e.words ?? e.title).split(/\s+/).filter(Boolean).slice(0, opts.strum ? 3 : 16); let at = t;
    for (const w of words) { const h = [...w.toLowerCase()].reduce((s, c) => s + c.charCodeAt(0), 0); const d = (opts.compact ? .06 : .09) * Math.min(w.length, 9) + .05; tone(196 * 2 ** (SCALE[h % SCALE.length] / 12), at, d * 1.6, .06, .4); at += d; }
    row.classList.add('is-playing'); const dur = at - t + .4; timers.push(window.setTimeout(() => row.classList.remove('is-playing'), dur * 1000)); return dur;
  }

  // ── tap, strum, phrase ───────────────────────────
  const byId = new Map(entries.map(e => [e.id, e]));
  let down = false, moved = 0, lastStrum = '';
  list.addEventListener('pointerdown', ev => { down = true; moved = 0; lastStrum = (ev.target as Element).closest<HTMLElement>('.ls-row')?.dataset.id ?? ''; });
  addEventListener('pointerup', () => { down = false; });
  list.addEventListener('pointermove', ev => {
    if (!down) return; moved += Math.abs(ev.movementY) + Math.abs(ev.movementX);
    const row = (document.elementFromPoint(ev.clientX, ev.clientY) as Element | null)?.closest<HTMLElement>('.ls-row');
    if (row && row.dataset.id !== lastStrum && moved > 12) { lastStrum = row.dataset.id!; play(byId.get(lastStrum)!, { strum: true }); row.classList.add('is-strummed'); setTimeout(() => row.classList.remove('is-strummed'), 300); }
  });
  list.addEventListener('click', ev => {
    const t = ev.target as Element; const row = t.closest<HTMLElement>('.ls-row'); if (!row) return; const e = byId.get(row.dataset.id!)!;
    if (t.closest('.ls-look')) { stopAll(); viewer.open(e.id); return; }
    if (moved > 12) { moved = 0; return; }
    stopAll(); play(e);
  });
  const playBtn = document.querySelector<HTMLButtonElement>('.ls-play')!;
  let phrase = false;
  playBtn.addEventListener('click', () => {
    if (phrase) { phrase = false; stopAll(); playBtn.setAttribute('aria-pressed', 'false'); playBtn.textContent = '▶ play the column'; return; }
    phrase = true; playBtn.setAttribute('aria-pressed', 'true'); playBtn.textContent = '■ stop';
    const ordered = [...list.querySelectorAll<HTMLElement>('.ls-row')].map(r => byId.get(r.dataset.id!)!);
    let i = 0; const next = () => { if (!phrase || i >= ordered.length) { phrase = false; playBtn.setAttribute('aria-pressed', 'false'); playBtn.textContent = '▶ play the column'; return; }
      const e = ordered[i++]; rows.get(e.id)!.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' }); const d = play(e, { compact: true }); timers.push(window.setTimeout(next, d * 1000 + 120)); };
    next();
  });

  // ── arrangements (none of them is time of day) ───
  const lum = (e: FEntry) => e.media ? hsl(avg(e))[2] : .5, hue = (e: FEntry) => e.media ? hsl(avg(e))[0] : 1.1;
  const orders: Record<string, (a: FEntry, b: FEntry) => number> = {
    colour: (a, b) => lum(a) - lum(b) || hue(a) - hue(b),
    doing: (a, b) => (a.domains?.[0] ?? 'z').localeCompare(b.domains?.[0] ?? 'z') || lum(a) - lum(b),
    years: (a, b) => (b.year ?? 0) - (a.year ?? 0) || lum(a) - lum(b),
  };
  function arrange(k: string) {
    document.querySelectorAll<HTMLElement>('.ls-tuning button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.order === k)));
    const sorted = [...entries].sort(orders[k]); const before = new Map([...rows].map(([id, r]) => [id, r.getBoundingClientRect().top]));
    let group = ''; list.querySelectorAll('.ls-group').forEach(g => g.remove());
    for (const e of sorted) {
      const g = k === 'doing' ? (e.domains?.[0] ?? 'undated') : k === 'years' ? String(e.year ?? 'undated') : '';
      if (g && g !== group) { group = g; const h = document.createElement('li'); h.className = 'ls-group'; h.textContent = g; h.setAttribute('aria-hidden', 'true'); list.append(h); }
      list.append(rows.get(e.id)!);
    }
    viewer.setOrder(sorted);
    if (!reduced) for (const [id, r] of rows) { const d = before.get(id)! - r.getBoundingClientRect().top; if (d) r.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 650, easing: 'cubic-bezier(.2,.7,.1,1)' }); }
    const u = new URL(location.href); u.searchParams.set('by', k); history.replaceState(history.state, '', u);
  }
  document.querySelector('.ls-tuning')!.addEventListener('click', ev => { const b = (ev.target as Element).closest<HTMLElement>('[data-order]'); if (b) arrange(b.dataset.order!); });
  const by = new URL(location.href).searchParams.get('by'); arrange(by && orders[by] ? by : 'colour');
  const deep = location.hash.match(/^#\/at\/(.+)$/); if (deep) { const id = decodeURIComponent(deep[1]); rows.get(id)?.scrollIntoView({ block: 'center' }); viewer.open(id, false); }
}
