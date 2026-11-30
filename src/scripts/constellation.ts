// ICY Constellation. Pieces keep a constant on-screen size; their world positions come from a "lens".
// Changing lens tweens every piece to its new place: the regrouping is the transition between environments.
import { createViewer, type FEntry, type FIdea } from './field-viewer';

type P = { x: number; y: number };
type Lens = 'thoughts' | 'doing' | 'years' | 'clock';
type Anchor = { x: number; y: number; label: string; cls?: string; ang?: number };
const R = 500;
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967295; };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (t: number) => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

export function startConstellation() {
  const data = JSON.parse(document.getElementById('cn-data')!.textContent!) as { entries: FEntry[]; ideas: FIdea[]; domains: { id: string; label: string }[] };
  const entries = data.entries, ideas = new Map(data.ideas.map(i => [i.id, i]));
  const el = new Map([...document.querySelectorAll<HTMLElement>('.cn-p')].map(li => [li.dataset.id!, li]));
  const svg = document.querySelector<SVGSVGElement>('.cn-lines')!, anchorsEl = document.querySelector<HTMLElement>('.cn-anchors')!;
  const say = document.querySelector<HTMLElement>('.cn-say')!, selBox = document.querySelector<HTMLElement>('.cn-sel')!;
  const pos = new Map<string, P>(), from = new Map<string, P>(), to = new Map<string, P>();
  let anchors: Anchor[] = [], rings: { r: number; label: string; dashed?: boolean }[] = [], ideaLinks: [string, P][] = [];
  let s = 1, ox = 0, oy = 0, lens: Lens = 'thoughts', sel: string | null = null, t0 = 0, tweening = false;

  // ── lenses ───────────────────────────────────────
  const relax = (pts: Map<string, P>, _min = 46, it = 80) => {
    const min = clamp(size() / s * 1.06, 40, 420); // spacing follows the real on-screen piece size
    const ids = [...pts.keys()];
    for (let k = 0; k < it; k++) for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = pts.get(ids[i])!, b = pts.get(ids[j])!; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || .01;
      if (d < min) { const m = (min - d) / 2 / d; a.x -= dx * m; a.y -= dy * m; b.x += dx * m; b.y += dy * m; }
    }
    return pts;
  };
  const ring = (n: number, r: number, off = -Math.PI / 2) => Array.from({ length: n }, (_, i) => ({ x: Math.cos(off + i / n * Math.PI * 2) * r, y: Math.sin(off + i / n * Math.PI * 2) * r }));
  const centroid = (ps: P[]) => ({ x: ps.reduce((a, p) => a + p.x, 0) / ps.length, y: ps.reduce((a, p) => a + p.y, 0) / ps.length });
  const jit = (id: string, k = 26) => ({ x: (hash(id) - .5) * k, y: (hash(id + 'y') - .5) * k });

  function layout(l: Lens) {
    const out = new Map<string, P>(); anchors = []; rings = []; ideaLinks = [];
    const outer = (list: FEntry[], label: string) => { const pts = ring(Math.max(list.length, 1), R * 1.18, Math.PI / 2 + .3); list.forEach((e, i) => out.set(e.id, { ...pts[i] })); if (list.length) { anchors.push({ x: 0, y: R * 1.18 + 70, label, cls: 'quiet' }); rings.push({ r: R * 1.18, label: '', dashed: true }); } };
    if (l === 'thoughts') {
      const used = data.ideas.filter(i => entries.some(e => e.ideas?.includes(i.id)));
      const pts = ring(used.length, R * .86); const at = new Map(used.map((i, k) => [i.id, pts[k]]));
      used.forEach((i, k) => anchors.push({ x: pts[k].x * 1.04, y: pts[k].y * 1.04, ang: Math.atan2(pts[k].y, pts[k].x), label: i.words, cls: i.status === 'forming' ? 'forming idea' : 'idea' }));
      const loose: FEntry[] = [];
      for (const e of entries) {
        const ps = (e.ideas ?? []).map(i => at.get(i)!).filter(Boolean);
        if (!ps.length) { loose.push(e); continue; }
        const c = centroid(ps), j = jit(e.id); out.set(e.id, { x: c.x * .74 + j.x, y: c.y * .74 + j.y });
        for (const p of ps) ideaLinks.push([e.id, p]);
      }
      relax(out); outer(loose, 'not yet connected to a thought — unrecorded is not absent');
    } else if (l === 'doing') {
      const pts = ring(data.domains.length, R * .86); const at = new Map(data.domains.map((d, k) => [d.id, pts[k]]));
      data.domains.forEach((d, k) => anchors.push({ x: pts[k].x * 1.06, y: pts[k].y * 1.06, ang: Math.atan2(pts[k].y, pts[k].x), label: d.label, cls: 'domain' }));
      for (const e of entries) { const ps = (e.domains ?? []).map(d => at.get(d)!).filter(Boolean); const c = ps.length ? centroid(ps) : { x: 0, y: 0 }; const j = jit(e.id, 40); out.set(e.id, { x: c.x * .78 + j.x, y: c.y * .78 + j.y }); }
      relax(out);
    } else if (l === 'years') {
      const dated = entries.filter(e => e.year), undated = entries.filter(e => !e.year);
      const ys = [...new Set(dated.map(e => e.year!))].sort((a, b) => b - a);
      // tree rings: the oldest year at the centre, the newest at the bark (recent years hold the most, and get the longest ring)
      const asc = [...ys].reverse(); const rOf = (y: number) => asc.length < 2 ? R * .6 : R * (.18 + asc.indexOf(y) / (asc.length - 1) * .82);
      for (const y of ys) { rings.push({ r: rOf(y), label: String(y) }); anchors.push({ x: 0, y: -rOf(y) - 14, label: String(y), cls: 'year' }); }
      for (const e of dated) { const m = e.captured ? +e.captured.slice(5, 7) - 1 + (+e.captured.slice(8, 10) || 1) / 31 : hash(e.id) * 12; const a = -Math.PI / 2 + m / 12 * Math.PI * 2 + (hash(e.id) - .5) * .25; out.set(e.id, { x: Math.cos(a) * rOf(e.year!), y: Math.sin(a) * rOf(e.year!) }); }
      relax(out, 42, 30); outer(undated, 'undated — no year recorded');
      anchors.push({ x: 0, y: 0, label: ys.length ? `${ys[ys.length - 1]}` : '', cls: 'centre' });
    } else {
      const band: Record<string, number> = { photo: .92, video: .78, clip: .78, note: .62, sound: .5, room: .38, instrument: .38 };
      // only things a clock (or their own light, or Chad) placed in the day; untimed things wait on the outer ring rather than being forced onto an hour
      const timed = entries.filter(e => e.shoreHour != null), untimed = entries.filter(e => e.shoreHour == null);
      for (const e of timed) { const h = e.shoreHour!; const a = -Math.PI / 2 + h / 24 * Math.PI * 2; const r = R * (band[e.kind] ?? .7) + (hash(e.id) - .5) * 30; out.set(e.id, { x: Math.cos(a) * r, y: Math.sin(a) * r }); }
      relax(out, 42, 30); outer(untimed, 'untimed — no clock recorded them');
      for (const [h, lab] of [[0, 'midnight'], [6, 'morning'], [12, 'noon'], [18, 'evening']] as [number, string][]) { const a = -Math.PI / 2 + h / 24 * Math.PI * 2; anchors.push({ x: Math.cos(a) * R * 1.08, y: Math.sin(a) * R * 1.08, ang: a, label: lab, cls: 'hour' }); }
      rings.push({ r: R, label: '' });
    }
    return out;
  }
  const sentence: Record<Lens, string> = {
    thoughts: 'Gathered around the thoughts they touch. Only recorded threads are drawn.',
    doing: 'The same pieces, regrouped by what was being done. Pieces between two activities belong to both.',
    years: 'Growth rings: the oldest year at the centre, the newest at the edge. Things without a year wait on the outer ring.',
    clock: 'Folded into a day: where a clock recorded each thing. Untimed things wait outside the circle. Horizon unrolls this circle into a shoreline that never ends.',
  };

  // ── view ─────────────────────────────────────────
  const fit = () => { const w = innerWidth, h = innerHeight - 140; s = Math.min(w, h) / (R * 2.5); ox = w / 2; oy = 70 + h / 2; };
  const scr = (p: P) => ({ x: p.x * s + ox, y: p.y * s + oy });
  const size = () => clamp((innerWidth < 640 ? 40 : 54) * Math.sqrt(s / (Math.min(innerWidth, innerHeight - 140) / (R * 2.5))), 30, 132);
  function draw() {
    const ps = size(); document.body.style.setProperty('--ps', ps + 'px');
    for (const [id, li] of el) { const p = scr(pos.get(id)!); li.style.transform = `translate(${p.x - ps / 2}px, ${p.y - ps / 2}px)`; }
    anchorsEl.innerHTML = anchors.map(a => { const p = scr(a); let tx = '-50%', ty = '-50%', al = 'center'; if (a.ang != null) { const c = Math.cos(a.ang), sn = Math.sin(a.ang); if (c > .3) { tx = '0%'; al = 'left'; } else if (c < -.3) { tx = '-100%'; al = 'right'; } ty = sn > .5 ? '0%' : sn < -.5 ? '-100%' : '-50%'; } return `<span class="cn-a ${a.cls ?? ''}" style="transform:translate(${p.x}px,${p.y}px) translate(${tx},${ty});text-align:${al}">${a.label.replace(/[&<>]/g, '')}</span>`; }).join('');
    const lines: string[] = [];
    for (const r of rings) lines.push(`<circle cx="${ox}" cy="${oy}" r="${r.r * s}" class="ring${r.dashed ? ' dashed' : ''}"/>`);
    if (lens === 'thoughts') for (const [id, a] of ideaLinks) { const p = scr(pos.get(id)!), q = scr(a); lines.push(`<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}" class="${sel && id !== sel ? 'faint' : sel === id ? 'on' : ''}"/>`); }
    if (sel) { const e = entries.find(x => x.id === sel)!; const p = scr(pos.get(sel)!); for (const n of e.near ?? []) { const q = pos.get(n); if (q) { const qq = scr(q); lines.push(`<path d="M${p.x},${p.y} Q${(p.x + qq.x) / 2 + (qq.y - p.y) * .15},${(p.y + qq.y) / 2 - (qq.x - p.x) * .15} ${qq.x},${qq.y}" class="near"/>`); } } }
    svg.innerHTML = lines.join('');
    if (sel) { const p = scr(pos.get(sel)!); selBox.style.transform = `translate(${clamp(p.x - 120, 8, innerWidth - 248)}px, ${clamp(p.y + ps / 2 + 8, 60, innerHeight - 150)}px)`; }
  }
  function tween(now: number) {
    const k = reduced ? 1 : clamp((now - t0) / 1150, 0, 1);
    for (const e of entries) { const a = from.get(e.id)!, b = to.get(e.id)!; const d = reduced ? 0 : hash(e.id) * .28; const kk = ease(clamp((k - d) / (1 - .28), 0, 1)); pos.set(e.id, { x: a.x + (b.x - a.x) * kk, y: a.y + (b.y - a.y) * kk }); }
    draw(); if (k < 1) requestAnimationFrame(tween); else tweening = false;
  }
  function setLens(l: Lens, animate = true) {
    lens = l; document.body.dataset.lens = l;
    document.querySelectorAll<HTMLElement>('.cn-turret button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.lens === l)));
    const target = layout(l);
    for (const e of entries) { from.set(e.id, { ...(pos.get(e.id) ?? { x: 0, y: 0 }) }); to.set(e.id, target.get(e.id)!); }
    const linked = entries.filter(e => e.near?.length).length;
    say.textContent = `${sentence[l]}  ·  ${entries.length} pieces, ${linked} with recorded neighbours.`;
    const u = new URL(location.href); u.searchParams.set('lens', l); history.replaceState(history.state, '', u);
    if (!animate) { for (const e of entries) pos.set(e.id, { ...to.get(e.id)! }); draw(); return; }
    t0 = performance.now(); if (!tweening) { tweening = true; requestAnimationFrame(tween); }
  }

  // ── selection & viewer ───────────────────────────
  const viewer = createViewer({ entries, ideas, here: 'constellation', author: !!(data as any).author, onOpen: e => select(e.id), onClose: e => el.get(e.id)?.querySelector('button')?.focus() });
  function select(id: string | null) {
    sel = id; document.body.classList.toggle('has-sel', !!id);
    const near = new Set(id ? entries.find(e => e.id === id)?.near ?? [] : []);
    for (const [k, li] of el) { li.classList.toggle('is-sel', k === id); li.classList.toggle('is-near', near.has(k)); li.classList.toggle('is-far', !!id && k !== id && !near.has(k)); }
    selBox.hidden = !id; if (id) selBox.querySelector('.cn-sel-t')!.textContent = entries.find(e => e.id === id)!.title;
    draw();
  }
  document.querySelector('.cn-pieces')!.addEventListener('click', ev => {
    const li = (ev.target as Element).closest<HTMLElement>('.cn-p'); if (!li) return;
    if (sel === li.dataset.id) viewer.open(li.dataset.id!); else select(li.dataset.id!);
  });
  selBox.querySelector('.cn-sel-go')!.addEventListener('click', () => sel && viewer.open(sel));
  document.querySelector('.cn-turret')!.addEventListener('click', ev => { const b = (ev.target as Element).closest<HTMLElement>('[data-lens]'); if (b) setLens(b.dataset.lens as Lens); });
  document.querySelector('.cn-turret')!.addEventListener('keydown', (ev: Event) => { const e = ev as KeyboardEvent; if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; e.preventDefault(); const L: Lens[] = ['thoughts', 'doing', 'years', 'clock']; const n = L[(L.indexOf(lens) + (e.key === 'ArrowRight' ? 1 : 3)) % 4]; setLens(n); document.querySelector<HTMLElement>(`[data-lens="${n}"]`)?.focus(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && sel && !document.querySelector('dialog[open]')) select(null); });

  // ── pan / zoom (mouse, wheel, touch pinch) ───────
  const zoomAt = (ns: number, cx: number, cy: number) => { const base = Math.min(innerWidth, innerHeight - 140) / (R * 2.5); ns = clamp(ns, base * .6, base * 6); ox = cx - (cx - ox) * ns / s; oy = cy - (cy - oy) * ns / s; s = ns; draw(); };
  const pts = new Map<number, P>(); let last: { d: number; c: P } | null = null, dragged = 0;
  const stageEls = [document.querySelector('.cn-sky')!, svg, anchorsEl];
  addEventListener('pointerdown', e => { if ((e.target as Element).closest('button,a,dialog,.cn-turret,.cn-top')) { if (!(e.target as Element).closest('.cn-p')) return; } pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); dragged = 0; last = null; });
  addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return; const prev = pts.get(e.pointerId)!; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y), c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; if (last) { zoomAt(s * d / last.d, c.x, c.y); ox += c.x - last.c.x; oy += c.y - last.c.y; } last = { d, c }; dragged += 10; }
    else { ox += e.clientX - prev.x; oy += e.clientY - prev.y; dragged += Math.abs(e.clientX - prev.x) + Math.abs(e.clientY - prev.y); draw(); }
  });
  const up = (e: PointerEvent) => { pts.delete(e.pointerId); last = null; };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  addEventListener('click', e => { if (dragged > 8) { e.stopPropagation(); e.preventDefault(); dragged = 0; } else if (stageEls.includes(e.target as Element)) select(null); }, true);
  addEventListener('wheel', e => { if ((e.target as Element).closest('dialog')) return; e.preventDefault(); zoomAt(s * Math.exp(-e.deltaY / 500), e.clientX, e.clientY); }, { passive: false });
  document.querySelector('.cn-zoom')!.addEventListener('click', ev => { const z = +((ev.target as HTMLElement).closest<HTMLElement>('[data-zoom]')?.dataset.zoom ?? NaN); if (z === 0) { fit(); draw(); } else if (z) zoomAt(s * (z > 0 ? 1.35 : 1 / 1.35), innerWidth / 2, innerHeight / 2); });
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = window.setTimeout(() => { fit(); setLens(lens, false); }, 150); });

  // ── start ────────────────────────────────────────
  fit();
  const q = new URL(location.href).searchParams.get('lens') as Lens | null;
  for (const e of entries) pos.set(e.id, { x: (hash(e.id) - .5) * 40, y: (hash(e.id + 'q') - .5) * 40 }); // gathered at the centre, then they find their places
  setLens(q && ['thoughts', 'doing', 'years', 'clock'].includes(q) ? q : 'thoughts', true);
  const deep = location.hash.match(/^#\/at\/(.+)$/); if (deep) { const id = decodeURIComponent(deep[1]); for (const e of entries) pos.set(e.id, { ...to.get(e.id)! }); draw(); viewer.open(id, false); }
}
