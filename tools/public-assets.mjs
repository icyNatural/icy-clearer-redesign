// Astro copies publicDir verbatim. Give it a fresh tree containing only reviewed assets.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { rmSync } from 'node:fs';
import { copyFile, lstat, mkdir, mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import sharp from 'sharp';
import ffmpegPath from 'ffmpeg-static';
import { publicMoments, visibleRoom } from '../src/lib/public-field.mjs';

const run = promisify(execFile);
const sourceRoot = fileURLToPath(new URL('../', import.meta.url));
const images = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
const motion = new Set(['.mp4', '.m4a', '.webm']);
const safePath = /^(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*$/;
const controlled = /^(?:horizon\/m\/[\w-]+\.webp|horizon\/v\/[\w-]+\.(?:mp4|m4a|webm)|media\/moments\/[a-z0-9.-]+\.display\.webp)$/i;
const json = async file => JSON.parse(await readFile(file, 'utf8'));

export async function cleanAsset(input, output) {
  const ext = extname(input).toLowerCase();
  if (images.has(ext)) {
    const meta = await sharp(input, { animated: true, limitInputPixels: 100_000_000 }).metadata();
    // Sharp omits EXIF/XMP/IPTC/comments on output. Already-clean WebP derivatives
    // keep the encoded pixels and their size when there is nothing to strip.
    const bytes = ext === '.webp' && await readFile(input);
    if (bytes && !meta.exif && !meta.xmp && !meta.iptc && !meta.icc && cleanWebp(bytes)) {
      await copyFile(input, output);
      return;
    }
    const image = sharp(input, { animated: ext === '.gif', limitInputPixels: 100_000_000 });
    if (ext !== '.gif') image.rotate();
    if (ext === '.jpg' || ext === '.jpeg') image.jpeg({ quality: 94, mozjpeg: true });
    await image.toFile(output);
    return;
  }
  if (motion.has(ext)) {
    if (!ffmpegPath) throw new Error('FFmpeg is unavailable for this build platform; media sanitization cannot proceed.');
    const common = ['-nostdin', '-hide_banner', '-loglevel', 'error', '-i', input,
      '-map_metadata', '-1', '-map_metadata:s', '-1', '-map_chapters', '-1'];
    const formats = ext === '.m4a'
      ? ['-map', '0:a:0', '-vn', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart']
      : ext === '.webm'
        ? ['-map', '0:V:0', '-map', '0:a:0?', '-c:v', 'libvpx-vp9', '-crf', '26', '-b:v', '0', '-c:a', 'libopus']
        : ['-map', '0:V:0', '-map', '0:a:0?', '-c:v', 'libx264', '-crf', '19', '-preset', 'veryfast',
            '-bsf:v', 'filter_units=remove_types=6', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart'];
    await run(ffmpegPath, [...common, ...formats, output], { timeout: 180_000 });
    return;
  }
  await copyFile(input, output);
}

function cleanWebp(data) {
  if (data.length < 12 || data.toString('ascii', 0, 4) !== 'RIFF' ||
      data.toString('ascii', 8, 12) !== 'WEBP' || data.readUInt32LE(4) + 8 !== data.length) return false;
  const chunks = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF']);
  let offset = 12;
  while (offset + 8 <= data.length) {
    if (!chunks.has(data.toString('ascii', offset, offset + 4))) return false;
    const size = data.readUInt32LE(offset + 4);
    offset += 8 + size + (size % 2);
  }
  return offset === data.length;
}

export async function stagePublicAssets(root = sourceRoot) {
  const publicRoot = await realpath(resolve(root, 'public'));
  const inventory = await json(resolve(root, 'tools/public-assets.json'));
  const selected = new Map(Object.entries(inventory));
  const rooms = ['home', 'natural', 'clear', 'worlds', 'moments'];
  const publicRoomPaths = new Set(), restrictedRoomPaths = new Set();
  for (const room of rooms) {
    const records = await json(resolve(root, 'src/data/media', room + '.json'));
    const visible = new Set(visibleRoom(records, room).filter(item => !item.deleted));
    for (const item of records) {
      const paths = visible.has(item) ? publicRoomPaths : restrictedRoomPaths;
      for (const path of [item.src, item.displaySrc, item.poster, item.metadata?.thumbnail,
        ...(item.previewImages || []).map(image => typeof image === 'string' ? image : image?.src)]) {
        if (typeof path !== 'string' || !path.startsWith('/media/')) continue;
        paths.add(path.slice(1));
        if (room !== 'moments' && visible.has(item) && item.visibility === 'public' &&
            new RegExp('^/media/' + room + '/[a-f0-9]{20}\\.(jpg|jpeg|png|webp|gif|mp4|webm)$').test(path) &&
            !selected.has(path.slice(1))) selected.set(path.slice(1), null);
      }
    }
    if (room === 'moments') {
      for (const item of publicMoments(records)) {
        if (item.displaySrc) selected.set(item.displaySrc.slice(1), null);
      }
    }
  }
  for (const path of restrictedRoomPaths) if (!publicRoomPaths.has(path)) selected.delete(path);

  const field = await json(resolve(root, 'src/data/horizon/field.json'));
  const privatePaths = new Set();
  const pathsOf = entry => [entry.media?.src, entry.media?.thumb, entry.video, entry.audio, entry.preview].filter(Boolean);
  for (const entry of field.entries) {
    if (entry.visibility === 'public') {
      for (const url of pathsOf(entry)) {
        const path = url.startsWith('/') && url.slice(1);
        if (!path || !safePath.test(path) || (!controlled.test(path) && !selected.has(path))) {
          throw new Error('Public Field asset requires a reviewed local derivative: ' + entry.id);
        }
        if (controlled.test(path)) selected.set(path, null);
      }
    } else {
      for (const url of pathsOf(entry)) if (url.startsWith('/')) privatePaths.add(url.slice(1));
    }
  }
  for (const path of privatePaths) if (selected.has(path)) throw new Error('An asset is shared across public and protected Field records: ' + path);

  const stage = await mkdtemp(join(tmpdir(), 'icy-public-'));
  let current;
  try {
    for (const [path, digest] of selected) {
      current = path;
      if (!safePath.test(path)) throw new Error('Invalid approved asset path.');
      const input = join(publicRoot, path);
      const actual = await realpath(input);
      if (relative(publicRoot, actual).split(sep).join('/') !== path || !(await lstat(input)).isFile()) {
        throw new Error('Approved assets must be regular files in public.');
      }
      if (digest && createHash('sha256').update(await readFile(input)).digest('hex') !== digest) {
        throw new Error('Approved asset changed. Review and update its digest before building.');
      }
      const output = join(stage, path);
      await mkdir(dirname(output), { recursive: true });
      await cleanAsset(input, output);
    }
    return stage;
  } catch (error) {
    await rm(stage, { recursive: true, force: true });
    throw new Error('Public asset review failed at ' + current + '. ' + error.message, { cause: error });
  }
}

export function publicAssets(author) {
  let stage;
  return {
    name: 'icy-public-assets',
    hooks: {
      'astro:config:setup': async ({ command, updateConfig, injectRoute }) => {
        if (command === 'dev' && author) {
          injectRoute({ pattern: '/horizon-studio', entrypoint: fileURLToPath(new URL('../src/studio/HorizonStudio.astro', import.meta.url)) });
          return;
        }
        if (command !== 'dev' && command !== 'build') return;
        if (stage) await rm(stage, { recursive: true, force: true });
        stage = await stagePublicAssets();
        process.once('exit', () => { if (stage) rmSync(stage, { recursive: true, force: true }); });
        updateConfig({ publicDir: pathToFileURL(stage + sep) });
      },
      'astro:build:done': async () => {
        if (stage) await rm(stage, { recursive: true, force: true });
        stage = undefined;
      },
    },
  };
}
