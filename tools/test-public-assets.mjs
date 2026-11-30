import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import ffmpegPath from 'ffmpeg-static';
import { cleanAsset } from './public-assets.mjs';

const run = promisify(execFile);

test('motion sanitization uses bundled FFmpeg without PATH and removes metadata', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'icy-sanitize-test-'));
  const originalPath = process.env.PATH;
  try {
    process.env.PATH = '';
    for (const ext of ['mp4', 'webm', 'm4a']) {
      const input = join(dir, 'input.' + ext);
      const output = join(dir, 'output.' + ext);
      const video = ext === 'm4a' ? [] : ['-f', 'lavfi', '-i', 'color=c=blue:s=64x64:r=10'];
      const codec = ext === 'webm' ? ['-c:v', 'libvpx-vp9', '-c:a', 'libopus']
        : ext === 'mp4' ? ['-c:v', 'libx264', '-c:a', 'aac'] : ['-c:a', 'aac'];
      await run(ffmpegPath, ['-nostdin', '-hide_banner', '-loglevel', 'error', ...video,
        '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', '0.2',
        ...codec, '-metadata', 'title=ICY_PRIVATE_METADATA_SENTINEL',
        '-metadata', 'comment=ICY_PRIVATE_METADATA_SENTINEL', input]);
      assert.ok((await readFile(input)).includes(Buffer.from('ICY_PRIVATE_METADATA_SENTINEL')));
      await cleanAsset(input, output);
      const bytes = await readFile(output);
      assert.ok(bytes.length > 0);
      assert.equal(bytes.includes(Buffer.from('ICY_PRIVATE_METADATA_SENTINEL')), false, ext);
      await run(ffmpegPath, ['-nostdin', '-v', 'error', '-i', output, '-f', 'null', '-']);
    }
    const broken = join(dir, 'broken.mp4');
    await writeFile(broken, 'not valid media');
    await assert.rejects(cleanAsset(broken, join(dir, 'unsafe.mp4')));
  } finally {
    if (originalPath === undefined) delete process.env.PATH;
    else process.env.PATH = originalPath;
    await rm(dir, { recursive: true, force: true });
  }
});