// Horizon Studio client. Talks only to the local author middleware (/__horizon/*).
const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const esc = (s: string) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const get = (p: string) => fetch('/__horizon/' + p).then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; });
const post = (p: string, body: unknown) => fetch('/__horizon/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-icy-horizon': '1' }, body: JSON.stringify(body) })
  .then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; });
const hourOf = (v: string) => { if (!v) return undefined; const [h, m] = v.split(':').map(Number); return h + m / 60; };
const toTime = (h?: number) => h == null ? '' : `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`;

export async function startStudio() {
  const toast = $('.toast'); let tt = 0;
  const say = (t: string) => { toast.textContent = t; toast.classList.add('on'); clearTimeout(tt); tt = window.setTimeout(() => toast.classList.remove('on'), 3200); };
  const fail = (e: unknown) => say('⚠ ' + (e as Error).message);
  let field = await get('field');

  // tabs
  $$('[data-tab]').forEach(b => b.addEventListener('click', () => {
    $$('[data-tab]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    $$('[data-panel]').forEach(p => (p.hidden = p.dataset.panel !== b.dataset.tab));
    if (b.dataset.tab === 'shore') renderEntries();
    try { sessionStorage.setItem('icy-horizon-studio-tab', b.dataset.tab || 'bring'); } catch {}
  }));

  const ideaBoxes = () => $$('[data-ideas]').forEach(box => { box.innerHTML = field.ideas.map((i: any) => `<label><input type="checkbox" value="${esc(i.id)}"> ${esc(i.words)}</label>`).join(''); });
  ideaBoxes();
  const DOMS = ['observe', 'move', 'play', 'make', 'build', 'think', 'write', 'listen'];
  $$('[data-domains]').forEach(box => { box.innerHTML = DOMS.map(d => `<label><input type="checkbox" value="${d}"> ${d}</label>`).join(''); });
  const chosenDomains = (form: HTMLElement) => $$<HTMLInputElement>('[data-domains] input:checked', form).map(i => i.value);
  const chosenIdeas = (form: HTMLElement) => $$<HTMLInputElement>('[data-ideas] input:checked', form).map(i => i.value);

  // ── bring in: archive roots ──
  const { list } = await get('sources');
  let place = -1, path = '', picked: { root?: number; path?: string; source?: string; name: string } | null = null;
  $('[data-places]').innerHTML = list.map((r: any) => `<button class="btn" type="button" data-root="${r.i}" ${r.ok ? '' : 'disabled title="not found on this computer"'}>${esc(r.name)}</button>`).join('');
  $('[data-places]').addEventListener('click', e => { const b = (e.target as Element).closest<HTMLElement>('[data-root]'); if (b) { place = +b.dataset.root!; path = ''; browse(); } });
  async function browse() {
    try {
      const r = await get(`browse?root=${place}&path=${encodeURIComponent(path)}`);
      $('[data-crumbs]').innerHTML = `${esc(list[place].name)} / ${esc(r.path)} ${path ? '<button class="btn" type="button" data-up>↑ up</button>' : ''}`;
      $('[data-dirs]').innerHTML = r.dirs.map((d: string) => `<button type="button" data-dir="${esc(d)}">${esc(d)}</button>`).join('');
      $('[data-grid]').innerHTML = r.files.map((f: any) => `<button type="button" data-file="${esc(f.name)}" aria-pressed="false" title="${esc(f.name)}">${f.video ? '' : `<img loading="lazy" alt="" src="/__horizon/thumb?root=${place}&path=${encodeURIComponent((r.path ? r.path + '/' : '') + f.name)}">`}<span>${f.video ? '▶ ' : ''}${new Date(f.mtime).toLocaleDateString()}</span></button>`).join('') + (r.more ? `<p class="note">…and ${r.more} more (newest shown)</p>` : '');
      (r as any)._path = r.path; path = r.path;
    } catch (e) { fail(e); }
  }
  $('[data-crumbs]').addEventListener('click', e => { if ((e.target as Element).closest('[data-up]')) { path = path.split(/[\\/]/).slice(0, -1).join('/'); browse(); } });
  $('[data-dirs]').addEventListener('click', e => { const b = (e.target as Element).closest<HTMLElement>('[data-dir]'); if (b) { path = (path ? path + '/' : '') + b.dataset.dir; browse(); } });
  $('[data-grid]').addEventListener('click', e => {
    const b = (e.target as Element).closest<HTMLElement>('[data-file]'); if (!b) return;
    $$('[data-grid] [aria-pressed]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    picked = { root: place, path: (path ? path + '/' : '') + b.dataset.file, name: b.dataset.file! };
    showForm();
  });
  const form = $<HTMLFormElement>('[data-bring]');
  const showForm = () => { form.hidden = false; $('[data-picked]').textContent = picked!.name; form.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };
  form.addEventListener('submit', async e => {
    e.preventDefault(); if (!picked) return; const d = new FormData(form); const btn = form.querySelector('button')!; btn.disabled = true; btn.textContent = 'Making the web copy…';
    try {
      const r = await post('add', { root: picked.root, path: picked.path, source: picked.source, title: d.get('title'), words: d.get('words'), visibility: d.get('visibility'), hour: hourOf(String(d.get('hour') || '')), ideas: chosenIdeas(form), domains: chosenDomains(form) });
      field = await get('field'); say(`On the shore: ${r.entry.title} (${r.entry.visibility}${r.entry.hourSource === 'exif' ? ', time from the photo' : ''})`); form.reset(); form.hidden = true;
    } catch (err) { fail(err); } finally { btn.disabled = false; btn.textContent = 'Bring to the shore'; }
  });

  // drop / pick from this device → saved into the inbox as new files
  const drop = $('[data-drop]');
  const upload = async (files: FileList | File[]) => {
    for (const f of files) {
      try {
        say(`Saving ${f.name} to your inbox…`);
        const r = await fetch('/__horizon/upload', { method: 'POST', headers: { 'x-icy-horizon': '1', 'x-file-name': encodeURIComponent(f.name), 'Content-Type': 'application/octet-stream' }, body: f }).then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; });
        picked = { source: r.source, name: f.name }; showForm(); say(`${f.name} is in your inbox. Add words and bring it to the shore.`);
      } catch (e) { fail(e); }
    }
  };
  $<HTMLInputElement>('[data-pick]').addEventListener('change', e => upload((e.target as HTMLInputElement).files!));
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer?.files.length) upload(e.dataTransfer.files); });

  // ── write: note / clip / idea ──
  $<HTMLFormElement>('[data-note]').addEventListener('submit', async e => { e.preventDefault(); const f = e.target as HTMLFormElement, d = new FormData(f);
    try { const r = await post('add', { kind: 'note', title: d.get('title'), words: d.get('words'), visibility: d.get('visibility'), hour: hourOf(String(d.get('hour') || '')), ideas: chosenIdeas(f), domains: chosenDomains(f) }); field = await get('field'); f.reset(); say(`Placed: ${r.entry.title}`); } catch (err) { fail(err); } });
  $<HTMLFormElement>('[data-clip]').addEventListener('submit', async e => { e.preventDefault(); const f = e.target as HTMLFormElement, d = new FormData(f);
    try { const r = await post('add', { kind: 'clip', url: d.get('url'), title: d.get('title'), visibility: d.get('visibility'), hour: hourOf(String(d.get('hour') || '')) }); field = await get('field'); f.reset(); say(`Placed: ${r.entry.title}`); } catch (err) { fail(err); } });
  $<HTMLFormElement>('[data-idea]').addEventListener('submit', async e => { e.preventDefault(); const f = e.target as HTMLFormElement, d = new FormData(f);
    try { await post('idea', { words: d.get('words'), forming: d.get('forming') === 'on', visibility: d.get('visibility') }); field = await get('field'); ideaBoxes(); f.reset(); say('In the sky.'); } catch (err) { fail(err); } });

  // ── from X ──
  let xq = '', xoff = 0, xloaded = false;
  const xform = $<HTMLFormElement>('[data-xsearch]');
  async function xsearch(append = false) {
    const d = new FormData(xform);
    xq = `q=${encodeURIComponent(String(d.get('q') || ''))}&year=${d.get('year') || ''}&media=${d.get('media') ? 1 : 0}&replies=${d.get('replies') ? 1 : 0}`;
    if (!append) xoff = 0;
    $('[data-xcount]').textContent = 'Reading the archive…';
    try {
      const r = await get(`x?${xq}&offset=${xoff}`);
      if (!xloaded) { $('[data-xyears]').insertAdjacentHTML('beforeend', r.years.map((y: string) => `<option>${y}</option>`).join('')); xloaded = true; }
      $('[data-xcount]').textContent = `${r.total.toLocaleString()} posts · ${r.name}`;
      const html = r.posts.map((p: any) => `<div class="entry" data-x="${esc(p.id)}">
        ${p.media.length ? `<img src="/__horizon/xmedia?file=${encodeURIComponent(p.media[0])}" alt="">` : '<div class="g">❝</div>'}
        <div style="display:grid;gap:6px"><div class="note">${esc(p.date)} · ${String(Math.floor(p.hour)).padStart(2, '0')}:${String(Math.round((p.hour % 1) * 60) % 60).padStart(2, '0')}${p.reply ? ' · reply' : ''}${p.likes ? ` · ♥ ${p.likes}` : ''}</div>
        <div style="white-space:pre-wrap;font-family:'Cormorant Garamond',serif;font-size:18px">${esc(p.text)}</div>
        <div class="row">${p.media.length ? p.media.map((m: string, i: number) => `<button class="btn" type="button" data-xadd data-media="${esc(m)}">bring photo ${p.media.length > 1 ? i + 1 : ''} as draft</button>`).join('') : ''}<button class="btn" type="button" data-xadd>bring the words as a draft note</button></div></div></div>`).join('');
      $('[data-xlist]').innerHTML = append ? $('[data-xlist]').innerHTML + html : html;
      $('[data-xmore]').hidden = xoff + 50 >= r.total;
    } catch (e) { fail(e); }
  }
  xform.addEventListener('submit', e => { e.preventDefault(); xsearch(); });
  $('[data-xmore]').addEventListener('click', () => { xoff += 50; xsearch(true); });
  $$('[data-tab="x"]').forEach(b => b.addEventListener('click', () => { if (!xloaded) xsearch(); }));
  $('[data-xlist]').addEventListener('click', async ev => {
    const b = (ev.target as Element).closest<HTMLElement>('[data-xadd]'); if (!b) return;
    const id = b.closest<HTMLElement>('[data-x]')!.dataset.x; b.setAttribute('disabled', ''); b.textContent = 'bringing…';
    try { const r = await post('add', { x: id, media: b.dataset.media, visibility: 'draft' }); field = await get('field'); b.textContent = `on the shore (draft) at ${toTime(r.entry.hour)}`; }
    catch (e) { fail(e); b.removeAttribute('disabled'); b.textContent = 'try again'; }
  });

  // ── on the shore ──
  function renderEntries() {
    const recorded = (e: any) => e.hour != null && (e.hourSource === 'exif' || e.hourSource === 'post');
    const when = (e: any) => recorded(e) ? `${toTime(e.hour)} ${e.hourSource === 'exif' ? 'by the camera' : 'by the post'}` : e.hourSource === 'experienced' ? `your time · ${toTime(e.hour)}` : e.hourSource === 'light' ? `by its light (${esc(e.light ?? '')})` : e.hourSource === 'file' ? 'untimed (file saved)' : 'untimed';
    $('[data-entries]').innerHTML = [...field.entries].sort((a: any, b: any) => (a.hour ?? 99) - (b.hour ?? 99)).map((e: any) => `
      <div class="entry" data-id="${esc(e.id)}">
        ${e.media ? `<img src="${esc(e.media.thumb)}" alt="">` : `<div class="g">${esc(e.glyph ?? '❝')}</div>`}
        <div style="display:grid;gap:6px">
          <div><span class="vis-${esc(e.visibility)}">${esc(e.visibility)}</span> · ${esc(e.kind)} · ${when(e)}${e.titleSource === 'placeholder' ? ' · <em>placeholder caption</em>' : ''}${e.live && e.live.form !== 'writing' ? ` · <b>${esc(e.live.form)}: ${esc(e.live.access === 'public' ? 'live' : e.live.access)}</b>${e.live.url ? ` <a href="${esc(e.live.url)}" target="_blank" rel="noopener">↗</a>` : ''}` : ''}</div>
          <input value="${esc(e.title)}" data-k="title" aria-label="Title">
          <textarea data-k="words" aria-label="Words" placeholder="words (optional)">${esc(e.words ?? '')}</textarea>
          <input value="${esc(e.experienced ?? '')}" data-k="experienced" aria-label="Your own sense of when this was" placeholder="your time, in words (optional) — e.g. the end of a long night">
          <div class="row">
            <label>Visibility<select data-k="visibility">${['public', 'draft', 'private'].map(v => `<option ${v === e.visibility ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
            ${recorded(e) ? `<label>Recorded<input type="time" value="${toTime(e.hour)}" disabled title="A clock recorded this; it is kept as it is."></label>` : `<label title="Optional. Place it in your own day — your sleep, work and making need not run morning to night. Leave empty to let it float, untimed.">Your time<input type="time" data-k="hour" value="${e.hourSource === 'experienced' ? toTime(e.hour) : ''}"></label>`}
            <label style="flex-direction:row;display:flex;gap:6px;align-items:center"><input type="checkbox" data-k="featured" ${e.featured ? 'checked' : ''} style="width:auto"> larger</label>
          </div>
          <div class="ideas" data-row-domains>${DOMS.map(d => `<label><input type="checkbox" value="${d}" ${(e.domains ?? []).includes(d) ? 'checked' : ''}> ${d}</label>`).join('')}${e.audio ? `<audio controls preload="none" src="${esc(e.audio)}" style="height:32px"></audio>` : ''}
          </div>
          <div class="row"><button class="btn primary" type="button" data-save>Save</button><button class="btn" type="button" data-remove>Take off the shore</button><a class="btn" href="/horizon.html#/at/${esc(e.id)}" target="_blank" style="text-align:center;text-decoration:none">see it</a></div>
        </div>
      </div>`).join('');
  }
  $('[data-entries]').addEventListener('click', async ev => {
    const row = (ev.target as Element).closest<HTMLElement>('.entry'); if (!row) return; const id = row.dataset.id!;
    try {
      if ((ev.target as Element).closest('[data-save]')) {
        const v = (k: string) => row.querySelector<HTMLInputElement>(`[data-k="${k}"]`)!;
        const hv = row.querySelector<HTMLInputElement>('[data-k="hour"]'); const e0 = field.entries.find((x: any) => x.id === id);
        const timePatch = hv ? (hv.value ? { hour: hourOf(hv.value) } : e0?.hourSource === 'experienced' ? { unplace: true } : {}) : {};
        const r = await post('entry', { id, patch: { ...timePatch, experienced: v('experienced').value, title: v('title').value, words: v('words').value, visibility: v('visibility').value, featured: v('featured').checked, domains: [...row.querySelectorAll<HTMLInputElement>('[data-row-domains] input:checked')].map(i => i.value) } });
        field = await get('field'); renderEntries(); say(`Saved ${r.entry.title} — ${r.entry.visibility}`);
      }
      if ((ev.target as Element).closest('[data-remove]') && confirm('Take this off the shore? The original file is not touched.')) { await post('entry', { id, patch: { remove: true } }); field = await get('field'); renderEntries(); say('Taken off the shore.'); }
    } catch (e) { fail(e); }
  });

  // ── elsewhere ──
  let ids = (await get('identities')).places as any[];
  const renderPlaces = () => { $('[data-places-edit]').innerHTML = ids.map((p, i) => `<div class="card" data-i="${i}"><div class="row">
      <label>Platform<input data-k="platform" value="${esc(p.platform)}"></label><label>Handle<input data-k="handle" value="${esc(p.handle)}"></label></div>
      <label>Link (https)<input data-k="url" value="${esc(p.url)}" inputmode="url"></label>
      <label>What it carries<input data-k="carries" value="${esc(p.carries)}"></label>
      <div class="row"><label style="flex-direction:row;display:flex;gap:6px;align-items:center"><input type="checkbox" data-k="public" ${p.public === true ? 'checked' : ''} style="width:auto"> show on the site</label><button class="btn" type="button" data-del>remove</button></div></div>`).join(''); };
  renderPlaces();
  const readPlaces = () => $$('[data-places-edit] .card').map(c => ({ id: ids[Number(c.dataset.i)]?.id, role: ids[Number(c.dataset.i)]?.role, platform: c.querySelector<HTMLInputElement>('[data-k=platform]')!.value, handle: c.querySelector<HTMLInputElement>('[data-k=handle]')!.value, url: c.querySelector<HTMLInputElement>('[data-k=url]')!.value, carries: c.querySelector<HTMLInputElement>('[data-k=carries]')!.value, public: c.querySelector<HTMLInputElement>('[data-k=public]')!.checked }));
  $('[data-add-place]').addEventListener('click', () => { ids = readPlaces(); ids.push({ platform: '', handle: '', url: '', carries: '', public: false }); renderPlaces(); });
  $('[data-places-edit]').addEventListener('click', e => { const c = (e.target as Element).closest<HTMLElement>('[data-del]'); if (c) { ids = readPlaces(); ids.splice(+c.closest<HTMLElement>('.card')!.dataset.i!, 1); renderPlaces(); } });
  $('[data-save-places]').addEventListener('click', async () => { try { const r = await post('identities', { places: readPlaces() }); ids = r.places; renderPlaces(); say('Saved.'); } catch (e) { fail(e); } });
  try {
    const last = sessionStorage.getItem('icy-horizon-studio-tab');
    $$('[data-tab]').find(button => button.dataset.tab === last)?.click();
  } catch {}

}
