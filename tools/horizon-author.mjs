// Horizon Studio middleware — runs only in `astro dev --mode author` (npm run edit). Never part of a build.
// Reads originals from configured archive roots; never writes to them (except saving a phone/drag upload
// into the configured inbox as a NEW file). Writes field.json, identities.json and derived copies only.
import { readFile, writeFile, rename, readdir, stat, realpath, mkdir, copyFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { resolve, join, extname, basename, sep } from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { spawn } from 'node:child_process';
const run = (args) => new Promise((ok, no) => { const c = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args]); let err = ''; c.stderr.on('data', d => err += d); c.on('error', no); c.on('close', code => code ? no(new Error('ffmpeg: ' + err.slice(-300))) : ok()); });
import { deriveEntry, readField, writeField, PRIVATE_DIR, PUBLIC_DIR } from './horizon-derive.mjs';

const IMG = new Set(['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif', '.gif', '.tif', '.tiff']);
const VID = new Set(['.mp4', '.mov', '.webm', '.m4v']);
const AUD = new Set(['.wav', '.mp3', '.m4a', '.flac', '.aif', '.aiff', '.ogg']);
const KINDS = new Set(['photo', 'video', 'clip', 'note', 'room', 'instrument', 'sound']);
const DOMAINS = new Set(['observe', 'move', 'play', 'make', 'build', 'think', 'write', 'listen']);
const kindOf = f => { const x = extname(f).toLowerCase(); return VID.has(x) ? 'video' : AUD.has(x) ? 'sound' : 'photo'; };
const domainsOf = v => Array.isArray(v) ? [...new Set(v.filter(d => DOMAINS.has(d)))] : undefined;
const VIS = new Set(['public', 'draft', 'private']);
const LIVE_FORMS = new Set(['instrument', 'simulation', 'application', 'model', 'room', 'native', 'writing']);
const LIVE_ACCESS = new Set(['public', 'this-computer', 'not-online', 'documented']);
const localMedia = f => IMG.has(extname(f).toLowerCase()) || VID.has(extname(f).toLowerCase()) || AUD.has(extname(f).toLowerCase());
const MIME = { '.mp4': 'video/mp4', '.m4a': 'audio/mp4', '.webm': 'video/webm', '.png': 'image/png', '.webp': 'image/webp' };
const clean = (v, max = 2000) => typeof v === 'string' ? v.replace(/[\x00-\x1f\x7f\u2028\u2029]/g, ' ').trim().slice(0, max) : undefined;
const slug = s => (s || 'item').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').slice(0, 48) || 'item';
const expand = p => p.replace(/%([^%]+)%/g, (_, k) => process.env[k] ?? process.env[k.toUpperCase()] ?? `%${k}%`);

