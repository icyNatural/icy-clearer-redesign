// Shared viewer for environments built on the ICY Field (Constellation, Listening). Horizon keeps its own dial-aware viewer.
import { livingStage, livingRows, isLiving, type Live } from './living';
export type FEntry = { id: string; kind: string; title: string; words?: string; hour?: number; hourSource?: string; captured?: string; year?: number | null;
  media?: { src: string; thumb: string; w: number; h: number; cols: number; rows: number; contact: string }; video?: string; audio?: string; youtube?: string;
  href?: string; glyph?: string; status?: string; visibility?: string; ideas?: string[]; domains?: string[]; domainsInferred?: boolean; near?: string[];
  elsewhere?: { platform: string; url: string }[]; aspect?: number | null; titleSource?: string; links?: string[];
  anchor?: string | null; shoreHour?: number | null; experienced?: string; live?: Live; preview?: string };
export type FIdea = { id: string; words: string; href?: string; status?: string };

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
export const fmt = (h: number) => { const m = Math.round(((h % 24) + 24) % 24 * 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
// recorded time only when a clock recorded it; otherwise say plainly what kind of time (if any) there is
export function provenance(e: FEntry) {
  const month = e.captured ? new Date(e.captured.length === 7 ? e.captured + '-15T12:00:00' : e.captured).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : '';
  if (e.hour != null && e.hourSource === 'exif') return `${fmt(e.hour)} · by the camera${month ? `, ${month}` : ''}`;
  if (e.hour != null && e.hourSource === 'post') return `${fmt(e.hour)} · by the post itself${month ? `, ${month}` : ''}`;
  if (e.hourSource === 'file') return `no capture time · the file was saved ${month} (saving is not making)`;
  if (e.hourSource === 'light') return 'no clock · placed by the light it shows';
  if (e.hourSource === 'experienced') return 'no clock · placed by Chad, in his own time';
  return 'untimed · no clock recorded it';
}
export function paintGrid(c: HTMLCanvasElement, m: NonNullable<FEntry['media']>) {
  c.width = m.cols; c.height = m.rows; const ctx = c.getContext('2d')!; const img = ctx.createImageData(m.cols, m.rows);
  for (let i = 0; i < m.cols * m.rows; i++) { const v = parseInt(m.contact.slice(i * 6, i * 6 + 6), 16); img.data.set([v >> 16 & 255, v >> 8 & 255, v & 255, 255], i * 4); }
  ctx.putImageData(img, 0, 0);
}

export function createViewer(opts: { entries: FEntry[]; ideas: Map<string, FIdea>; here: 'constellation' | 'listen'; author?: boolean; onOpen?: (e: FEntry) => void; onClose?: (e: FEntry) => void }) {
  const dlg = document.createElement('dialog'); dlg.className = 'fv'; dlg.setAttribute('aria-label', 'Looking closer');
  dlg.innerHTML = `<div class="fv-stage"></div><div class="fv-info"></div><div class="fv-bar"><button type="button" data-fv="prev" aria-label="Previous">←</button><button type="button" data-fv="close">back</button><button type="button" data-fv="next" aria-label="Next">→</button></div>`;
  document.body.append(dlg);
  const stage = dlg.querySelector<HTMLElement>('.fv-stage')!, info = dlg.querySelector<HTMLElement>('.fv-info')!;
  const byId = new Map(opts.entries.map(e => [e.id, e])); let cur: FEntry | null = null; let order = opts.entries;
  const envs = [['horizon', 'Horizon'], ['constellation', 'Constellation'], ['listen', 'Listening']].filter(([k]) => k !== opts.here);

  function render(e: FEntry) {
    stage.textContent = '';
    const vt = `item-${e.id}`;
    if (isLiving(e)) { const box = livingStage(e, { author: !!opts.author, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches }); box.style.viewTransitionName = vt; stage.append(box); }
    else if (e.kind === 'video' && e.video) stage.innerHTML = `<video controls playsinline preload="metadata" poster="${esc(e.media?.src)}" src="${esc(e.video)}" aria-label="${esc(e.title)}" style="view-transition-name:${vt}"></video>`;
    else if (e.kind === 'sound' && e.audio) stage.innerHTML = `<div class="fv-sound" style="view-transition-name:${vt}">${e.media ? `<img src="${esc(e.media.src)}" alt="Waveform of ${esc(e.title)}">` : ''}<audio controls preload="metadata" src="${esc(e.audio)}"></audio></div>`;
    else if (e.kind === 'clip' && e.youtube) {
      stage.innerHTML = `<button type="button" class="fv-facade" style="view-transition-name:${vt};aspect-ratio:${e.aspect || 16 / 9}"><img src="${esc(e.media?.src)}" alt=""><span>▶ play here</span></button>`;
      stage.querySelector('button')!.addEventListener('click', () => { stage.innerHTML = `<iframe title="${esc(e.title)}" style="aspect-ratio:${e.aspect || 16 / 9}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(e.youtube!)}?autoplay=1&playsinline=1&rel=0"></iframe>`; });
    } else if (e.media) stage.innerHTML = `<img src="${esc(e.media.src)}" alt="${esc(e.title)}" style="view-transition-name:${vt}">`;
    else stage.innerHTML = `<div class="fv-text" style="view-transition-name:${vt}"><span class="g">${esc(e.glyph ?? (e.kind === 'note' ? '❝' : '·'))}</span>${e.words ? `<p>${esc(e.words)}</p>` : ''}${e.kind === 'note' && e.live?.url ? `<a class="fv-chip fv-go" href="${esc(e.live.url)}" target="_blank" rel="noopener">read it where it was said ↗</a>` : ''}</div>`;
    const near = (e.near ?? []).map(id => byId.get(id)).filter(Boolean).slice(0, 8) as FEntry[];
    const thoughts = (e.ideas ?? []).map(i => opts.ideas.get(i)).filter(Boolean) as FIdea[];
    const go = !isLiving(e) && e.kind !== 'note' && e.href && e.href !== '#' ? `<a class="fv-chip fv-go" href="${esc(e.href)}"${/^https?:/.test(e.href) ? ' target="_blank" rel="noopener"' : ''}>${e.kind === 'room' ? 'enter the room →' : e.status === 'forming' ? 'look in (forming) ↗' : 'open ↗'}</a>` : '';
    info.innerHTML = `<h2>${esc(e.title)}</h2>
      ${e.words && e.media ? `<p class="fv-words">${esc(e.words)}</p>` : ''}
      <p class="fv-row"><span class="k">when</span>${esc(provenance(e))}${e.visibility && e.visibility !== 'public' ? ` · <b class="fv-draft">${esc(e.visibility)} — only on this computer</b>` : ''}</p>
      ${e.experienced ? `<p class="fv-row"><span class="k">for Chad</span>${esc(e.experienced)}</p>` : ''}
      ${livingRows(e, (k, v) => `<p class="fv-row"><span class="k">${k}</span>${v}</p>`)}
      ${e.domains?.length ? `<p class="fv-row"><span class="k">doing</span>${e.domains.map(esc).join(' · ')}${e.domainsInferred ? ' <i>(inferred)</i>' : ''}</p>` : ''}
      ${thoughts.length ? `<p class="fv-row"><span class="k">touches</span>${thoughts.map(t => `<q>${esc(t.words)}</q>`).join(' ')}</p>` : ''}
      ${near.length ? `<p class="fv-row"><span class="k">recorded near</span>${near.map(n => `<button type="button" class="fv-chip" data-fv-open="${esc(n.id)}">${esc(n.title)}</button>`).join('')}</p>` : '<p class="fv-row"><span class="k">recorded near</span><i>nothing recorded yet — unrecorded is not absent</i></p>'}
      <p class="fv-row">${go}${(e.elsewhere ?? []).map(x => `<a class="fv-chip" href="${esc(x.url)}" target="_blank" rel="noopener">also on ${esc(x.platform)}</a>`).join('')}</p>
      <p class="fv-row"><span class="k">see it in</span>${envs.map(([k, n]) => `<a class="fv-chip" href="/${k}.html#/at/${encodeURIComponent(e.id)}">${n}</a>`).join('')}<a class="fv-chip" href="/field-index.html#${encodeURIComponent(e.id)}">List</a></p>`;
  }
  function open(id: string, push = true) {
    const e = byId.get(id); if (!e) return; cur = e;
    if (!dlg.open) dlg.showModal(); render(e); opts.onOpen?.(e);
    const h = `#/at/${encodeURIComponent(id)}`; if (location.hash !== h) (push && !location.hash.startsWith('#/at/') ? history.pushState({ fv: 1 }, '', h) : history.replaceState({ fv: 1 }, '', h));
  }
  function close() { if (!dlg.open) return; const e = cur; stage.textContent = ''; dlg.close(); if (location.hash.startsWith('#/at/')) history.state?.fv ? history.back() : history.replaceState(null, '', location.pathname); if (e) opts.onClose?.(e); }
  const step = (d: number) => { if (!cur) return; const i = order.indexOf(cur); open(order[(i + d + order.length) % order.length].id, false); };
  dlg.addEventListener('click', ev => { const t = ev.target as HTMLElement; const o = t.closest<HTMLElement>('[data-fv-open]'); if (o) return open(o.dataset.fvOpen!, false);
    const b = t.closest<HTMLElement>('[data-fv]')?.dataset.fv; if (b === 'close') close(); if (b === 'next') step(1); if (b === 'prev') step(-1); if (t === dlg) close(); });
  dlg.addEventListener('cancel', ev => { ev.preventDefault(); close(); });
  dlg.addEventListener('keydown', ev => { if (ev.key === 'ArrowRight') step(1); if (ev.key === 'ArrowLeft') step(-1); });
  let sx = 0, sy = 0; stage.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; });
  stage.addEventListener('pointerup', e => { const dx = e.clientX - sx, dy = e.clientY - sy; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1); else if (dy > 110) close(); });
  addEventListener('popstate', () => { const m = location.hash.match(/^#\/at\/(.+)$/); if (m) open(decodeURIComponent(m[1]), false); else if (dlg.open) { stage.textContent = ''; dlg.close(); } });
  return { open, close, setOrder: (o: FEntry[]) => (order = o), get current() { return cur; } };
}
