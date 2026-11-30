// Horizon derivatives: web-sized, metadata-stripped copies + "contact" colour grids.
// Originals are only read, never written. Public entries -> public/horizon/m ; draft/private -> .horizon-private/m
// (served only by the local author middleware, never built into the site).
// Usage: node tools/horizon-derive.mjs [--force]
import sharp from 'sharp';
import { readFile, writeFile, mkdir, stat, rename, access } from 'node:fs/promises';
import { resolve, isAbsolute, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const fieldFile = resolve(root, 'src/data/horizon/field.json');
export const PUBLIC_DIR = resolve(root, 'public/horizon/m');
export const PRIVATE_DIR = resolve(root, '.horizon-private/m');
const LARGE = 1600, SMALL = 560, CELLS = 48;

export function resolveSource(source) {
  if (!source) return null;
  if (/^[A-Za-z]:[\\/]/.test(source)) return source;
  if (isAbsolute(source) && !/^\/(media|horizon|intro|atlas-previews)\//.test(source)) return source;
  return resolve(root, 'public', source.replace(/^\//, ''));
}

// EXIF DateTimeOriginal (or DateTime) as local wall-clock; no GPS is read or kept.
function captureTime(exif) {
  if (!exif) return null;
  const m = exif.toString('latin1').match(/(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/g);
  if (!m) return null;
  const s = m[m.length > 1 ? 1 : 0]; // DateTimeOriginal usually follows IFD0 DateTime
  const [, y, mo, d, h, mi] = s.match(/(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)/);
  return { iso: `${y}-${mo}-${d}T${h}:${mi}`, hour: +h + +mi / 60 };
}

async function exists(p) { try { await access(p); return true; } catch { return false; } }

export async function deriveEntry(entry, { force = false } = {}) {
  const src = resolveSource(entry.source);
  if (!src || entry.kind === 'room' || entry.kind === 'instrument' && !entry.source) return entry;
  let st; try { st = await stat(src); } catch (err) { if (entry.media) return entry; throw err; } // original moved/offline: keep existing derivatives
  const isPublic = entry.visibility === 'public';
  const dir = isPublic ? PUBLIC_DIR : PRIVATE_DIR;
  await mkdir(dir, { recursive: true });
  const large = resolve(dir, `${entry.id}.webp`), small = resolve(dir, `${entry.id}-s.webp`);
  const stamp = `${st.size}:${Math.round(st.mtimeMs)}`;
  if (!force && entry.media?.stamp === stamp && await exists(large) && await exists(small)) return entry;

  const img = sharp(src, { limitInputPixels: 100_000_000 }).rotate();          // honour orientation, then drop metadata
  const meta = await sharp(src).metadata();
  const buf = await img.toBuffer();
  const base = sharp(buf);
  const { width, height } = await base.metadata();
  await sharp(buf).resize({ width: LARGE, height: LARGE, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toFile(large);
  await sharp(buf).resize({ width: SMALL, height: SMALL, fit: 'inside', withoutEnlargement: true }).webp({ quality: 74 }).toFile(small);
  const aspect = width / height;
  const cols = Math.max(3, Math.round(Math.sqrt(CELLS * aspect))), rows = Math.max(3, Math.round(CELLS / cols));
  const raw = await sharp(buf).resize(cols, rows, { fit: 'fill' }).removeAlpha().raw().toBuffer();
  const contact = [];
  for (let i = 0; i < raw.length; i += 3) contact.push(((raw[i] << 16) | (raw[i + 1] << 8) | raw[i + 2]).toString(16).padStart(6, '0'));
  const urlBase = isPublic ? '/horizon/m' : '/__horizon/private';
  entry.media = { src: `${urlBase}/${entry.id}.webp`, thumb: `${urlBase}/${entry.id}-s.webp`, w: width, h: height, cols, rows, contact: contact.join(''), stamp };
  const t = captureTime(meta.exif);
  if (t && (!entry.hourSource || entry.hourSource === 'exif')) { entry.captured = t.iso; entry.hour = Math.round(t.hour * 100) / 100; entry.hourSource = 'exif'; }
  return entry;
}

export async function readField() { return JSON.parse(await readFile(fieldFile, 'utf8')); }
export async function writeField(field) {
  const tmp = fieldFile + '.tmp';
  await writeFile(tmp, JSON.stringify(field, null, 2) + '\n');
  await rename(tmp, fieldFile);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const force = process.argv.includes('--force');
  const field = await readField();
  for (const e of field.entries) {
    try { await deriveEntry(e, { force }); console.log('ok  ', e.id, e.hour ?? '', e.hourSource ?? ''); }
    catch (err) { console.log('FAIL', e.id, err.message); }
  }
  await writeField(field);
}