export function horizonAuthor() {
  let enabled = false;
  return {
    name: 'icy-horizon-author', apply: 'serve',
    config(_, env) { enabled = env.mode === 'author'; },
    configureServer(server) {
      if (!enabled) return;
      const root = server.config.root;
      let writing = false;
      const archiveFile = resolve(root, '.icy-private/archive.json');
      const readArchive = async () => {
        const raw = await readFile(archiveFile, 'utf8').catch(error => {
          if (error.code !== 'ENOENT') throw error;
          return '{"roots":[],"exports":[],"localApps":{}}';
        });
        return JSON.parse(raw);
      };
      const identitiesFile = resolve(root, 'src/data/horizon/identities.json');
      const roots = async () => {
        const cfg = (await readArchive());
        return Promise.all(cfg.roots.map(async (r, i) => {
          const p = expand(r.path); const abs = resolve(root, p);
          let ok = false; try { ok = (await stat(abs)).isDirectory(); } catch {}
          return { i, name: r.name, path: abs, ok };
        })).then(list => ({ list, inbox: expand(cfg.inbox || '') }));
      };
      // resolve a path inside a root, refusing escapes (.., junctions out of the root)
      const inside = async (rootIndex, rel = '') => {
        const { list } = await roots(); const r = list[+rootIndex]; if (!r || !r.ok) throw new Error('That place is not available.');
        const base = await realpath(r.path); const target = await realpath(resolve(base, rel || '.'));
        if (target !== base && !target.startsWith(base + sep)) throw new Error('Outside the archive root.');
        return { base, target };
      };
      // ── X archive (official export): own public posts + their media only. DMs are never read. ──
      let xCache = null;
      const loadX = async () => {
        if (xCache) return xCache;
        const cfg = (await readArchive()); const x = (cfg.exports || []).find(e => e.kind === 'x');
        if (!x) throw new Error('No X archive configured in archive.json.');
        const data = join(expand(x.path), 'data'); const all = [];
        for (const f of (await readdir(data)).filter(n => /^tweets(-part\d+)?\.js$/.test(n))) { const s = await readFile(join(data, f), 'utf8'); all.push(...JSON.parse(s.slice(s.indexOf('[')))); }
        const mediaDir = join(data, 'tweets_media'); const media = new Map();
        for (const n of await readdir(mediaDir)) { const id = n.split('-')[0]; if (!media.has(id)) media.set(id, []); media.get(id).push(n); }
        const parts = new Intl.DateTimeFormat('en-CA', { timeZone: x.timeZone || 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
        const posts = all.map(({ tweet: t }) => {
          let text = t.full_text || '';
          for (const u of t.entities?.urls || []) text = text.split(u.url).join(u.expanded_url || '');
          for (const m of t.extended_entities?.media || t.entities?.media || []) text = text.split(m.url).join('');
          text = text.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
          // post IDs after Nov 2010 encode their own creation time; prefer it over created_at (a few records carry impossible years)
          const when = /^\d{15,}$/.test(t.id_str || '') ? new Date(Number(BigInt(t.id_str) >> 22n) + 1288834974657) : new Date(t.created_at);
          const p = Object.fromEntries(parts.formatToParts(when).map(v => [v.type, v.value]));
          return { id: t.id_str, text, date: `${p.year}-${p.month}-${p.day}`, hour: Math.round(((+p.hour % 24) + +p.minute / 60) * 100) / 100,
            rt: /^RT @/.test(text), reply: !!t.in_reply_to_status_id_str, likes: +t.favorite_count || 0,
            media: (media.get(t.id_str) || []).filter(n => IMG.has(extname(n).toLowerCase()) || VID.has(extname(n).toLowerCase())) };
        }).sort((a, b) => b.date.localeCompare(a.date) || b.hour - a.hour);
        xCache = { posts, mediaDir, name: x.name }; return xCache;
      };
      const json = (res, status, data) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
      const saveJson = async (file, data) => { const t = file + '.tmp'; await writeFile(t, JSON.stringify(data, null, 2) + '\n'); await rename(t, file); };
      const uniqueId = (field, s) => { let id = slug(s), n = 2; while (field.entries.some(e => e.id === id)) id = `${slug(s)}-${n++}`; return id; };

      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/__horizon/')) return next();
        let ownsWrite = false;
        try {
          const url = new URL(req.url, `http://${req.headers.host}`);
          const route = url.pathname.slice('/__horizon/'.length);

          // ── reads ──
          if (req.method === 'GET') {
            if (route === 'field') return json(res, 200, await readField());
            if (route === 'identities') return json(res, 200, JSON.parse(await readFile(identitiesFile, 'utf8')));
            if (route === 'sources') return json(res, 200, await roots());
            if (route === 'browse') {
              const { base, target } = await inside(url.searchParams.get('root'), url.searchParams.get('path') || '');
              const names = await readdir(target, { withFileTypes: true });
              const dirs = [], files = [];
              for (const d of names) {
                if (d.name.startsWith('.') || d.name.startsWith('$')) continue;
                if (d.isDirectory()) dirs.push(d.name);
                else { const ext = extname(d.name).toLowerCase(); if (IMG.has(ext) || VID.has(ext)) { try { const s = await stat(join(target, d.name)); files.push({ name: d.name, size: s.size, mtime: s.mtimeMs, video: VID.has(ext) }); } catch {} } }
              }
              files.sort((a, b) => b.mtime - a.mtime); dirs.sort((a, b) => a.localeCompare(b));
              return json(res, 200, { path: target.slice(base.length).replace(/^[\\/]/, ''), dirs, files: files.slice(0, 400), more: Math.max(0, files.length - 400) });
            }
            if (route === 'thumb') {
              const { target } = await inside(url.searchParams.get('root'), url.searchParams.get('path'));
              if (!IMG.has(extname(target).toLowerCase())) { res.writeHead(204); return res.end(); }
              const buf = await sharp(target, { failOn: 'none' }).rotate().resize(360, 360, { fit: 'inside' }).webp({ quality: 66 }).toBuffer(); // in memory, metadata dropped
              res.writeHead(200, { 'Content-Type': 'image/webp', 'Cache-Control': 'no-store' }); return res.end(buf);
            }
            if (route === 'x') {
              const X = await loadX(); const q = (url.searchParams.get('q') || '').toLowerCase(), year = url.searchParams.get('year') || '';
              const withMedia = url.searchParams.get('media') === '1', replies = url.searchParams.get('replies') === '1', off = +(url.searchParams.get('offset') || 0);
              const hits = X.posts.filter(p => !p.rt && (replies || !p.reply) && (!withMedia || p.media.length) && (!year || p.date.startsWith(year)) && (!q || p.text.toLowerCase().includes(q)));
              const years = [...new Set(X.posts.map(p => p.date.slice(0, 4)))].sort().reverse();
              return json(res, 200, { name: X.name, total: hits.length, years, posts: hits.slice(off, off + 50) });
            }
            if (route === 'xmedia') {
              const X = await loadX();
              const name = url.searchParams.get('file');
              if (!name || !X.posts.some(post => post.media.includes(name))) return json(res, 404, { error: 'Media unavailable.' });
              const base = await realpath(X.mediaDir);
              const file = await realpath(resolve(base, name));
              if (!file.startsWith(base + sep)) return json(res, 404, { error: 'Media unavailable.' });
              if (!IMG.has(extname(file).toLowerCase())) { res.writeHead(204); return res.end(); }
              const buf = await sharp(file, { failOn: 'none' }).rotate().resize(360, 360, { fit: 'inside' }).webp({ quality: 66 }).toBuffer();
              res.writeHead(200, { 'Content-Type': 'image/webp', 'Cache-Control': 'no-store' }); return res.end(buf);
            }
            if (route.startsWith('privatev/')) {
              const file = resolve(root, '.horizon-private/v', basename(route)); res.writeHead(200, { 'Content-Type': MIME[extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
              return createReadStream(file).on('error', () => res.end()).pipe(res);
            }
            // ── creations that live only on this computer (never built, never public) ──
            if (route === 'local-status' || route.startsWith('local/')) {
              const cfg = (await readArchive()).localApps || {};
              const key = route === 'local-status' ? url.searchParams.get('id') : route.slice(6); const app = key !== 'about' && cfg[key];
              if (!app) return json(res, 404, { error: 'Unknown local creation.' });
              if (app.file) {
                if (route === 'local-status') { let ok = false; try { ok = (await stat(expand(app.file))).isFile(); } catch {} return json(res, 200, { running: ok, url: '/__horizon/local/' + key }); }
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); return createReadStream(expand(app.file)).on('error', () => res.end()).pipe(res);
              }
              if (app.server) { // a loopback server that must already be running; the Studio only looks for it, never starts it
                for (const port of app.server.ports) {
                  try { const r = await fetch(`http://127.0.0.1:${port}${app.server.health}`, { signal: AbortSignal.timeout(800) }); const h = r.ok ? await r.json() : null;
                    if (h && h.name === app.server.name) {
                      let ready = true; // a server started before the creation existed cannot show it yet
                      if (app.server.requires) { try { const c = await (await fetch(`http://127.0.0.1:${port}${app.server.requires.list}`, { signal: AbortSignal.timeout(1500) })).json(); ready = (c[app.server.requires.key] || []).some(x => x.id === app.server.requires.id); } catch { ready = false; } }
                      return json(res, 200, { running: true, ready, url: `http://127.0.0.1:${port}/${app.server.path || ''}`, startedAt: h.startedAt, launcher: app.server.launcher || '' });
                    } } catch {}
                }
                return json(res, 200, { running: false, launcher: app.server.launcher || '' });
              }
              return json(res, 404, { error: 'Unknown local creation.' });
            }
            if (route.startsWith('private/')) {
              const file = resolve(PRIVATE_DIR, basename(route)); res.writeHead(200, { 'Content-Type': 'image/webp', 'Cache-Control': 'no-store' });
              return createReadStream(file).on('error', () => res.end()).pipe(res);
            }
            return json(res, 404, { error: 'Unknown.' });
          }

          // ── writes ── (same-origin fetch with custom header)
          if (req.method !== 'POST' || req.headers['x-icy-horizon'] !== '1' || req.headers.origin !== `http://${req.headers.host}`) return json(res, 403, { error: 'Same-origin studio requests only.' });
          const chunks = []; let bytes = 0;
          for await (const c of req) { bytes += c.length; if (bytes > 64 * 1024 * 1024) throw new Error('Too large (64 MB maximum).'); chunks.push(c); }
          const raw = Buffer.concat(chunks);
          if (writing) return json(res, 409, { error: 'Another Studio operation is saving. Try again.' });
          writing = ownsWrite = true;

          if (route === 'upload') { // phone / drag-and-drop: keep the original as a new file in the inbox, then bring it in
            const name = basename(clean(decodeURIComponent(req.headers['x-file-name'] || 'upload.jpg'), 120)).replace(/[^\w.\- ]/g, '_');
            const ext = extname(name).toLowerCase(); if (!IMG.has(ext) && !VID.has(ext) && !AUD.has(ext)) throw new Error('Photos, videos or sound only.');
            const { inbox } = await roots(); if (!inbox) throw new Error('No inbox configured in archive.json.');
            await mkdir(inbox, { recursive: true });
            const hash = createHash('sha256').update(raw).digest('hex').slice(0, 10);
            const dest = join(inbox, `${basename(name, ext)}-${hash}${ext}`);
            try { await stat(dest); } catch { await writeFile(dest, raw, { flag: 'wx' }); }
            return json(res, 200, { source: dest });
          }
          const body = JSON.parse(raw.toString() || '{}');
          const field = await readField();

          if (route === 'add') { // from an archive root, an uploaded file, a note, or a YouTube clip
            let source = null, kind = KINDS.has(body.kind) ? body.kind : 'photo', extra = {};
            if (body.root != null && body.path) { const { target } = await inside(body.root, body.path); source = target; kind = kindOf(target); }
            else if (body.source) {
              const { inbox } = await roots();
              if (!inbox) throw new Error('No inbox configured.');
              const real = await realpath(body.source);
              if (!real.startsWith((await realpath(inbox)) + sep)) throw new Error('Unknown source.');
              source = real; kind = kindOf(real);
            }
            else if (body.x) { // one of your own posts from the X archive → a draft that remembers where it was first said
              const X = await loadX(); const post = X.posts.find(p => p.id === String(body.x)); if (!post) throw new Error('Post not found in the archive.');
              const file = body.media && post.media.includes(body.media) ? body.media : null;
              if (file) {
                const base = await realpath(X.mediaDir);
                source = await realpath(resolve(base, file));
                if (!source.startsWith(base + sep)) throw new Error('Outside the X media archive.');
                kind = kindOf(source);
              } else kind = 'note';
              const first = post.text.split(/(?<=[.!?])\s|\n/)[0].slice(0, 90);
              body.title = body.title || first || 'Post'; body.words = body.words ?? post.text;
              extra = { titleSource: 'X post', captured: `${post.date}T${String(Math.floor(post.hour)).padStart(2, '0')}:${String(Math.round((post.hour % 1) * 60) % 60).padStart(2, '0')}`, hour: post.hour, hourSource: 'post',
                elsewhere: [{ platform: 'x', url: `https://x.com/i/status/${post.id}` }], from: 'x-archive' };
            }
            if (source && (!localMedia(source) || !(await stat(source)).isFile())) throw new Error('Choose a supported media file.');
            if (kind === 'video' && source) { // web copy: ≤1280px H.264, all metadata (incl. location) removed; poster frame extracted
              const vis0 = VIS.has(body.visibility) ? body.visibility : 'draft';
              const vid = uniqueId(field, body.title || basename(source, extname(source)));
              const dir = resolve(root, vis0 === 'public' ? 'public/horizon/v' : '.horizon-private/v'); await mkdir(dir, { recursive: true });
              const out = join(dir, `${vid}.mp4`), poster = resolve(root, '.horizon-private/posters', `${vid}.jpg`); await mkdir(resolve(root, '.horizon-private/posters'), { recursive: true });
              await run(['-i', source, '-map_metadata', '-1', '-map', '0:v:0', '-map', '0:a?', '-vf', "scale='min(1280,iw)':-2", '-c:v', 'libx264', '-crf', '26', '-preset', 'veryfast', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', out]);
              await run(['-ss', '0.6', '-i', out, '-frames:v', '1', '-q:v', '3', poster]);
              extra = { ...extra, video: vis0 === 'public' ? `/horizon/v/${vid}.mp4` : `/__horizon/privatev/${vid}.mp4`, original: source };
              source = poster; body.title = body.title || basename(extra.original, extname(extra.original));
            }
            if (kind === 'sound' && source) { // web copy: AAC m4a, metadata removed; waveform image becomes its visual (and its contact grid)
              const vis0 = VIS.has(body.visibility) ? body.visibility : 'draft';
              const sid = uniqueId(field, body.title || basename(source, extname(source)));
              const dir = resolve(root, vis0 === 'public' ? 'public/horizon/v' : '.horizon-private/v'); await mkdir(dir, { recursive: true });
              const out = join(dir, sid + '.m4a'), wave = resolve(root, '.horizon-private/posters', sid + '.png'); await mkdir(resolve(root, '.horizon-private/posters'), { recursive: true });
              await run(['-i', source, '-map_metadata', '-1', '-vn', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out]);
              await run(['-i', source, '-filter_complex', 'aformat=channel_layouts=mono,showwavespic=s=1600x900:colors=#2b3a35', '-frames:v', '1', wave]);
              extra = { ...extra, audio: (vis0 === 'public' ? '/horizon/v/' : '/__horizon/privatev/') + sid + '.m4a', original: source };
              source = wave; body.title = body.title || basename(extra.original, extname(extra.original));
            }
            if (kind === 'clip') {
              const m = String(body.url || '').match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/); if (!m) throw new Error('Paste a YouTube link.');
              const o = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + m[1])}`).then(r => r.ok ? r.json() : null);
              const thumbUrl = `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg`;
              const t = await fetch(thumbUrl); if (!t.ok) throw new Error('Could not fetch the clip thumbnail.');
              await mkdir(resolve(root, '.horizon-private/remote'), { recursive: true });
              source = resolve(root, '.horizon-private/remote', `${m[1]}.jpg`); await writeFile(source, Buffer.from(await t.arrayBuffer()));
              extra = { youtube: m[1], titleSource: 'YouTube title', elsewhere: [{ platform: 'youtube', url: `https://www.youtube.com/watch?v=${m[1]}` }] };
              body.title = body.title || o?.title || 'Clip';
            }
            const vis = VIS.has(body.visibility) ? body.visibility : 'draft';
            const entry = { id: uniqueId(field, body.title || (source ? basename(source, extname(source)) : 'note')), kind, title: clean(body.title, 200) || 'Untitled', titleSource: body.title ? 'own words' : 'placeholder',
              ...(clean(body.words, 4000) ? { words: clean(body.words, 4000) } : {}), ...(source ? { source } : {}), ...extra,
              ideas: Array.isArray(body.ideas) ? body.ideas.filter(i => field.ideas.some(x => x.id === i)) : [], visibility: vis, added: new Date().toISOString().slice(0, 10), ...(domainsOf(body.domains)?.length ? { domains: domainsOf(body.domains) } : {}) };
            if (source) await deriveEntry(entry); // a camera clock, if there is one, is the recorded time
            if (entry.hourSource !== 'exif' && typeof body.hour === 'number' && body.hour >= 0 && body.hour < 24) { entry.hour = body.hour; entry.hourSource = 'experienced'; } // else: placed by you, in your own time
            if (entry.hour == null && (extra.original || source)) { // no capture time: use when the file was saved, and say so
              try { const m = new Date((await stat(extra.original || entry.source)).mtimeMs); entry.hour = Math.round((m.getHours() + m.getMinutes() / 60) * 100) / 100; entry.hourSource = 'file'; entry.captured = entry.captured || m.toISOString().slice(0, 16); } catch {}
            }
            if (entry.hour == null) entry.hourSource = 'unrecorded'; // no clock recorded it: it is not forced onto an hour
            field.entries.push(entry); await writeField(field);
            return json(res, 200, { entry });
          }
          if (route === 'entry') {
            const e = field.entries.find(x => x.id === body.id); if (!e) throw new Error('Not found.');
            const p = body.patch || {};
            if (p.title !== undefined) { e.title = clean(p.title, 200) || e.title; e.titleSource = 'own words'; }
            if (p.words !== undefined) { const w = clean(p.words, 4000); if (w) e.words = w; else delete e.words; }
            if (p.ideas) e.ideas = p.ideas.filter(i => field.ideas.some(x => x.id === i));
            if (p.featured !== undefined) e.featured = !!p.featured;
            if (p.kind && KINDS.has(p.kind)) e.kind = p.kind;
            if (p.domains) e.domains = domainsOf(p.domains);
            if (Array.isArray(p.links)) e.links = p.links.filter(id => field.entries.some(x => x.id === id && x.id !== e.id));
            if (typeof p.hour === 'number' && p.hour >= 0 && p.hour < 24 && !['exif', 'post'].includes(e.hourSource)) { e.hour = p.hour; e.hourSource = 'experienced'; delete e.hourNote; }
            if (p.unplace && !['exif', 'post'].includes(e.hourSource)) { delete e.hour; e.hourSource = 'unrecorded'; }
            if (p.experienced !== undefined) { const w = clean(p.experienced, 300); if (w) e.experienced = w; else delete e.experienced; }
            if (p.live !== undefined) {
              const l = p.live || {}; const url = /^https:\/\/[^\s"<>]+$/.test(l.url || '') ? l.url : (typeof l.url === 'string' && /^\/[\w\-./]*$/.test(l.url) ? l.url : undefined);
              if (!l.form) delete e.live;
              else e.live = { ...(e.live || {}), form: LIVE_FORMS.has(l.form) ? l.form : 'application', access: LIVE_ACCESS.has(l.access) ? l.access : (url ? 'public' : 'documented'),
                ...(url ? { url } : {}), ...(typeof l.local === 'string' && /^[\w-]+$/.test(l.local) ? { local: l.local } : {}), embed: l.embed !== false && (!!url || typeof l.local === 'string'), ...(clean(l.note, 400) ? { note: clean(l.note, 400) } : {}),
                ...(Array.isArray(l.verbs) ? { verbs: l.verbs.map(v => clean(v, 80)).filter(Boolean).slice(0, 6) } : {}), checked: new Date().toISOString().slice(0, 10) };
            }
            if (p.remove) { field.entries = field.entries.filter(x => x !== e); await writeField(field); return json(res, 200, { removed: e.id }); }
            if (p.visibility && VIS.has(p.visibility) && p.visibility !== e.visibility) {
              e.visibility = p.visibility;
              const publish = e.visibility === 'public';
              const mediaDir = publish ? PUBLIC_DIR : PRIVATE_DIR;
              if (e.media?.src && /^\/(horizon\/m|__horizon\/private)\//.test(e.media.src)) {
                const oldDir = e.media.src.startsWith('/horizon/') ? PUBLIC_DIR : PRIVATE_DIR;
                if (oldDir !== mediaDir) {
                  await mkdir(mediaDir, { recursive: true });
                  for (const key of ['src', 'thumb']) {
                    const name = basename(e.media[key]);
                    await copyFile(join(oldDir, name), join(mediaDir, name));
                    e.media[key] = (publish ? '/horizon/m/' : '/__horizon/private/') + name;
                  }
                }
              }
              for (const key of ['video', 'audio', 'preview']) if (e[key] && /^\/(horizon\/v|__horizon\/privatev)\//.test(e[key])) {
                const name = basename(e[key]);
                const oldDir = resolve(root, e[key].startsWith('/horizon/') ? 'public/horizon/v' : '.horizon-private/v');
                const nextDir = resolve(root, publish ? 'public/horizon/v' : '.horizon-private/v');
                if (oldDir !== nextDir) {
                  await mkdir(nextDir, { recursive: true });
                  await copyFile(join(oldDir, name), join(nextDir, name));
                  e[key] = (publish ? '/horizon/v/' : '/__horizon/privatev/') + name;
                }
              }
            }
            await writeField(field); return json(res, 200, { entry: e });
          }
          if (route === 'idea') {
            const words = clean(body.words, 300); if (!words) throw new Error('Write the thought first.');
            const idea = { id: uniqueId({ entries: field.ideas }, words.split(' ').slice(0, 5).join(' ')), words, source: 'Horizon Studio, ' + new Date().toISOString().slice(0, 10), status: body.forming ? 'forming' : 'live', visibility: VIS.has(body.visibility) ? body.visibility : 'draft' };
            field.ideas.push(idea); await writeField(field); return json(res, 200, { idea });
          }
          if (route === 'identities') {
            const cur = JSON.parse(await readFile(identitiesFile, 'utf8'));
            cur.places = (body.places || []).slice(0, 30).map(p => ({ id: typeof p.id === 'string' && /^[\w-]+$/.test(p.id) ? p.id : slug(p.platform), platform: clean(p.platform, 40), handle: clean(p.handle, 80), url: /^https:\/\/[^\s]+$/.test(p.url || '') ? p.url : '', carries: clean(p.carries, 200) || '', role: p.role === 'origin' ? 'origin' : 'channel', public: p.public === true }));
            await saveJson(identitiesFile, cur); return json(res, 200, cur);
          }
          return json(res, 404, { error: 'Unknown.' });
        } catch (err) { return json(res, 400, { error: String(err.message || err) }); }
        finally { if (ownsWrite) writing = false; }
      });
    },
  };
}
