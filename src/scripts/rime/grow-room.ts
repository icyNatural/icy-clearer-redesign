import { Crystal, celsius, decode, quantise, rings, type Weather } from './crystal';
import { FlakeView } from './flake-view';
import { calm } from './gl';
import { copy, keep, kept, linkTo } from './keep';
import { bass, glass, note, save, transport, type Desk } from './sound';
const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const view = (() => { try { return new FlakeView($<HTMLCanvasElement>('.crystal')); } catch { return null; } })();
const sky = $<HTMLCanvasElement>('.sky'), t = $<HTMLInputElement>('#t'), h = $<HTMLInputElement>('#h'), say = $('[data-say]'), after = ['hear', 'keep', 'link', 'png'].map(n => $<HTMLButtonElement>(`[data-${n}]`)); const [hear, keepIt, link, png] = after;
let crystal: Crystal, replay: Weather[] | null = null, raf = 0, began = 0, playing: { stop(): void } | null = null;
const now = (): Weather => replay ? replay[Math.min(replay.length - 1, crystal ? crystal.stage : 0)] : { t: +t.value / 35, h: +h.value / 35 };
const shape = (w: Weather) => { const c = celsius(w.t), arm = Math.exp(-(((c + 14.5) / 4.6) ** 2)); return arm > .62 ? (w.h > .55 ? 'feathered branches' : 'thin branches') : arm > .2 ? 'broad arms' : 'plates'; };

function paint() {
  const r = sky.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (sky.width !== Math.round(r.width * d)) { sky.width = Math.round(r.width * d); sky.height = Math.round(r.height * d); } const c = sky.getContext('2d')!, W = sky.width, H = sky.height; c.clearRect(0, 0, W, H);
  const g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#17394a'); g.addColorStop(.375, '#5f9db5'); g.addColorStop(.75, '#17394a'); c.fillStyle = g; c.fillRect(0, 0, W, H); const v = c.createLinearGradient(0, 0, 0, H); v.addColorStop(0, '#08182100'); v.addColorStop(1, '#081821cc'); c.fillStyle = v; c.fillRect(0, 0, W, H);
  c.fillStyle = '#eef5f7'; c.font = `600 ${15 * d}px Hanken, sans-serif`; c.textAlign = 'center'; c.fillText('plates', W * .11, 24 * d); c.fillText('branches', W * .375, 24 * d); c.fillText('plates', W * .84, 24 * d);
  if (crystal) { c.strokeStyle = '#ff7a3d'; c.lineWidth = 2.5 * d; c.lineJoin = 'round'; c.beginPath(); crystal.path.forEach((w, i) => c[i ? 'lineTo' : 'moveTo'](w.t * W, (1 - w.h) * H)); c.stroke(); }
  const w = now(); c.fillStyle = '#ff7a3d'; c.strokeStyle = '#fff'; c.lineWidth = 2 * d; c.beginPath(); c.arc(Math.max(9 * d, Math.min(W - 9 * d, w.t * W)), Math.max(9 * d, Math.min(H - 9 * d, (1 - w.h) * H)), 8 * d, 0, 7); c.fill(); c.stroke();
  $('[data-t]').textContent = celsius(w.t).toFixed(0).replace('-', '−') + ' °C'; $('[data-h]').textContent = Math.round(w.h * 100) + ' %'; t.setAttribute('aria-valuetext', `${celsius(w.t).toFixed(0)} degrees, grows ${shape(w)}`);
}
function begin(path: Weather[] | null) {
  playing?.stop(); playing = null; hear.textContent = 'Hear it'; replay = path; cancelAnimationFrame(raf); crystal = new Crystal(quantise(path ? path[0] : now())); began = performance.now(); after.forEach(b => (b.disabled = true)); say.textContent = path ? 'Growing the crystal in this link.' : 'Falling. Drag through the cloud to change the weather.';
  const total = (path ? 7 : 22) * 1000; let last = began, budget = 0;
  if (calm() && path) { while (!crystal.done) crystal.step(now()); view?.set(crystal); return finish(); }
  const tick = (time: number) => { const dt = Math.min(60, time - last); last = time; budget = Math.min(156, budget + 156 * dt / total); if (crystal.tip < budget) crystal.run(10, now, budget); else if (crystal.tip === 0) crystal.step(now()); if (budget - crystal.tip > 6) budget = crystal.tip + 6; view?.set(crystal); if (Math.round(time / 60) % 2) paint(); if (crystal.done) finish(); else raf = requestAnimationFrame(tick); };
  raf = requestAnimationFrame(tick);
}
function finish() { after.forEach(b => (b.disabled = false)); paint(); say.textContent = `Finished: ${describe()}.${view ? '' : ' This browser cannot draw it, but you can hear it.'}`; }
function describe() { const names: string[] = []; for (const w of crystal.path) { const s = shape(w); if (names.at(-1) !== s) names.push(s); } const list = names.length > 5 ? [...names.slice(0, 2), 'many changes', ...names.slice(-1)] : names; return list.join(', then '); }
const steer = (e: PointerEvent) => { const r = sky.getBoundingClientRect(); t.value = String(Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * 35)); h.value = String(Math.round(Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height)) * 35)); moved(); };
// Steering a crystal that is replaying takes over from here; a finished one is never touched.
function moved() { if (!crystal.done) { if (replay) { replay = null; history.replaceState(null, '', location.pathname); } } else { replay = null; say.textContent = 'This one is finished. Start a new one to grow through this weather.'; } paint(); }
sky.addEventListener('pointerdown', e => { sky.setPointerCapture(e.pointerId); steer(e); }); sky.addEventListener('pointermove', e => { if (sky.hasPointerCapture(e.pointerId)) steer(e); }); t.oninput = h.oninput = moved;
$('[data-again]').onclick = () => { history.replaceState(null, '', location.pathname); begin(null); };

