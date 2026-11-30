// ICY Horizon — interaction.
// The shore is a day assembled from many days, and it has no beginning or end: it turns, as a day does.
// Three kinds of time are kept apart (2026-11-30):
//   environmental — the sky: light and colour follow the position along the shore (words of light, not clock numbers);
//   recorded      — a piece sits where its own clock put it (camera, post); shown precisely only in Structure and in its details;
//   experienced   — Chad may place a piece in his own time (Studio); untimed pieces float near what they share thoughts with.
// Living creations open as themselves (the running app), with screenshots and recordings only as entrances.
import { livingStage, livingRows } from './living';
type Media = { src: string; thumb: string; w: number; h: number; cols: number; rows: number; contact: string };
type Live = { form: string; url?: string; access: string; embed?: boolean; verbs?: string[]; note?: string; local?: string; previewNote?: string; checked?: string };
type Entry = { id: string; kind: string; title: string; words?: string; hour?: number; hourSource?: string; captured?: string; media?: Media;
  video?: string; youtube?: string; href?: string; ideas?: string[]; links?: string[]; signals?: string[]; elsewhere?: { platform: string; url: string }[];
  featured?: boolean; status?: string; visibility?: string; titleSource?: string; glyph?: string; aspect?: number; audio?: string;
  shoreHour?: number | null; anchor?: string | null; light?: string; experienced?: string; live?: Live; preview?: string };
type Idea = { id: string; words: string; href?: string; status?: string };
type Focus = 'contact' | 'detail' | 'structure' | 'label';
const FOCI: Focus[] = ['contact', 'detail', 'structure', 'label'];

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const wrap24 = (h: number) => ((h % 24) + 24) % 24;
const fmt = (h: number) => { const m = Math.round(wrap24(h) * 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967295; };
const esc = (s: string) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const saveData = !!(navigator as any).connection?.saveData;
const store = { get(k: string) { try { return sessionStorage.getItem(k); } catch { return null; } }, set(k: string, v: string) { try { sessionStorage.setItem(k, v); } catch {} } };
const living = (e: Entry) => !!e.live && e.live.form !== 'writing';

// ── sun + sky ───────────────────────────────────────
function sunTimes(date: Date, lightingDay?: number, lat = 33) {
  const start = new Date(date.getFullYear(), 0, 0);
  const doy = lightingDay ?? Math.floor((+date - +start) / 864e5);
  const decl = 23.44 * Math.sin((2 * Math.PI * (284 + doy)) / 365) * Math.PI / 180;
  const ha = Math.acos(clamp(-Math.tan(lat * Math.PI / 180) * Math.tan(decl), -1, 1)) * 180 / Math.PI;
  const len = (2 * ha) / 15, noon = 13.4; // local clock solar noon (daylight time)
  return { rise: noon - len / 2, set: noon + len / 2 };
}
type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t)) as RGB;
const css = (c: RGB) => `rgb(${c[0]},${c[1]},${c[2]})`;
const lum = (c: RGB) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
function skyKeys(rise: number, set: number) {
  // [hour, skyTop, skyLow, waterTop, waterLow]
  const k: [number, string, string, string, string][] = [
    [0, '#05070d', '#111827', '#0b1018', '#05070b'],
    [rise - 1.4, '#0a0f1f', '#1f2540', '#11151f', '#07090e'],
    [rise - .6, '#2e3756', '#c98d7d', '#4a4651', '#1c1d24'],
    [rise, '#56698f', '#f0b083', '#8c7f78', '#3b3a3d'],
    [rise + 1, '#9fb3c9', '#f3dcbc', '#b4ada2', '#6f6c66'],
    [rise + 3, '#c6d3dc', '#efe9df', '#c9c5ba', '#97948b'],
    [set - 3, '#cad2d6', '#efe6d6', '#c6bfb1', '#938d82'],
    [set - 1, '#a9b0bd', '#f0d1a6', '#b2a593', '#6f665b'],
    [set, '#62657f', '#eb9a62', '#7a6658', '#3a322d'],
    [set + .7, '#262b47', '#7a5463', '#2f2a36', '#15141b'],
    [set + 1.6, '#0b0f1d', '#1a2034', '#0f131c', '#06080c'],
    [24, '#05070d', '#111827', '#0b1018', '#05070b'],
  ];
  return k.map(([h, ...c]) => [h, ...c.map(hex)] as [number, RGB, RGB, RGB, RGB]);
}
// words of light instead of clock numbers
function phases(rise: number, set: number): [number, string][] {
  return [[0, 'deep night'], [rise - 2.4, 'before dawn'], [rise - .9, 'first light'], [rise - .15, 'sunrise'], [rise + .8, 'morning light'],
    [rise + 3.2, 'high light'], [set - 3.2, 'late light'], [set - .8, 'low sun'], [set - .1, 'sunset'], [set + .6, 'dusk'], [set + 1.7, 'night']];
}

// stars: a fixed, seeded sky (the same sky for everyone), a band of faint ones, and a few that breathe
function paintStars() {
  const field = document.querySelector<HTMLCanvasElement>('.hz-starfield'), twinkle = document.querySelector<HTMLCanvasElement>('.hz-twinkle'), water = document.querySelector<HTMLCanvasElement>('.hz-starwater');
  if (!field || !twinkle) return;
  const dpr = Math.min(2, devicePixelRatio || 1), w = Math.ceil(innerWidth * 1.2), h = Math.ceil(innerHeight * .84);
  let seed = 20261130; const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  const prep = (c: HTMLCanvasElement) => { c.width = w * dpr; c.height = h * dpr; const x = c.getContext('2d')!; x.scale(dpr, dpr); return x; };
  const a = prep(field), b = prep(twinkle);
  const tints = ['255,255,255', '255,240,220', '220,230,255', '255,225,200'];
  const dot = (x: CanvasRenderingContext2D, px: number, py: number, r: number, al: number, t: string) => { x.fillStyle = `rgba(${t},${al})`; x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill(); };
  // the band: a soft diagonal haze, thick with faint stars
  a.save(); a.translate(w / 2, h / 2); a.rotate(-.5);
  const g = a.createLinearGradient(0, -h * .16, 0, h * .16); g.addColorStop(0, 'rgba(200,210,255,0)'); g.addColorStop(.5, 'rgba(200,210,255,.06)'); g.addColorStop(1, 'rgba(200,210,255,0)');
  a.fillStyle = g; a.fillRect(-w, -h * .16, w * 2, h * .32); a.restore();
  const n = Math.round(w * h / 2600);
  for (let i = 0; i < n; i++) { const px = rnd() * w, py = rnd() * h, big = rnd(); dot(a, px, py, big > .985 ? 1.3 : big > .9 ? .85 : .5, .25 + rnd() * .7, tints[Math.floor(rnd() * 4)]); }
  for (let i = 0; i < n * .6; i++) { const t = rnd() * 2 - 1, px = w / 2 + t * w * .9 * Math.cos(.5) + (rnd() - .5) * h * .16, py = h / 2 - t * w * .9 * Math.sin(.5) + (rnd() - .5) * h * .16; dot(a, px, py, .4, .12 + rnd() * .3, tints[2]); }
  for (let i = 0; i < 22; i++) { const px = rnd() * w, py = rnd() * h * .8; dot(b, px, py, 1.1 + rnd() * .7, .9, tints[Math.floor(rnd() * 4)]); const halo = b.createRadialGradient(px, py, 0, px, py, 5); halo.addColorStop(0, 'rgba(255,255,255,.35)'); halo.addColorStop(1, 'rgba(255,255,255,0)'); b.fillStyle = halo; b.fillRect(px - 5, py - 5, 10, 10); }
  if (water) { // the sky, faintly, in the water near the horizon (flipped)
    water.width = w * dpr; water.height = h * dpr; const c = water.getContext('2d')!; c.setTransform(1, 0, 0, -1, 0, h * dpr); c.drawImage(field, 0, 0); c.drawImage(twinkle, 0, 0);
  }
}

