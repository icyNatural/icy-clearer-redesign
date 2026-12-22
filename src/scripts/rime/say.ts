import words from '../../data/rime/words.txt?url';
import { compose, loadLexicon, rhymesFor, type Placed, type Verse } from './phones';
import { audio, bass, desk, glass, hat, hum, kick, note, render, save, snare, transport, type Desk } from './sound';
import { calm } from './gl';
import { copy } from './keep';
const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const text = $<HTMLTextAreaElement>('#verse'), bars = $('[data-bars]'), rhymes = $('[data-rhymes]'), play = $<HTMLButtonElement>('[data-play]'), tempo = $<HTMLInputElement>('[data-tempo]'), bpm = $('[data-bpm]'), beat = $<HTMLSelectElement>('[data-beat]'), voice = $<HTMLSelectElement>('[data-voice]'), status = $('[data-status]');
const COLOURS = ['#e0480f', '#1277b5', '#e29a00', '#14806a', '#b0306a', '#5b56c9', '#7a8a00', '#9a5a2c'], PITCH = [7, 9, 5, 10, 8, 6, 11, 4];
let verse: Verse, cells: HTMLButtonElement[] = [], running: { stop(): void } | null = null, scratch: Desk | null = null;

const pitchOf = (s: Placed) => s.family === null ? (s.stress === 1 ? 2 : 0) : PITCH[s.family];
function sing(d: Desk, t: number, s: Placed, len: number) { const f = note(pitchOf(s)), v = voice.value, loud = s.stress === 1 ? 1 : s.stress ? .8 : .6; if (v !== 'glass') hum(d, t, f / 2, Math.min(.5, len * .92), s.vowel, s.onset, .26 * loud); if (v !== 'hum' && s.family !== null) glass(d, t, f * 2, .13, 1.4); else if (v === 'glass') glass(d, t, f, .07, .35); }
function score() {
  const beatLen = 60 / +tempo.value, step = beatLen / 8, bar = beatLen * 4, swing = beat.value === 'swing' ? .16 : 0;
  const when = (b: number, s: number) => b * bar + (s + (s % 4 === 2 ? swing * 4 : 0)) * step;
  const out: { at: number; play: (d: Desk, t: number) => void; seen?: () => void }[] = [];
  verse.notes.forEach((s, i) => out.push({ at: when(s.bar, s.step), play: (d, t) => sing(d, t, s, s.hold * step), seen: () => light(i, s.hold * step) }));
  for (let b = 0; b < verse.bars; b++) {
    if (beat.value === 'swing') { [0, 14, 20].forEach((s, i) => (i !== 1 || b % 2) && out.push({ at: when(b, s), play: (d, t) => kick(d, t, i ? .7 : .9) })); [8, 24].forEach(s => out.push({ at: when(b, s), play: (d, t) => snare(d, t, .42) })); for (let s = 0; s < 32; s += 4) out.push({ at: when(b, s), play: (d, t) => hat(d, t, s % 8 ? .06 : .1, s === 28 && b % 4 === 3) }); }
    if (beat.value === 'half') { [0, 22].forEach(s => out.push({ at: when(b, s), play: (d, t) => kick(d, t) })); out.push({ at: when(b, 16), play: (d, t) => snare(d, t, .5) }); for (let s = 0; s < 32; s += s >= 24 && b % 2 ? 1 : 2) out.push({ at: when(b, s), play: (d, t) => hat(d, t, s % 4 ? .045 : .08) }); }
    if (beat.value !== 'none') { const root = note([0, 0, 3, 1][b % 4] - 5) / 2; out.push({ at: when(b, 0), play: (d, t) => bass(d, t, root, beatLen * 1.1) }, { at: when(b, 20), play: (d, t) => bass(d, t, root, beatLen * .4, .24) }); }
  }
  return { events: out, length: bar * verse.bars };
}
function light(i: number, len: number) { const c = cells[i]; if (!c) return; c.classList.add('on'); setTimeout(() => c.classList.remove('on'), Math.max(110, len * 850)); if (innerWidth < 900 && !calm() && i % 6 === 0) c.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }

function draw() {
  verse = compose(text.value); bars.replaceChildren(); cells = [];
  for (const line of verse.lines) { const row = document.createElement('div'); row.className = 'bar'; for (const s of line) { const b = document.createElement('button'); b.type = 'button'; b.textContent = s.text; b.style.left = s.step / 32 * 100 + '%'; b.style.width = `calc(${s.hold / 32 * 100}% - 2px)`; b.style.setProperty('--w', Math.min(130, 46 + s.hold * 9) + '%'); if (s.family !== null) { b.dataset.fam = ''; b.style.setProperty('--fam', COLOURS[s.family]); } if (s.guessed) { b.classList.add('guess'); b.title = 'Not in the dictionary; sounded out from its spelling'; } b.setAttribute('aria-label', `${s.text}, find rhymes`); b.onclick = () => tap(s); row.append(b); cells.push(b); } bars.append(row); }
  play.disabled = !verse.bars; $<HTMLButtonElement>('[data-wav]').disabled = !verse.bars; const g = new Set(verse.notes.filter(n => n.guessed).map(n => n.word)).size; status.textContent = !verse.bars ? 'Write a line and it becomes a bar.' : g ? `${g === 1 ? 'One word is' : g + ' words are'} not in the dictionary, so I sounded ${g === 1 ? 'it' : 'them'} out from the spelling (dotted).` : '';
}
function tap(s: Placed) {
  const c = audio(); scratch ??= desk(c); sing(scratch, c.currentTime + .05, s, .5);
  const list = rhymesFor(s); rhymes.replaceChildren(); const h = document.createElement('h2'), ul = document.createElement('ul'); h.textContent = list.length ? `Rhymes with “${s.last ? s.whole : s.text}”` : `Nothing common rhymes with “${s.last ? s.whole : s.text}”`; rhymes.append(h); if (!list.length) return;
  const p = document.createElement('p'); p.textContent = 'Tap a word to add it to your verse.' + (list.some(x => !x.perfect) ? ' Dashed words are near-rhymes.' : ''); rhymes.append(p, ul);
  for (const r of list) { const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.textContent = r.word; if (!r.perfect) b.className = 'close'; b.onclick = () => { const at = document.activeElement === text ? text.selectionStart : text.selectionStart || text.value.length, before = text.value.slice(0, at), gap = before && !/\s$/.test(before) ? ' ' : ''; text.setRangeText(gap + r.word, at, at, 'end'); refresh(); }; li.append(b); ul.append(li); }
}
function stop() { running?.stop(); running = null; play.textContent = 'Play it'; cells.forEach(c => c.classList.remove('on')); }
function start() { stop(); const { events, length } = score(); if (!length) return; running = transport(events, length, { loop: true }); play.textContent = 'Stop'; }
let wait = 0; function refresh() { draw(); if (running) { clearTimeout(wait); wait = window.setTimeout(start, 350); } }
text.addEventListener('input', refresh); play.onclick = () => running ? stop() : start(); tempo.oninput = () => { bpm.textContent = tempo.value; if (running) { clearTimeout(wait); wait = window.setTimeout(start, 180); } }; beat.onchange = voice.onchange = () => { if (running) start(); };
$('[data-wav]').onclick = async e => { const b = e.currentTarget as HTMLButtonElement; b.disabled = true; try { const { events, length } = score(); save(await render(events, length), 'icy-clearer-rime.wav'); status.textContent = 'Saved.'; } catch { status.textContent = 'This browser could not make the WAV file.'; } b.disabled = false; };
$('[data-share]').onclick = async () => { const u = new URL(location.href); u.hash = new URLSearchParams({ v: text.value, t: tempo.value, b: beat.value, s: voice.value }).toString(); status.textContent = await copy(u.href) ? 'Copied. Anyone with the link can read and play this verse.' : 'Copying was blocked by this browser.'; };
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
const q = new URLSearchParams(location.hash.slice(1)); if (q.get('v')) { text.value = q.get('v')!.slice(0, 2000); const t = +(q.get('t') ?? 84); if (t >= 60 && t <= 160) tempo.value = bpm.textContent = String(t); for (const [k, el] of [['b', beat], ['s', voice]] as const) if ([...el.options].some(o => o.value === q.get(k))) el.value = q.get(k)!; }
draw(); fetch(words).then(r => { if (!r.ok) throw 0; return r.text(); }).then(t => { loadLexicon(t); draw(); bars.dataset.ready = ''; }).catch(() => (status.textContent = 'The pronunciation dictionary did not load, so every word is being sounded out from its spelling.'));