// Heard from the centre outwards, one ring at a time, in six.
hear.onclick = () => {
  if (playing) { playing.stop(); playing = null; hear.textContent = 'Hear it'; if (view) { view.ring = -1; view.draw(); } return; }
  const R = rings(crystal, 48), beat = .155, events: { at: number; play: (d: Desk, t: number) => void }[] = []; let was = -1;
  R.forEach((r, i) => { const pitch = Math.round(r.ice * 9) + 3, at = i * beat; if (i % 6 === 0) events.push({ at, play: (d, q) => bass(d, q, note(pitch % 5 - 5) / 2, .9, .3) }); if (pitch !== was || i % 3 === 0) events.push({ at, play: (d, q) => glass(d, q, note(pitch) * 2, i % 6 ? .13 : .2, 1.8) }); for (let k = 1; k < Math.min(4, r.branches); k++) events.push({ at: at + k * beat / 4, play: (d, q) => glass(d, q, note(pitch + k * 2) * 2, .06, .7) }); was = pitch; });
  hear.textContent = 'Stop'; playing = transport(events, 48 * beat + 1.4, { onBeat: s => { if (view) { view.ring = Math.min(crystal.tip, s / (48 * beat) * crystal.tip); view.draw(); } }, onEnd: () => { playing = null; hear.textContent = 'Hear it'; if (view) { view.ring = -1; view.draw(); } } });
};
keepIt.onclick = () => { if (!view) return; keep(view); shelf(); say.textContent = 'Kept. It is now your mark at the top of the page.'; }; link.onclick = async () => { const u = linkTo(crystal.code()); history.replaceState(null, '', u); say.textContent = await copy(u) ? 'Copied. The link grows this exact crystal again.' : 'Copying was blocked, but the address bar now holds the link.'; }; png.onclick = () => view?.canvas.toBlob(b => b && save(b, 'icy-clearer-crystal.png'));
function shelf() { const all = kept(), box = $('[data-shelf]'); box.hidden = !all.length; box.querySelector('ul')!.replaceChildren(...all.map(k => { const li = document.createElement('li'), a = document.createElement('a'), i = document.createElement('img'); a.href = '#' + k.code; i.src = k.mark; i.alt = `Crystal kept on ${k.on}`; a.append(i); li.append(a); return li; })); }
if (view) { let q = false; $('.grow').addEventListener('pointermove', e => { if (q || !crystal) return; q = true; requestAnimationFrame(() => { q = false; const r = view.canvas.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = 1 - (e.clientY - r.top) / r.height * 2, l = Math.max(1, Math.hypot(x, y)); view.light = [x / l, y / l]; if (crystal.done) view.draw(); }); }); } else { $('.crystal').remove(); keepIt.remove(); png.remove(); }
new ResizeObserver(paint).observe(sky); const fromHash = () => decode(location.hash.slice(1)); addEventListener('hashchange', () => { const p = fromHash(); if (p) { begin(p); scrollTo({ top: 0 }); } }); shelf(); begin(fromHash());
if (!view) say.textContent = 'This browser cannot draw the crystal (it needs WebGL 2). You can still steer one, hear it and copy its link.';
