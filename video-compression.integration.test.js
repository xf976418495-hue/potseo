import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('real FFmpeg API meets target size and returns playable MP4 and WebM', { timeout: 90000 }, async () => {
  const exec = promisify(execFile);
  const bundled = path.resolve('ffmpeg-9.0.1-essentials_build/bin/ffmpeg.exe');
  const ffmpeg = process.env.FFMPEG_PATH || (process.platform === 'win32' ? bundled : 'ffmpeg');
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'video-target-test-'));
  let child;
  try {
    const source = path.join(folder, 'source.mp4');
    await exec(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30', '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', source], { windowsHide: true });
    child = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: '19387', FFMPEG_PATH: ffmpeg }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('server startup timeout')), 10000);
      child.once('error', error => { clearTimeout(timer); reject(error); });
      child.once('exit', code => { clearTimeout(timer); reject(new Error(`server exited: ${code}`)); });
      child.stdout.on('data', data => { if (data.toString().includes('Main Portal running')) { clearTimeout(timer); resolve(); } });
    });
    for (const [format, asyncMode] of [['mp4', false], ['mp4', true], ['webm', true]]) {
      let response = await fetch(`http://127.0.0.1:19387/api/media/compress-video?format=${format}&targetMB=0.1&speed=veryfast&async=${asyncMode ? '1' : '0'}`, { method: 'POST', body: await fs.readFile(source) });
      if (asyncMode) {
        assert.equal(response.status, 202);
        const { jobId } = await response.json();
        let status;
        for (let attempt = 0; attempt < 200; attempt++) {
          const poll = await fetch(`http://127.0.0.1:19387/api/media/compression-jobs/${jobId}`);
          assert.match(poll.headers.get('cache-control'), /no-store/);
          status = await poll.json();
          if (status.status !== 'processing') break;
          await new Promise(resolve => setTimeout(resolve, 50));
        }
        assert.equal(status.status, 'done', status.error);
        response = await fetch(`http://127.0.0.1:19387/api/media/compression-jobs/${jobId}/result`);
      }
      assert.equal(response.status, 200, response.status === 200 ? '' : await response.text());
      const result = Buffer.from(await response.arrayBuffer());
      assert.ok(result.length <= 100000, `${format}: ${result.length} exceeds target`);
      const output = path.join(folder, `result.${format}`);
      await fs.writeFile(output, result);
      await exec(ffmpeg, ['-v', 'error', '-i', output, '-f', 'null', '-'], { windowsHide: true });
      console.log(`${format}: ${result.length} bytes, decoded successfully`);
    }
    const invalid = await fetch('http://127.0.0.1:19387/api/media/compress-video?async=1&targetMB=1', { method: 'POST', body: 'invalid video' });
    assert.equal(invalid.status, 202);
    const { jobId: failedId } = await invalid.json();
    let failed;
    for (let attempt = 0; attempt < 100; attempt++) {
      failed = await (await fetch(`http://127.0.0.1:19387/api/media/compression-jobs/${failedId}`)).json();
      if (failed.status !== 'processing') break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.equal(failed.status, 'failed');
    assert.match(failed.error, /FFmpeg/);
    assert.equal((await fetch('http://127.0.0.1:19387/api/media/compression-jobs/00000000-0000-0000-0000-000000000000')).status, 404);
  } finally {
    if (child && child.exitCode === null) {
      const stopped = new Promise(resolve => child.once('exit', resolve));
      child.kill();
      await stopped;
    }
    await fs.rm(folder, { recursive: true, force: true });
  }
});
