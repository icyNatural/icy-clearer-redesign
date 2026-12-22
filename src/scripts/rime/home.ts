import { Pane } from './frost';
import { FlakeView, grow } from './flake-view';
import { alongPath, weatherFromWords } from './crystal';
import { calm } from './gl';
import { copy, keep, linkTo } from './keep';
const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;

// ── the glass ──
const pane = $('.pane'), after = $('[data-after]');
try {
  let warm = 0;
  const place = (w: number, h: number) => { if (w > 760 && w > h) { const s = Math.max(h * 1.02, w * .6); return { x: w - s, y: Math.min(0, (h - s) * .28), w: s, h: s }; } const s = Math.max(w * 1.22, h * .56); return { x: Math.max(w - s, Math.min(0, w * .53 - s * .68)), y: 34, w: s, h: s }; };
  const glass = new Pane($<HTMLCanvasElement>('.pane .glass'), { place, wall: .075, shade: innerWidth > 760 ? 2.6 : .6, delay: 1100, refreeze: 6.5, onClear: share => { if (share > .3 && !warm) { pane.classList.add('thawed'); after.textContent = 'You do not stay clear. You get clear again.'; } if (share > .3) { clearTimeout(warm); warm = window.setTimeout(() => { warm = 0; pane.classList.remove('thawed'); glass.share = 0; }, 15000); } } });
  $('[data-clear]').onclick = () => glass.clearAll();
  glass.show($<HTMLImageElement>('.pane .plain').src).then(() => {
    if (calm()) return;
    // one pass of warmth, so the glass explains itself
    let t0 = 0, used = false; $('.pane .glass').addEventListener('pointermove', () => (used = true), { once: true }); $('.pane .glass').addEventListener('touchstart', () => (used = true), { once: true, passive: true });
    setTimeout(() => { const go = (t: number) => { t0 ||= t; const k = (t - t0) / 1900; if (k > 1 || used) return; const small = innerWidth <= 760; glass.touch(-2, (small ? .2 : .60) + k * (small ? .6 : .36), (small ? .19 : .22) + Math.sin(k * 5.4) * (small ? .07 : .12), small ? .05 : .075); requestAnimationFrame(go); }; if (!used && scrollY < 80) requestAnimationFrame(go); }, 5200);
  });
} catch { pane.classList.add('thawed', 'plainly'); $('.pane .glass').remove(); $('[data-clear]').remove(); $('[data-cold]').remove(); }

const whenSeen = (el: Element, run: () => void) => { const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { o.disconnect(); run(); } }, { rootMargin: '0px 0px -12% 0px' }); o.observe(el); };
function lightFollows(view: FlakeView, area: HTMLElement) { let q = false; area.addEventListener('pointermove', e => { if (q || !view.crystal) return; q = true; requestAnimationFrame(() => { q = false; const r = view.canvas.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width * 2 - 1, y = 1 - (e.clientY - r.top) / r.height * 2, l = Math.max(1, Math.hypot(x, y)); view.light = [x / l, y / l]; view.draw(); }); }); }

// ── six arms ──
try {
  const area = $('.star'), view = new FlakeView($<HTMLCanvasElement>('.star canvas')); lightFollows(view, area);
  whenSeen(area, () => grow(view, alongPath(weatherFromWords('Icy Clearer')), { seconds: 5, still: calm() }));
  let goal = 0, raf = 0; const ease = () => { raf = 0; view.heat += (goal - view.heat) * (calm() ? 1 : .18); if (view.crystal) view.draw(); if (Math.abs(goal - view.heat) > .01) raf = requestAnimationFrame(ease); };
  const warm = (on: boolean, a?: HTMLElement) => { if (a) view.arm = +a.dataset.arm! * Math.PI / 180; goal = on ? 1 : 0; if (!raf) raf = requestAnimationFrame(ease); };
  area.querySelectorAll<HTMLElement>('a').forEach(a => { for (const n of ['pointerenter', 'focus']) a.addEventListener(n, () => warm(true, a)); for (const n of ['pointerleave', 'blur']) a.addEventListener(n, () => warm(false)); });
} catch {}

// ── a letter ──
{
  const text = $<HTMLTextAreaElement>('#letter'), send = $<HTMLButtonElement>('[data-send]'), link = $<HTMLButtonElement>('[data-link]'), note = $('.write .note'), hint = note.textContent!; let view: FlakeView | null = null, wait = 0, stop: AbortController | null = null, code = '';
  try { view = new FlakeView($<HTMLCanvasElement>('.write > canvas')); lightFollows(view, $('.write')); } catch { $('.write > canvas').remove(); }
  const freeze = (words: string, mine: boolean) => { stop?.abort(); stop = new AbortController(); const path = weatherFromWords(words); code = path.map(w => Math.round(w.t * 35).toString(36) + Math.round(w.h * 35).toString(36)).join(''); if (view) grow(view, alongPath(path), { seconds: 3.4, still: calm(), signal: stop.signal }).then(() => { if (mine) keep(view!); }); };
  whenSeen($('.write'), () => { if (!text.value.trim()) freeze(text.placeholder, false); });
  text.addEventListener('input', () => { const on = !!text.value.trim(); send.disabled = link.disabled = !on; note.textContent = hint; clearTimeout(wait); if (on) wait = window.setTimeout(() => freeze(text.value, true), 550); });
  const current = () => { const path = weatherFromWords(text.value); return path.map(w => Math.round(w.t * 35).toString(36) + Math.round(w.h * 35).toString(36)).join(''); };
  send.onclick = () => { code = current(); location.href = `mailto:icynatural@proton.me?subject=${encodeURIComponent('A letter from the glass')}&body=${encodeURIComponent(`${text.value.trim()}\n\nThe crystal it grew: ${linkTo(code)}\n`)}`; note.textContent = 'If no email app opened, write to icynatural@proton.me and paste your words there.'; };
  link.onclick = async () => { note.textContent = await copy(linkTo(current())) ? 'Copied. The link holds the crystal, not your words.' : 'Copying was blocked by this browser.'; };
}