export function startHorizon() {
  const data = JSON.parse($('#hz-data').textContent || '{}') as { ideas: Idea[]; entries: Entry[]; places: unknown[]; author: boolean; environment: { lightingDay?: number } };
  const body = document.body, shore = $('.hz-shore'), track = $('.hz-track'), ruler = $('.hz-ruler');
  const svg = $<SVGSVGElement>('.hz-threads'), hint = $('.hz-hint'), chrome = $('.hz-chrome');
  const all = data.entries;
  const ideas = new Map(data.ideas.map(i => [i.id, i]));
  const itemsBox = $('.hz-items'), ideasBox = $('.hz-ideas');
  // every piece and thought exists twice along the track (the day, and the day again), so the shore can turn without an end
  const itemEls = new Map<string, HTMLElement[]>($$('.hz-item').map(el => [el.dataset.id!, [el]]));
  const ideaEls = new Map<string, HTMLElement[]>($$('.hz-idea').map(el => [el.dataset.idea!, [el]]));

  // the shore's own days → sky
  let skyMode = (store.get('hz-sky') === 'today' ? 'today' : 'as-photographed') as 'today' | 'as-photographed';
  let rise = 0, set = 0, keys: ReturnType<typeof skyKeys> = [], words: [number, string][] = [];
  const setSky = () => { ({ rise, set } = sunTimes(new Date(), skyMode === 'today' ? undefined : data.environment.lightingDay)); keys = skyKeys(rise, set); words = phases(rise, set);
    const b = document.querySelector<HTMLElement>('[data-hz-sky]'); if (b) { b.textContent = skyMode === 'today' ? 'sky: today' : 'sky: as photographed'; b.setAttribute('aria-pressed', String(skyMode === 'today')); } };
  setSky();
  const phaseAt = (h: number) => { h = wrap24(h); let w = words[0][1]; for (const [s, n] of words) if (h >= s) w = n; return w; };
  const lightHour = (e: Entry) => e.anchor === 'light' && e.light ? ({ sunrise: rise, sunset: set, dusk: set + .8, 'first light': rise - .6, 'high light': (rise + set) / 2 } as Record<string, number>)[e.light] ?? e.shoreHour! : e.shoreHour!;

  // paint contact grids (colour before naming)
  const paint = (c: HTMLCanvasElement, m: Media) => {
    c.width = m.cols; c.height = m.rows; const ctx = c.getContext('2d')!; const img = ctx.createImageData(m.cols, m.rows);
    for (let i = 0; i < m.cols * m.rows; i++) { const v = parseInt(m.contact.slice(i * 6, i * 6 + 6), 16); img.data.set([v >> 16 & 255, v >> 8 & 255, v & 255, 255], i * 4); }
    ctx.putImageData(img, 0, 0);
  };
  const byId = new Map(all.map(e => [e.id, e]));

  // echoes: the second turn of the day (hidden from assistive tech and tab order; still clickable)
  for (const [id, [el]] of itemEls) {
    const c = el.cloneNode(true) as HTMLElement; c.classList.add('hz-echo'); c.setAttribute('aria-hidden', 'true');
    c.querySelectorAll<HTMLElement>('a, [tabindex]').forEach(a => a.tabIndex = -1);
    c.querySelector<HTMLElement>('.hz-frame')?.style.setProperty('view-transition-name', 'none');
    itemsBox.append(c); itemEls.get(id)!.push(c);
  }
  for (const [id, [el]] of ideaEls) {
    const c = el.cloneNode(true) as HTMLElement; c.classList.add('hz-echo'); c.setAttribute('aria-hidden', 'true');
    c.querySelectorAll<HTMLElement>('a, [tabindex]').forEach(a => a.tabIndex = -1); ideasBox.append(c); ideaEls.get(id)!.push(c);
  }
  const openEl = $('.hz-open'); const openEcho = openEl.cloneNode(true) as HTMLElement; track.append(openEcho);
  for (const [id, els] of itemEls) { const e = byId.get(id); if (e?.media) for (const el of els) { const c = el.querySelector('canvas'); if (c) paint(c, e.media); } }

  // ── the turning day: where it begins on screen is only the quietest moment (the widest gap between recorded things) ──
  const anchored = all.filter(e => e.shoreHour != null);
  let S = 4;
  {
    const hs = anchored.map(e => wrap24(lightHour(e))).sort((a, b) => a - b); let best = -1;
    for (let i = 0; i < hs.length; i++) { const a = hs[i], b = i + 1 < hs.length ? hs[i + 1] : hs[0] + 24; if (b - a > best) { best = b - a; S = wrap24(a + (b - a) / 2); } }
  }
  const cyc = (h: number) => wrap24(h - S);
  // untimed pieces are not forced onto an hour: they float beside what they share thoughts or links with, or in the open water
  const want = new Map<string, number>();
  for (const e of anchored) want.set(e.id, cyc(lightHour(e)));
  const afloat = all.filter(e => e.shoreHour == null);
  const lonely: Entry[] = [];
  for (const e of afloat) {
    const rel = anchored.filter(o => o.ideas?.some(i => e.ideas?.includes(i)) || e.links?.includes(o.id) || o.links?.includes(e.id));
    if (!rel.length) { lonely.push(e); continue; }
    let sx = 0, sy = 0; for (const o of rel) { const a = want.get(o.id)! / 24 * Math.PI * 2; sx += Math.cos(a); sy += Math.sin(a); }
    want.set(e.id, wrap24(Math.atan2(sy, sx) / (Math.PI * 2) * 24 + (hash(e.id) - .5) * 1.2));
  }
  lonely.sort((a, b) => hash(a.id) - hash(b.id));
  for (const e of lonely) { // into the widest open water
    const us = [...want.values()].sort((a, b) => a - b); let best = -1, at = 12;
    for (let i = 0; i < us.length; i++) { const a = us[i], b = i + 1 < us.length ? us[i + 1] : us[0] + 24; if (b - a > best) { best = b - a; at = wrap24(a + (b - a) / 2); } }
    if (!us.length) at = hash(e.id) * 24;
    want.set(e.id, at);
  }
  const order = [...all].sort((a, b) => want.get(a.id)! - want.get(b.id)! || a.id.localeCompare(b.id));

  // ── layout ──────────────────────────────────────
  let H = 0, sceneTop = 0, vw = 0, vh = 0, P = 1, pad = 0, anchors: [number, number][] = [];
  type Box = { x: number; y: number; w: number; h: number };
  const pos = new Map<string, Box>();
  const uToX = (u: number) => {
    for (let i = 1; i < anchors.length; i++) if (u <= anchors[i][0]) { const [u0, x0] = anchors[i - 1], [u1, x1] = anchors[i]; return x0 + (x1 - x0) * ((u - u0) / (u1 - u0 || 1)); }
    return anchors[anchors.length - 1][1];
  };
  const ring = (x: number) => ((x - pad) % P + P) % P + pad;
  const xToHour = (x: number) => {
    x = ring(x);
    for (let i = 1; i < anchors.length; i++) if (x <= anchors[i][1]) { const [u0, x0] = anchors[i - 1], [u1, x1] = anchors[i]; return wrap24(S + u0 + (u1 - u0) * ((x - x0) / (x1 - x0 || 1))); }
    return S;
  };
  const hourToX = (h: number) => uToX(cyc(h)); // first turn

  function layout() {
    vw = innerWidth; vh = innerHeight;
    const portrait = vh > vw, short = vh < 500;
    sceneTop = Math.ceil(chrome.getBoundingClientRect().bottom) + 12;
    H = Math.round(vh * (portrait ? .55 : short ? .66 : .6));
    body.style.setProperty('--horizon', H + 'px');
    const base = portrait ? clamp(vh * .21, 130, 240) : clamp(vh * (short ? .4 : .3), 110, 340);
    const gap = portrait ? 30 : 46, perHour = Math.max(vw * .16, 110);
    const available = Math.max(28, H - sceneTop);
    pad = perHour * .6;
    const sizes = order.map(e => {
      const afloat = e.shoreHour == null;
      if (!e.media) return { w: 36, h: vh * (portrait ? .2 : .18) + hash(e.id) * vh * .05, lift: 0 };
      const ar = e.aspect || e.media.w / e.media.h;
      const lift = Math.min(available * .24, Math.round(hash(e.id) * 3) * vh * .03 + (afloat ? vh * .05 : 0));
      const h = Math.min(available - lift, base * (e.featured ? 1.22 : 1) * (ar > 1.4 ? .82 : 1) * (afloat ? .86 : 1), vw * .78 / ar);
      return { w: h * ar, h, lift };
    });
    const labelWidths = sizes.map(({ w, h, lift }, i) => {
      const width = order[i].kind === 'note' ? Math.min(300, vw * .78) : Math.max(w, Math.min(240, vw * .72));
      const el = itemEls.get(order[i].id)![0];
      el.style.cssText = `--w:${w}px;--h:${h}px;--label-w:${width}px;--gap:${lift * 2}px`;
      return width;
    });
    const labelHeights = order.map(e => $('.hz-label', itemEls.get(e.id)![0]).offsetHeight);
    let prevRight = -Infinity; const placed: [number, number][] = [];
    for (const [i, e] of order.entries()) {
      const { w, lift } = sizes[i];
      const h = e.media ? sizes[i].h : Math.min(sizes[i].h, Math.max(24, available - labelHeights[i] - 8));
      const y = H - h - lift;
      const x = Math.max(prevRight + gap, pad + want.get(e.id)! * perHour);
      prevRight = x + labelWidths[i];
      pos.set(e.id, { x, y, w, h }); placed.push([want.get(e.id)!, x + w / 2]);
    }
    P = Math.max(24 * perHour, (isFinite(prevRight) ? prevRight : 0) + gap * 2 - pad);
    anchors = [[0, pad], ...placed, [24, pad + P]];
    for (let i = 1; i < anchors.length; i++) if (anchors[i][1] < anchors[i - 1][1]) anchors[i][1] = anchors[i - 1][1]; // monotonic
    track.style.width = (pad + 2 * P + 2) + 'px';
    for (const [i, e] of order.entries()) {
      const p = pos.get(e.id)!;
      itemEls.get(e.id)!.forEach((el, k) => el.style.cssText = `--x:${p.x + k * P}px;--y:${p.y}px;--w:${p.w}px;--h:${p.h}px;--label-w:${labelWidths[i]}px;--gap:${sizes[i].lift * 2}px`);
    }
    // "Become, slowly." rests in the widest open water of each turn
    let gx = pad, gw = 0, last = pad; for (const [i, e] of order.entries()) { const p = pos.get(e.id)!; if (p.x - last > gw) { gw = p.x - last; gx = last; } last = p.x + labelWidths[i]; }
    if (pad + P - last > gw) { gw = pad + P - last; gx = last; }
    [openEl, openEcho].forEach((el, k) => { el.style.left = (gx + 40 + k * P) + 'px'; el.style.width = Math.max(0, gw - 80) + 'px'; el.hidden = gw < 260; });
    // ruler: words of light (and, only in Structure, the clock)
    ruler.textContent = '';
    for (let k = 0; k < 2; k++) {
      for (const [h, w] of words) { const t = document.createElement('span'); t.className = 'hz-phase'; t.style.left = (hourToX(wrap24(h)) + k * P) + 'px'; t.textContent = w; ruler.append(t); }
      for (let hr = 0; hr < 24; hr++) { const t = document.createElement('span'); t.className = 'hz-tick'; t.style.left = (hourToX(hr) + k * P) + 'px'; if (hr % 3 === 0) t.textContent = fmt(hr); else t.classList.add('minor'); ruler.append(t); }
      const n = document.createElement('span'); n.className = 'hz-tick now'; n.dataset.now = String(k); ruler.append(n);
    }
    for (const selector of ['.hz-phase', '.hz-tick:not(.now):not(.minor)']) {
      const ticks = $$<HTMLElement>(selector, ruler).map(el => ({ el, x: parseFloat(el.style.left), w: el.offsetWidth }));
      let right = -Infinity;
      for (const { el, x, w } of ticks.sort((a, b) => a.x - b.x)) {
        el.hidden = x < right;
        if (!el.hidden) right = x + w + 10;
      }
    }
    placeIdeas();
    drawThreads();
    updateNow();
  }

  function placeIdeas() {
    const boxes: Box[] = [];
    for (const [id, p] of pos) {
      const el = itemEls.get(id)![0], label = $('.hz-label', el);
      const top = p.y + Math.min(0, label.offsetTop);
      const bottom = p.y + Math.max(p.h, label.offsetTop + label.offsetHeight);
      for (const k of [0, 1]) boxes.push({ x: p.x + k * P - 12, y: top - 8, w: Math.max(p.w, label.offsetWidth) + 24, h: bottom - top + 16 });
    }
    const ideaSizes = new Map(data.ideas.map(idea => {
      const [el] = ideaEls.get(idea.id)!;
      return [idea.id, { w: el.offsetWidth, h: el.offsetHeight }];
    }));
    const top = sceneTop, bottom = H - 16, step = 24;
    for (const idea of data.ideas) {
      const els = ideaEls.get(idea.id)!;
      const linked = order.filter(e => e.ideas?.includes(idea.id)).map(e => pos.get(e.id)!).filter(Boolean);
      const med = linked.length ? linked[Math.floor((linked.length - 1) / 2)] : null;
      const cx = med ? med.x + med.w / 2 : pad + hash(idea.id) * P;
      const { w, h } = ideaSizes.get(idea.id)!;
      let best: { x: number; y: number } | null = null;
      for (const dx of [0, -120, 120, -240, 240, -360, 360]) {
        const x = cx - w / 2 + dx + (hash(idea.id + 'x') - .5) * 40;
        for (let y = top + Math.round(hash(idea.id) * 2) * step; y + h < bottom; y += step) {
          const r = { x: x - 16, y: y - 4, w: w + 20, h: h + 8 };
          if (!boxes.some(b => [-P, 0, P].some(turn => r.x + turn < b.x + b.w && r.x + turn + r.w > b.x && r.y < b.y + b.h && r.y + r.h > b.y))) { best = { x, y }; break; }
        }
        if (best) break;
      }
      const crowded = !best; if (!best) best = { x: cx - w / 2, y: top };
      if (!crowded) for (const k of [0, 1]) boxes.push({ x: best.x + k * P - 14, y: best.y - 6, w: w + 28, h: h + 12 });
      els.forEach((el, k) => { el.classList.toggle('crowded', crowded); el.style.cssText = `--x:${best!.x + k * P}px;--y:${best!.y}px`; el.dataset.ax = String(best!.x + k * P - 12); el.dataset.ay = String(best!.y + 10); });
    }
  }

  const threads: { idea: string; entry: string; path: SVGPathElement }[] = [];
  function drawThreads() {
    svg.textContent = ''; threads.length = 0;
    svg.setAttribute('width', track.style.width); svg.setAttribute('height', String(vh));
    for (const e of order) for (const id of e.ideas ?? []) {
      const ie = ideaEls.get(id), p = pos.get(e.id); if (!ie || !p) continue;
      for (const el of ie) {
        const ax = +el.dataset.ax!, ay = +el.dataset.ay!;
        const bx0 = p.x + Math.min(p.w, 36) / 2 + (p.w > 40 ? p.w / 2 - 18 : 0), by = p.y - 4;
        const bx = [bx0 - P, bx0, bx0 + P, bx0 + 2 * P].reduce((a, b) => Math.abs(b - ax) < Math.abs(a - ax) ? b : a);
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', `M${ax},${ay} Q${(ax + bx) / 2},${Math.min(ay, by) - 30} ${bx},${by}`);
        if (Math.abs(ax - bx) < vw * .7) path.classList.add('near');
        svg.append(path); threads.push({ idea: id, entry: e.id, path });
      }
    }
  }

  // highlight relations
  function relate(kind: 'idea' | 'entry' | null, id?: string) {
    const f = body.dataset.focus;
    for (const t of threads) t.path.classList.toggle('on', !!kind && (kind === 'idea' ? t.idea === id : t.entry === id));
    $$('.lit').forEach(el => el.classList.remove('lit'));
    if (kind) for (const t of threads) if (kind === 'idea' ? t.idea === id : t.entry === id) ideaEls.get(t.idea)?.forEach(el => el.classList.add('lit'));
    if (!kind || (f !== 'structure' && f !== 'label')) { $$('.dim').forEach(el => el.classList.remove('dim')); return; }
    const live = new Set<string>(); const liveIdeas = new Set<string>();
    if (kind === 'entry') { live.add(id!); for (const t of threads) if (t.entry === id) liveIdeas.add(t.idea); }
    else { liveIdeas.add(id!); for (const t of threads) if (t.idea === id) live.add(t.entry); }
    itemEls.forEach((els, k) => els.forEach(el => el.classList.toggle('dim', !live.has(k))));
    ideaEls.forEach((els, k) => els.forEach(el => el.classList.toggle('dim', !liveIdeas.has(k))));
  }
  function highlightOn(target: HTMLElement, kind: 'idea' | 'entry', id: string) {
    target.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') relate(kind, id); });
    target.addEventListener('focusin', e => { if ((e.target as HTMLElement).matches(':focus-visible')) relate(kind, id); });
    for (const event of ['pointerleave', 'focusout']) target.addEventListener(event, () => relate(null));
  }
  itemEls.forEach((els, id) => els.forEach(el => highlightOn($('a', el), 'entry', id)));
  ideaEls.forEach((els, id) => els.forEach(el => highlightOn(el, 'idea', id)));

  // ── sky from the light at the centre of view ─────
  let raf = 0, viewHour = 12;
  paintStars(); let starW = innerWidth, starH = innerHeight;
  addEventListener('resize', () => { if (Math.abs(innerWidth - starW) > 80 || Math.abs(innerHeight - starH) > 160) { starW = innerWidth; starH = innerHeight; paintStars(); } });
  const skyLayers = [$<HTMLElement>('.hz-sky').style, ...$$<HTMLElement>('.hz-focus').map(e => e.style)]; let wasDark: boolean | null = null;
  const last = new Map<string, string>();
  const put = (st: CSSStyleDeclaration, k: string, v: string) => { const key = (st === body.style ? 'b' : 's') + k; if (last.get(key) !== v) { last.set(key, v); st.setProperty(k, v); } };
  function sky() {
    raf = 0;
    const cx = shore.scrollLeft + vw / 2;
    const hr = viewHour = xToHour(cx);
    let i = 1; while (i < keys.length - 1 && keys[i][0] < hr) i++;
    const a = keys[i - 1], b = keys[i], t = clamp((hr - a[0]) / (b[0] - a[0] || 1), 0, 1);
    const [st, sl, wt, wl] = [1, 2, 3, 4].map(k => mix(a[k] as RGB, b[k] as RGB, t));
    for (const s of skyLayers) { s.setProperty('--sky-top', css(st)); s.setProperty('--sky-low', css(sl)); s.setProperty('--water-top', css(wt)); s.setProperty('--water-low', css(wl)); }
    const dark = lum(st) < .38 || lum(mix(st, sl, .55)) < .42;
    body.style.setProperty('--sky-low', css(dark ? mix(sl, [11, 15, 29], .74) : mix(sl, [247, 242, 230], .72)));
    if (dark !== wasDark) {
      wasDark = dark;
      body.toggleAttribute('data-dark', dark);
      body.style.setProperty('--ink', dark ? '#fff5e6' : '#18231f');
      body.style.setProperty('--ink-soft', dark ? '#eee7dd' : '#303a35');
      body.style.setProperty('--line', dark ? 'rgba(255,245,230,.42)' : 'rgba(24,35,31,.35)');
    }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', css(st));
    const elev = Math.sin(Math.PI * (hr - rise) / (set - rise)), sk = skyLayers[0];
    sk.setProperty('--sun-y', (H - elev * H * .72) + 'px'); sk.setProperty('--sun-x', (reduced ? 74 : 74 - (cx % vw) / vw * 4) + 'vw');
    sk.setProperty('--sun-a', String(clamp(elev * 4 + .3, 0, 1)));
    sk.setProperty('--stars', String(clamp(-elev * 3, 0, .85)));
    // the night's own light: the moon crosses while the sun is away (position follows the share of night already passed)
    const night = 24 - (set - rise), nt = wrap24(hr - set) / night, moonUp = nt > 0 && nt < 1;
    const moonA = moonUp ? clamp(Math.sin(Math.PI * nt) * 3 - .25, 0, .95) : 0;
    const moonX = 18 + nt * 64, sunX = reduced ? 74 : 74 - (cx % vw) / vw * 4;
    put(sk, '--moon-x', moonX.toFixed(1) + 'vw'); put(sk, '--moon-y', (H - Math.sin(Math.PI * clamp(nt, 0, 1)) * H * .62).toFixed(0) + 'px'); put(sk, '--moon-a', moonA.toFixed(2));
    // low light lies on the water as a path and makes the horizon glow; the moon lays a fainter, colder path
    const low = elev > -.42 ? clamp(1 - Math.abs(elev + .06) * 2.4, 0, 1) : 0; // through sunset into the afterglow
    const sunGlade = elev > 0 ? clamp(elev * 9, 0, 1) * (.32 + .68 * clamp(1 - elev * 1.5, 0, 1)) : 0;
    const moonGlade = moonA * .55;
    const bySun = sunGlade >= moonGlade;
    put(sk, '--glade', Math.max(sunGlade, moonGlade).toFixed(2)); put(sk, '--glade-x', (bySun ? sunX : moonX).toFixed(1) + 'vw');
    put(sk, '--glade-c', bySun ? css(mix(mix(sl, [255, 236, 200], .45), [255, 170, 90], low * .6)).slice(4, -1) : '214,222,245');
    put(sk, '--glow', (low * .9).toFixed(2));
    if (!reduced) put(sk, '--star-turn', (wrap24(hr - set) * 1.6).toFixed(1) + 'deg');
    // and the same light on the pictures: warm when the sun is low, blue at night, nothing at high light
    const stars = clamp(-elev * 3, 0, 1);
    put(body.style, '--tint', low > .02 ? `rgba(255,${Math.round(150 + 40 * elev)},90,${(low * .13).toFixed(3)})` : stars > .02 ? `rgba(18,28,70,${(stars * .2).toFixed(3)})` : 'transparent');
    drawCycle(hr);
    cull();
  }

  // off-screen pieces stay in the DOM but stop painting; moving pieces near the centre come alive (muted loops)
  const loops = new Map<HTMLElement, HTMLVideoElement>();
  function cull() {
    const s = shore.scrollLeft, lo = s - vw * .8, hi = s + vw * 1.8, mid = s + vw / 2;
    const near: [number, HTMLElement, Entry][] = [];
    for (const [id, els] of itemEls) {
      const p = pos.get(id); if (!p) continue; const e = byId.get(id)!;
      els.forEach((el, k) => {
        const x = p.x + k * P; const o = x + Math.max(p.w, 260) < lo || x > hi; if (o !== el.classList.contains('hz-off')) el.classList.toggle('hz-off', o);
        if (!o && (e.preview || e.video) && e.media) near.push([Math.abs(x + p.w / 2 - mid), el, e]);
      });
    }
    const f = body.dataset.focus; const allow = !reduced && !saveData && (f === 'detail' || f === 'structure') && !viewer.open;
    near.sort((a, b) => a[0] - b[0]);
    const want = new Set(allow ? near.filter(([d]) => d < vw * .55).slice(0, 2).map(([, el]) => el) : []);
    for (const [, el, e] of near) if (want.has(el) && !loops.has(el)) {
      const v = document.createElement('video'); v.className = 'hz-loop'; v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto'; v.setAttribute('aria-hidden', 'true');
      v.poster = e.media!.thumb; v.src = (e.preview || e.video)!; el.querySelector('.hz-frame')?.append(v); loops.set(el, v);
    }
    for (const [el, v] of loops) { if (want.has(el)) { if (v.paused) v.play().then(() => el.classList.add('is-playing')).catch(() => {}); } else { v.pause(); el.classList.remove('is-playing'); } }
  }

  // ── travelling: a turning day has no ends. Normalise (invisibly) to the middle turn when the shore comes to rest. ──
  // glides use the browser's own smooth scrolling; normalising only ever happens once the shore is at rest, so it never interrupts one
  let glideUntil = 0, restT = 0, pressing = false;
  const gliding = () => performance.now() < glideUntil;
  const normalise = () => { const c = shore.scrollLeft + vw / 2; if (c < pad + P * .5) shore.scrollLeft += P; else if (c > pad + P * 1.5) shore.scrollLeft -= P; };
  const nearestCentre = (x: number) => { const c = shore.scrollLeft + vw / 2; let best = x, d = Infinity; for (const k of [-1, 0, 1, 2]) { const t = x + k * P; if (t - vw / 2 < 0 || t + vw / 2 > pad + 2 * P) continue; if (Math.abs(t - c) < d) { d = Math.abs(t - c); best = t; } } return best; };
  function glideTo(centre: number, ms = reduced ? 0 : 900) {
    const to = clamp(centre - vw / 2, 0, pad + 2 * P - vw);
    glideUntil = ms > 0 ? performance.now() + ms : 0;
    shore.scrollTo({ left: to, behavior: ms > 0 ? 'smooth' : 'auto' });
  }
  const goHour = (h: number, smooth = !reduced) => glideTo(nearestCentre(hourToX(h)), smooth ? 900 : 0);
  const by = (dx: number) => glideTo(shore.scrollLeft + vw / 2 + dx, reduced ? 0 : 600);
  shore.addEventListener('scroll', () => {
    if (!raf) raf = requestAnimationFrame(sky);
    clearTimeout(restT); restT = window.setTimeout(() => { if (!pressing && !drifting) { glideUntil = 0; normalise(); } }, 180);
    const s = shore.scrollLeft; if (s < 2 || s > pad + 2 * P - vw - 2) normalise(); // hard edges: never stop the visitor
  }, { passive: true });
  shore.addEventListener('pointerdown', () => { pressing = true; stopDrift(); glideUntil = 0; });
  addEventListener('pointerup', () => { pressing = false; }); addEventListener('pointercancel', () => { pressing = false; });
  shore.addEventListener('wheel', e => { stopDrift(); glideUntil = 0; if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; shore.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 32 : 1); e.preventDefault(); }, { passive: false });

  // let it pass: the day moves by itself, slowly (only when asked)
  let drifting = false, driftRaf = 0, driftLast = 0, driftAcc = 0;
  const driftBtn = $<HTMLButtonElement>('[data-hz-drift]');
  function stopDrift() { if (!drifting) return; drifting = false; cancelAnimationFrame(driftRaf); driftBtn.setAttribute('aria-pressed', 'false'); driftBtn.innerHTML = '<span class="hz-long">let it </span>pass'; }
  driftBtn.addEventListener('click', () => {
    if (drifting) return stopDrift();
    drifting = true; driftBtn.setAttribute('aria-pressed', 'true'); driftBtn.innerHTML = 'hold'; driftLast = performance.now(); driftAcc = shore.scrollLeft;
    const speed = Math.max(vw * .16, 110) / (reduced ? 30 : 12); // one hour of light every 12 s
    const tick = (t: number) => { if (!drifting) return; driftAcc += speed * (t - driftLast) / 1000; driftLast = t;
      if (driftAcc + vw / 2 > pad + P * 1.5) driftAcc -= P; shore.scrollLeft = driftAcc; driftRaf = requestAnimationFrame(tick); };
    driftRaf = requestAnimationFrame(tick);
    say('The day passes by itself. Touch, scroll or press hold to stop.', 4200);
  });

  // ── the cycle: a small sky-dial (noon at the top, midnight at the bottom). Drag around it to travel. ──
  const cycleEl = $('.hz-cycle'), cyWord = $('.hz-cy-word'), cySun = $<SVGCircleElement>('.hz-cy-sun'), cyYou = $<SVGCircleElement>('.hz-cy-you'), cyDay = $<SVGPathElement>('.hz-cy-day');
  const ang = (h: number) => (h - 12) / 24 * Math.PI * 2 - Math.PI / 2;
  const pt = (h: number, r = 15) => [Math.cos(ang(h)) * r, Math.sin(ang(h)) * r];
  const nowHour = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
  function drawCycle(h: number) {
    const [x, y] = pt(h); cySun.setAttribute('cx', x.toFixed(2)); cySun.setAttribute('cy', y.toFixed(2));
    const [yx, yy] = pt(nowHour(), 15); cyYou.setAttribute('cx', yx.toFixed(2)); cyYou.setAttribute('cy', yy.toFixed(2));
    const w = phaseAt(h); if (cyWord.textContent !== w) cyWord.textContent = w;
    const vn = String(Math.round(h)), vt = w + (Math.abs(wrap24(h - nowHour() + 12) - 12) < .5 ? ', as outside your window now' : '');
    if (cycleEl.getAttribute('aria-valuenow') !== vn) cycleEl.setAttribute('aria-valuenow', vn); if (cycleEl.getAttribute('aria-valuetext') !== vt) cycleEl.setAttribute('aria-valuetext', vt);
  }
  const drawDayArc = () => { const [ax, ay] = pt(rise), [bx, by2] = pt(set); cyDay.setAttribute('d', `M${ax.toFixed(2)},${ay.toFixed(2)} A15,15 0 ${set - rise > 12 ? 1 : 0} 1 ${bx.toFixed(2)},${by2.toFixed(2)}`); };
  drawDayArc();
  let cyDrag = false, cyTarget = 12;
  const cyHour = (e: PointerEvent) => { const r = cycleEl.querySelector('svg')!.getBoundingClientRect(); const a = Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); return wrap24((a + Math.PI / 2) / (Math.PI * 2) * 24 + 12); };
  cycleEl.addEventListener('pointerdown', e => { cyDrag = true; stopDrift(); cycleEl.setPointerCapture(e.pointerId); goHour(cyHour(e), false); e.preventDefault(); });
  cycleEl.addEventListener('pointermove', e => { if (cyDrag) goHour(cyHour(e), false); });
  cycleEl.addEventListener('pointerup', () => { cyDrag = false; normalise(); }); cycleEl.addEventListener('pointercancel', () => { cyDrag = false; });
  cycleEl.addEventListener('keydown', e => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (d) { // each press moves on by about an hour of light, from where the last press was heading (presses accumulate during a glide)
      e.preventDefault(); e.stopPropagation(); stopDrift();
      let h = (gliding() ? cyTarget : viewHour) + d; const c = shore.scrollLeft + vw / 2;
      for (let i = 0; i < 24 && Math.abs(nearestCentre(hourToX(h)) - c) < 12; i++) h += d;
      cyTarget = wrap24(h); goHour(cyTarget);
    } else if (e.key === 'Home') { e.preventDefault(); cyTarget = nowHour(); goHour(cyTarget); }
  });

  // ── now ───────────────────────────────────────────
  function updateNow() { for (const t of $$<HTMLElement>('[data-now]', ruler)) t.style.left = (hourToX(nowHour()) + +t.dataset.now! * P) + 'px'; }
  $('[data-hz-now]').addEventListener('click', () => { stopDrift(); goHour(nowHour()); });
  setInterval(updateNow, 30000);

  // Keep the same controls and state when the toolbar folds on narrow screens.
  const compact = matchMedia('(max-width: 1020px)');
  const more = $<HTMLDetailsElement>('.hz-more');
  const morePanel = $('.hz-more-panel', more);
  const skyControl = $('[data-hz-sky]');
  const waysIn = $('.hz-ways');
  const skyHome = document.createComment('Horizon sky control');
  skyControl.before(skyHome);
  const layoutToolbar = () => {
    if (compact.matches) morePanel.append(skyControl, waysIn);
    else {
      skyHome.after(skyControl);
      more.before(waysIn);
      more.open = false;
    }
  };
  compact.addEventListener('change', layoutToolbar);
  layoutToolbar();
  const closeMore = () => {
    more.open = false;
    more.querySelector('summary')?.focus();
  };
  skyControl.addEventListener('click', () => { if (more.open) closeMore(); });
  document.addEventListener('pointerdown', event => { if (more.open && !more.contains(event.target as Node)) more.open = false; });
  more.addEventListener('keydown', event => { if (event.key === 'Escape') closeMore(); });

  // ── elsewhere: a place to step aside to, not a stop at the end of the day ──
  const elseDlg = $<HTMLDialogElement>('.hz-else');
  $('[data-hz-else]').addEventListener('click', () => elseDlg.showModal());
  elseDlg.addEventListener('click', e => { if (e.target === elseDlg) elseDlg.close(); });

  // ── resolution dial ──────────────────────────────
  const say = (t: string, ms = 6000) => { hint.textContent = t; hint.style.opacity = '1'; clearTimeout((say as any).t); (say as any).t = setTimeout(() => (hint.style.opacity = '0'), ms); };
  const focusWords: Record<Focus, string> = {
    contact: 'Contact — light and colour, before anything is named.',
    detail: 'Detail — the things themselves. Moving things move.',
    structure: 'Structure — what connects to what, and when the clocks say it was.',
    label: 'Label — the words come forward; the images recede.',
  };
  let focusChosen = false;
  function setFocus(f: Focus, announce = true) {
    if (announce) focusChosen = true;
    const changed = body.dataset.focus !== f;
    body.dataset.focus = f;
    $$('.hz-focus button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.focus === f)));
    if (announce) say(focusWords[f], 3800);
    store.set('hz-focus', f);
    if (viewer.open) renderViewer();
    if (changed) relayout();
    else cull();
  }
  document.addEventListener('click', e => { const b = (e.target as Element).closest<HTMLElement>('.hz-focus button'); if (b) setFocus(b.dataset.focus as Focus); });
  document.addEventListener('keydown', e => {
    if ((e.target as Element).closest('input,textarea,select,iframe,.hz-cycle') || e.metaKey || e.ctrlKey || e.altKey || elseDlg.open) return;
    const n = FOCI.indexOf(body.dataset.focus as Focus);
    if (/^[1-4]$/.test(e.key)) setFocus(FOCI[+e.key - 1]);
    else if (e.key === '+' || e.key === '=') setFocus(FOCI[Math.min(3, n + 1)]);
    else if (e.key === '-') setFocus(FOCI[Math.max(0, n - 1)]);
    else if (!viewer.open && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !(e.target as Element).closest('.hz-focus')) { stopDrift(); by((e.key === 'ArrowRight' ? 1 : -1) * vw * .6); e.preventDefault(); }
  });
  document.addEventListener('keydown', (e: KeyboardEvent) => {
    const g = (e.target as Element).closest?.('.hz-focus'); if (!g || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const n = FOCI.indexOf(body.dataset.focus as Focus), f = FOCI[clamp(n + (e.key === 'ArrowRight' ? 1 : -1), 0, 3)];
    setFocus(f); g.querySelector<HTMLElement>(`[data-focus="${f}"]`)?.focus();
  }, true);

  // ── viewer ────────────────────────────────────────
  const viewer = $<HTMLDialogElement>('.hz-viewer'), stage = $('.hz-stage', viewer), info = $('.hz-info', viewer);
  const dial = $('.hz-focus').cloneNode(true) as HTMLElement; viewer.insertBefore(dial, $('.hz-vbar', viewer));
  let current = -1, lastFocus: HTMLElement | null = null;
  const zoom = { s: 1, x: 0, y: 0 };
  const apply = () => { const z = stage.querySelector<HTMLElement>('.hz-zoom'); if (z) z.style.transform = `translate(${zoom.x}px,${zoom.y}px) scale(${zoom.s})`; };
  const ordered = () => order;

  function open(id: string, push = true) {
    const i = ordered().findIndex(e => e.id === id); if (i < 0) return;
    stopDrift();
    if (!viewer.open) { lastFocus = document.activeElement as HTMLElement; viewer.showModal(); }
    current = i; zoom.s = 1; zoom.x = zoom.y = 0; stageFor(ordered()[i]); renderViewer(); cull();
    const h = `#/at/${id}`;
    if (location.hash !== h) push && !location.hash.startsWith('#/at/') ? history.pushState({ hz: 1 }, '', h) : history.replaceState({ hz: 1 }, '', h);
    const p = pos.get(id); if (p) glideTo(nearestCentre(p.x + p.w / 2), 0);
  }
  function close() {
    if (!viewer.open) return;
    stage.textContent = ''; viewer.close(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (location.hash.startsWith('#/at/')) history.state?.hz ? history.back() : history.replaceState(null, '', location.pathname + location.search);
    const el = current >= 0 ? itemEls.get(ordered()[current].id)?.[0].querySelector('a') : lastFocus; (el as HTMLElement | null)?.focus({ preventScroll: true });
    cull();
  }
  const step = (d: number) => { const n = ordered().length; open(ordered()[(current + d + n) % n].id, false); };

  function stageFor(e: Entry) {
    stage.textContent = ''; stage.dataset.kind = e.kind;
    if (e.media && !living(e)) {
      const c = document.createElement('canvas'); c.className = 'hz-vcontact'; paint(c, e.media); c.setAttribute('aria-hidden', 'true'); stage.append(c);
    }
    if (living(e)) stage.append(livingStage(e, { author: data.author, reduced, className: 'hz-vimg' }));
    else if (e.kind === 'photo' && e.media) {
      const img = new Image(); img.className = 'hz-zoom hz-vimg'; img.alt = e.title; img.src = e.media.src; img.draggable = false; img.decoding = 'async'; stage.append(img);
    } else if (e.kind === 'video' && e.video) {
      const v = document.createElement('video'); v.className = 'hz-vimg'; v.controls = true; v.playsInline = true; v.preload = 'metadata'; v.poster = e.media?.src ?? ''; v.src = e.video; v.setAttribute('aria-label', e.title); stage.append(v);
    } else if (e.kind === 'clip' && e.youtube) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'hz-facade hz-vimg';
      b.innerHTML = `<img src="${e.media?.src ?? ''}" alt=""><span>▶ play here</span>`; b.setAttribute('aria-label', `Play ${e.title}`);
      b.addEventListener('click', () => {
        const f = document.createElement('iframe'); f.className = 'hz-vimg'; f.title = e.title; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true;
        f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(e.youtube!)}?autoplay=1&playsinline=1&rel=0`;
        f.style.setProperty('--ar', String(e.aspect || (e.media ? e.media.w / e.media.h : 16 / 9))); b.replaceWith(f);
      });
      stage.append(b);
    } else if (e.kind === 'sound' && e.audio) {
      const d = document.createElement('div'); d.className = 'hz-soundstage hz-vimg';
      d.innerHTML = `${e.media ? `<img src="${e.media.src}" alt="Waveform of ${esc(e.title)}">` : ''}<audio controls preload="metadata" src="${e.audio}" aria-label="${esc(e.title)}"></audio>`;
      stage.append(d);
    } else if (e.kind === 'note') {
      // an archived post, quoted as it was written (wording, line breaks, date and source kept)
      const d = document.createElement('figure'); d.className = 'hz-quotestage hz-vimg';
      const day = e.captured ? new Date(e.captured).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
      const src = e.live?.url ?? e.elsewhere?.find(x => x.platform === 'x')?.url;
      d.innerHTML = `<span class="g" aria-hidden="true">❝</span><blockquote>${esc(e.words ?? e.title)}</blockquote><figcaption>— Chad, on X${day ? ` · <time datetime="${esc(e.captured!.slice(0, 10))}">${day}</time>` : ''}</figcaption>${src ? `<a class="go" href="${esc(src)}" target="_blank" rel="noopener">read it where it was said ↗</a>` : ''}`;
      stage.append(d);
    } else {
      const d = document.createElement('div'); d.className = 'hz-textstage hz-vimg';
      const go = e.kind === 'note' ? (e.live?.url ? `<a class="go" href="${esc(e.live.url)}" target="_blank" rel="noopener">read it where it was said ↗</a>` : '')
        : e.href && e.href !== '#' ? `<a class="go" href="${e.href}"${/^https?:/.test(e.href) ? ' target="_blank" rel="noopener"' : ''}>${e.kind === 'room' ? 'enter the room →' : 'open it ↗'}</a>` : '';
      d.innerHTML = `<span class="g">${esc(e.glyph ?? '·')}</span><h2>${esc(e.title)}</h2>${e.words ? `<p>${esc(e.words)}</p>` : ''}${go}`;
      stage.append(d);
    }
  }

  // the three times, each in its own words
  function timeRows(e: Entry) {
    const month = e.captured ? new Date(e.captured.length === 7 ? e.captured + '-15T12:00:00' : e.captured).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : '';
    const rows: [string, string][] = [];
    if (e.anchor === 'recorded') rows.push(['recorded', `${fmt(e.hour!)} · ${e.hourSource === 'exif' ? 'by the camera' : 'by the post itself'}${month ? ` · ${month}` : ''}`]);
    else if (e.hourSource === 'file') rows.push(['recorded', `no capture time · the file was saved ${month} (saving is not making)`]);
    else rows.push(['recorded', 'no clock recorded it']);
    if (e.shoreHour != null) rows.push(['the light', `${phaseAt(lightHour(e))}${e.anchor === 'light' ? ' — placed by the light it shows' : e.anchor === 'experienced' ? ' — placed by Chad, in his own time' : ''}`]);
    else rows.push(['on the shore', 'afloat: not tied to an hour; it rests near what it shares thoughts with']);
    if (e.experienced) rows.push(['for Chad', e.experienced]);
    else if (data.author) rows.push(['your time', 'not written (optional) — the Studio can hold your own sense of when this belongs']);
    return rows.map(([k, v]) => `<div class="row"><span class="k">${k}</span>${esc(v)}</div>`).join('');
  }
  const livingInfo = (e: Entry) => livingRows(e, (k, v) => `<div class="row"><span class="k">${k}</span>${v}</div>`);

  function renderViewer() {
    const e = ordered()[current]; if (!e) return; const f = body.dataset.focus as Focus;
    const c = stage.querySelector<HTMLElement>('.hz-vcontact'), m = stage.querySelector<HTMLElement>('.hz-vimg');
    if (c) c.style.display = f === 'contact' ? 'block' : 'none';
    if (m) m.style.display = f === 'contact' && c ? 'none' : '';
    if (c && f === 'contact' && e.media) { c.style.aspectRatio = `${e.media.w}/${e.media.h}`; c.style.width = 'auto'; c.style.height = '100%'; c.style.maxWidth = '100%'; }
    const cross = `<div class="row"><span class="k">see it in</span><a class="chip" data-cross href="/constellation.html#/at/${encodeURIComponent(e.id)}">Constellation</a><a class="chip" data-cross href="/listen.html#/at/${encodeURIComponent(e.id)}">Listening</a><a class="chip" href="/field-index.html#${encodeURIComponent(e.id)}">List</a></div>`;
    const related = ordered().filter(o => o.id !== e.id && (o.ideas?.some(i => e.ideas?.includes(i)) || e.links?.includes(o.id))).slice(0, 6);
    if (f === 'contact') info.innerHTML = `<p class="row"><span class="k">contact</span>${living(e) ? 'a living thing — wake it to meet it' : 'colour and light, before naming'}</p>`;
    else if (f === 'detail') info.innerHTML = e.kind === 'note' ? `<p class="row"><span class="k">from the archive</span>an original post on X, kept in its own words</p>` : `<p class="row"><span class="k">${esc(living(e) ? e.live!.form : e.kind)}</span>${esc(e.title)}</p>${living(e) && e.live!.verbs?.length ? `<p class="row"><span class="k">in it you can</span>${e.live!.verbs.map(v => `<span class="verb">${esc(v)}</span>`).join('')}</p>` : ''}`;
    else if (f === 'structure') info.innerHTML = `
      ${timeRows(e)}${livingInfo(e)}
      ${e.signals?.length ? `<div class="row"><span class="k">signals</span>${e.signals.map(esc).join(' · ')}</div>` : ''}
      ${e.ideas?.length ? `<div class="row"><span class="k">touches</span>${e.ideas.map(i => ideas.get(i)).filter(Boolean).map(i => `<button class="chip" data-idea-go="${i!.id}">${esc(i!.words)}</button>`).join('')}</div>` : ''}
      ${related.length ? `<div class="row"><span class="k">near it</span>${related.map(r => `<button class="chip" data-open="${r.id}">${esc(r.title)}</button>`).join('')}</div>` : ''}
      ${e.elsewhere?.length ? `<div class="row"><span class="k">also on</span>${e.elsewhere.map(x => `<a class="chip" href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.platform)}</a>`).join('')}</div>` : ''}${cross}`;
    else info.innerHTML = `${e.kind === 'note' ? '<p class="row"><span class="k">post</span>from the X archive</p>' : `<h2>${esc(e.title)}</h2>${e.words ? `<p>${esc(e.words)}</p>` : ''}`}${e.experienced ? `<p class="row"><span class="k">for Chad</span>${esc(e.experienced)}</p>` : ''}${(e.ideas ?? []).map(i => ideas.get(i)).filter(Boolean).map(i => `<blockquote>${esc(i!.words)}</blockquote>`).join('')}${data.author && e.titleSource === 'placeholder' ? '<p class="row"><span class="k">studio</span>placeholder caption — replace it with your own words</p>' : ''}${cross}`;
  }
  info.addEventListener('click', ev => {
    const t = ev.target as HTMLElement; const o = t.closest<HTMLElement>('[data-open]'); if (o) return open(o.dataset.open!, false);
    const g = t.closest<HTMLElement>('[data-idea-go]'); if (g) { close(); setFocus('structure'); setTimeout(() => { const el = ideaEls.get(g.dataset.ideaGo!)?.[0]; if (el) { glideTo(nearestCentre(parseFloat(el.style.getPropertyValue('--x')) + 120)); relate('idea', g.dataset.ideaGo!); } }, 60); }
  });
  $('.hz-vbar', viewer).addEventListener('click', ev => { const v = (ev.target as HTMLElement).closest<HTMLElement>('[data-v]')?.dataset.v; if (v === 'close') close(); if (v === 'next') step(1); if (v === 'prev') step(-1); });
  viewer.addEventListener('cancel', ev => { ev.preventDefault(); if (document.fullscreenElement) return; close(); });
  viewer.addEventListener('keydown', e => { if ((e.target as Element).closest('iframe')) return; if (e.key === 'ArrowRight' && zoom.s === 1) step(1); if (e.key === 'ArrowLeft' && zoom.s === 1) step(-1); });

  // pinch / pan / swipe / double-tap / wheel on the stage (never over a living app, a video or a control)
  const pts = new Map<number, { x: number; y: number }>(); let start: { d: number; s: number; mx: number; my: number; x: number; y: number; px: number; py: number } | null = null; let lastTap = 0;
  const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const mid = () => { const v = [...pts.values()]; return { x: v.reduce((s, p) => s + p.x, 0) / v.length, y: v.reduce((s, p) => s + p.y, 0) / v.length }; };
  const zoomAt = (ns: number, cx: number, cy: number) => {
    const z = stage.querySelector<HTMLElement>('.hz-zoom'); if (!z) return; ns = clamp(ns, 1, 6);
    const r = z.getBoundingClientRect(); const lx = (cx - r.left) / zoom.s, ly = (cy - r.top) / zoom.s;
    zoom.x += (cx - r.left) - lx * ns; zoom.y += (cy - r.top) - ly * ns; zoom.s = ns; if (ns === 1) zoom.x = zoom.y = 0; apply();
  };
  stage.addEventListener('pointerdown', e => {
    if ((e.target as Element).closest('video,iframe,a,button,.hz-livestage.is-awake')) return;
    stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const m = mid(); start = { d: pts.size > 1 ? dist() : 0, s: zoom.s, mx: m.x, my: m.y, x: zoom.x, y: zoom.y, px: e.clientX, py: e.clientY };
  });
  stage.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId) || !start) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size > 1 && start.d) { const m = mid(); zoomAt(start.s * dist() / start.d, m.x, m.y); }
    else if (zoom.s > 1) { zoom.x = start.x + e.clientX - start.px; zoom.y = start.y + e.clientY - start.py; apply(); }
  });
  const up = (e: PointerEvent) => {
    if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId);
    if (start && pts.size === 0 && zoom.s === 1) {
      const dx = e.clientX - start.px, dy = e.clientY - start.py;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
      else if (dy > 110 && Math.abs(dy) > Math.abs(dx)) close();
      else if (Math.abs(dx) < 8 && Math.abs(dy) < 8) { const now = performance.now(); if (now - lastTap < 300) { zoomAt(2.5, e.clientX, e.clientY); lastTap = 0; } else lastTap = now; }
    } else if (start && pts.size === 0 && Math.abs(e.clientX - start.px) < 8 && Math.abs(e.clientY - start.py) < 8) { const now = performance.now(); if (now - lastTap < 300) { zoomAt(1, e.clientX, e.clientY); lastTap = 0; } else lastTap = now; }
    if (pts.size === 0) start = null; else { const m = mid(); start = { d: pts.size > 1 ? dist() : 0, s: zoom.s, mx: m.x, my: m.y, x: zoom.x, y: zoom.y, px: m.x, py: m.y }; }
  };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => { if (!stage.querySelector('.hz-zoom')) return; e.preventDefault(); zoomAt(zoom.s * Math.exp(-e.deltaY / 400), e.clientX, e.clientY); }, { passive: false });

  // links to items
  document.addEventListener('click', e => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a.hz-hit'); if (!a) return;
    e.preventDefault(); open(a.getAttribute('href')!.slice(5));
  });
  const fromHash = () => { const m = location.hash.match(/^#\/at\/(.+)$/); if (m) open(decodeURIComponent(m[1]), false); else if (viewer.open) { stage.textContent = ''; viewer.close(); } };
  addEventListener('popstate', fromHash);

  // crossing into another environment: the piece you're holding carries the view transition
  info.addEventListener('click', ev => {
    const a = (ev.target as Element).closest<HTMLAnchorElement>('a[data-cross]'); if (!a) return;
    const id = ordered()[current]?.id; if (!id) return;
    itemEls.get(id)?.[0].querySelector<HTMLElement>('.hz-frame')?.style.setProperty('view-transition-name', 'none');
    stage.querySelector<HTMLElement>('.hz-vimg')?.style.setProperty('view-transition-name', `item-${id}`);
  }, true);

  // discoverability: edge steps, and a hint that stays until the visitor first moves
  $$('[data-hz-step]').forEach(b => b.addEventListener('click', () => { stopDrift(); by(+b.dataset.hzStep! * vw * .7); }));
  let moved = !!store.get('hz-moved');
  shore.addEventListener('scroll', () => { if (!moved && Math.abs(shore.scrollLeft - startX) > vw * .25 && Math.abs(shore.scrollLeft - startX) < P * .9) { moved = true; store.set('hz-moved', '1'); body.classList.add('hz-has-moved'); } }, { passive: true });
  if (moved) body.classList.add('hz-has-moved');
  $('[data-hz-sky]').addEventListener('click', () => { const h = viewHour; skyMode = skyMode === 'today' ? 'as-photographed' : 'today'; store.set('hz-sky', skyMode); setSky(); drawDayArc(); layout(); goHour(h, false); sky();
    say(skyMode === 'today' ? 'Sky follows today\'s sunrise and sunset (an approximation, not an astronomical simulation).' : 'Sky follows the days the photographs were taken.', 5000); });

  // ── start ─────────────────────────────────────────
  function relayout() {
    const h = viewHour;
    layout();
    goHour(h, false);
    sky();
  }
  let resizeT = 0, startX = 0;
  const watchChrome = new ResizeObserver(() => {
    clearTimeout(resizeT);
    resizeT = window.setTimeout(relayout, 120);
  });
  watchChrome.observe(chrome);
  addEventListener('resize', () => { clearTimeout(resizeT); resizeT = window.setTimeout(relayout, 120); });
  document.fonts.ready.then(relayout);
  layout();
  const deep = location.hash.match(/^#\/at\/(.+)$/);
  if (location.hash === '#hz-elsewhere') { goHour(nowHour(), false); elseDlg.showModal(); } else if (!deep) goHour(nowHour(), false);
  startX = shore.scrollLeft;
  sky();
  const saved = store.get('hz-focus') as Focus | null;
  const seen = store.get('hz-seen');
  if (reduced || seen) setFocus(saved && FOCI.includes(saved) ? saved : 'detail', false);
  else {
    // seeing before naming: the shore arrives as colour, then resolves
    say('Contact — light and colour, before anything is named.', 2600);
    setTimeout(() => {
      store.set('hz-seen', '1');
      if (focusChosen) return;
      setFocus('detail', false);
      say(`Outside your window: ${phaseAt(nowHour())}. The day here turns without end — move through it, or let it pass · turn the dial: contact, detail, structure, label.`, 8000);
    }, 1500);
  }
  if (deep) open(decodeURIComponent(deep[1]), false);
}
