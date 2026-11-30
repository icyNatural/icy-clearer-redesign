// Living creations (2026-11-30): instruments, simulations, applications and rooms are met as themselves — the running thing,
// woken on request — never replaced by a screenshot. Shared by every environment's viewer (Horizon, Constellation, Listening).
// Access is stated, not assumed: public apps embed from their public address; creations that live only on this computer open only in
// the local author preview (via the Studio helper, loopback only) and are never part of a build; native or offline ones are documented.
import '../styles/living.css';
export type Live = { form: string; url?: string; access: string; embed?: boolean; verbs?: string[]; note?: string; local?: string; previewNote?: string; checked?: string };
export type LivingEntry = { id: string; title: string; glyph?: string; media?: { src: string }; preview?: string; live?: Live };

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
export const isLiving = (e: { live?: Live }) => !!e.live && e.live.form !== 'writing';
export const accessPhrase: Record<string, string> = { public: 'live and public', 'this-computer': 'runs on this computer only', 'not-online': 'not online', documented: 'documented only' };
export const formPhrase = (f: string) => f === 'native' ? 'a native app' : (/^[aeiou]/.test(f) ? 'an ' : 'a ') + f;

function frameFor(url: string, title: string, sameOrigin: boolean) {
  const f = document.createElement('iframe'); f.className = 'hz-liveframe'; f.title = title; f.src = url;
  f.allow = 'fullscreen; accelerometer; gyroscope; xr-spatial-tracking; autoplay'; f.referrerPolicy = 'strict-origin-when-cross-origin';
  // something served from this site's own origin (a local creation in the author preview) runs with an opaque origin, so it can never reach the Studio
  f.setAttribute('sandbox', `allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-pointer-lock allow-modals${sameOrigin ? '' : ' allow-same-origin'}`);
  return f;
}

export function livingStage(e: LivingEntry, opts: { author: boolean; reduced: boolean; className?: string }) {
  const l = e.live!; const box = document.createElement('div'); box.className = `hz-livestage ${opts.className ?? ''}`; box.dataset.access = l.access;
  const tab = (url: string) => `<a class="hz-lv-btn" href="${esc(url)}" target="_blank" rel="noopener">open in its own tab ↗</a>`;
  const entrance = () => e.preview && !opts.reduced ? `<video class="hz-lv-poster" src="${esc(e.preview)}" poster="${esc(e.media?.src ?? '')}" muted loop playsinline autoplay aria-hidden="true"></video>`
    : e.media ? `<img class="hz-lv-poster" src="${esc(e.media.src)}" alt="">` : `<span class="hz-lv-glyph">${esc(e.glyph ?? '◉')}</span>`;
  const wake = (url: string, sameOrigin: boolean) => {
    const f = frameFor(url, e.title, sameOrigin);
    box.innerHTML = `<div class="hz-lv-bar"><span class="hz-lv-state">● awake: ${esc(e.title)}</span>${document.fullscreenEnabled ? '<button type="button" class="hz-lv-btn" data-lv="full">full screen</button>' : ''}${tab(url)}<button type="button" class="hz-lv-btn" data-lv="sleep">let it rest</button></div>`;
    box.append(f); box.classList.add('is-awake'); f.focus();
  };
  const facade = (label: string, onWake: () => void, url?: string) => {
    box.classList.remove('is-awake');
    box.innerHTML = `<button type="button" class="hz-lv-wake" aria-label="${esc(label)}">${entrance()}<span class="hz-lv-call">▶ ${esc(label)}</span></button><div class="hz-lv-bar">${url ? tab(url) : ''}</div>`;
    box.querySelector('.hz-lv-wake')!.addEventListener('click', onWake);
  };
  const quiet = (msg: string) => { box.classList.remove('is-awake'); box.innerHTML = `<p class="hz-lv-note">${msg}</p>${e.media ? `<img class="hz-lv-poster is-doc" src="${esc(e.media.src)}" alt="${esc(e.title)} (screenshot)">` : `<span class="hz-lv-glyph">${esc(e.glyph ?? '◌')}</span>`}`; };
  const begin = () => {
    if (l.form === 'room' && l.url) { // the site's own rooms: step in here, or go fully
      box.innerHTML = `<div class="hz-lv-bar"><span class="hz-lv-state">a room on this site</span><a class="hz-lv-btn" href="${esc(l.url)}">enter fully →</a></div>`; box.append(frameFor(l.url, e.title, false)); box.classList.add('is-awake');
    } else if (l.access === 'public' && l.url && l.embed) facade(`wake ${e.title} here`, () => wake(l.url!, false), l.url);
    else if (l.access === 'public' && l.url) quiet(`<a class="hz-lv-btn" href="${esc(l.url)}" target="_blank" rel="noopener">open ${esc(e.title)} ↗</a>`);
    else if (l.access === 'this-computer') {
      if (!opts.author) quiet('This one lives on Chad’s own computer. It is not online.');
      else facade(`wake ${e.title} here (this computer only)`, async () => {
        box.querySelector('.hz-lv-call')!.textContent = 'looking for it on this computer…';
        try {
          const r = await (await fetch(`/__horizon/local-status?id=${encodeURIComponent(l.local ?? '')}`)).json();
          if (r.running && r.ready !== false) wake(r.url, r.url.startsWith('/'));
          else quiet(r.running ? `It is running on this computer, but that copy started before this creation existed (${esc(r.startedAt?.slice(0, 10) ?? '')}). Close and reopen it with <code>${esc(r.launcher)}</code>, then wake it again.`
            : `Not running on this computer. Start it with <code>${esc(r.launcher || l.local)}</code>, then wake it again.`);
        } catch { quiet('Could not reach the local preview’s helper.'); }
      });
    } else quiet(esc(l.note ?? (l.access === 'not-online' ? 'Not online right now.' : 'Documented here; it cannot run in a browser.')));
  };
  box.addEventListener('click', ev => {
    const b = (ev.target as Element).closest<HTMLElement>('[data-lv]'); if (!b) return;
    if (b.dataset.lv === 'full') box.requestFullscreen?.().catch(() => {});
    if (b.dataset.lv === 'sleep') { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); begin(); }
  });
  begin();
  return box;
}

export function livingRows(e: LivingEntry, row: (k: string, v: string) => string) {
  const l = e.live; if (!l || l.form === 'writing') return '';
  return row('it is', `${esc(formPhrase(l.form))} · ${esc(accessPhrase[l.access] ?? l.access)}`)
    + (l.verbs?.length ? row('in it you can', l.verbs.map(v => `<span class="verb">${esc(v)}</span>`).join('')) : '')
    + (l.note ? row('note', esc(l.note)) : '')
    + (e.preview ? row('moving preview', esc(l.previewNote ?? 'recorded from the running app')) : '');
}
