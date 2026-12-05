import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { Buffer } from 'node:buffer';
import { setTimeout as delay } from 'node:timers/promises';
import { encode, decode } from 'fast-png';
import jpeg from 'jpeg-js';
import { nodeToolCommand, stopProcessTree } from './process-tools.mjs';

// Only synthetic images. Dedicated ephemeral Worker config: no DB, bucket or cloud login.
const temporary = await mkdtemp(path.join(tmpdir(), 'cascade-photo-worker-'));
const config = path.join(temporary, 'wrangler.json');
await writeFile(
  config,
  JSON.stringify({
    name: 'cascade-photo-test',
    main: fileURLToPath(new URL('../test/fixtures/photo-worker.ts', import.meta.url)),
    compatibility_date: '2026-10-23',
    compatibility_flags: ['nodejs_compat'],
    queues: {
      producers: [{ queue: 'photo-test-email', binding: 'REPORT_EMAIL_QUEUE' }],
      consumers: [{ queue: 'photo-test-email', max_batch_size: 1, max_batch_timeout: 0 }],
    },
  }),
);
const base = 'http://127.0.0.1:18789';
const command = nodeToolCommand('wrangler', [
  'dev',
  '--local',
  '--config',
  config,
  '--ip',
  '127.0.0.1',
  '--port',
  '18789',
  '--persist-to',
  path.join(temporary, 'state'),
]);
const child = spawn(command.file, command.args, {
  stdio: ['ignore', 'pipe', 'pipe'],
  detached: process.platform !== 'win32',
  env: {
    ...process.env,
    WRANGLER_SEND_METRICS: 'false',
    CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: 'false',
  },
});
child.stdout.resume();
child.stderr.resume();
let failed = false;
child.on('error', () => {
  failed = true;
});
try {
  let started = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (failed || child.exitCode !== null) break;
    try {
      const response = await fetch(base, { signal: AbortSignal.timeout(500) });
      if ((await response.text()) === 'photo-test') {
        started = true;
        break;
      }
    } catch {
      /* Wait for local runtime. */
    }
    await delay(300);
  }
  assert.ok(started, 'Photo test Worker did not start; keep port 18789 free');
  const pixels = Uint8Array.from([255, 0, 0, 255, 0, 255, 0, 128]);
  const png = encode({
    width: 2,
    height: 1,
    data: pixels,
    channels: 4,
    text: { GPS: 'synthetic-private-marker' },
  });
  const jpg = jpeg.encode(
    { width: 2, height: 1, data: pixels, comments: ['synthetic-private-marker'] },
    90,
  ).data;
  for (const adapter of ['memory', 's3'])
    for (const [body, type] of [
      [png, 'image/png'],
      [jpg, 'image/jpeg'],
    ]) {
      const response = await fetch(base, {
        method: 'POST',
        headers: { 'x-photo-store': adapter },
        body,
        signal: AbortSignal.timeout(15000),
      });
      assert.equal(response.status, 200, JSON.stringify(await response.clone().json()));
      const result = await response.json();
      assert.equal(result.contentType, type);
      assert.equal(result.width, 2);
      assert.equal(result.height, 1);
      assert.equal(result.isolated, true);
      assert.equal(result.cleaned, true);
      assert.equal(result.signedExpiry, adapter === 's3' ? '60' : null);
      const bytes = Buffer.from(result.bytes, 'base64');
      assert.equal(bytes.includes(Buffer.from('synthetic-private-marker')), false);
      if (type === 'image/png')
        assert.deepEqual(Array.from(decode(bytes).data), Array.from(pixels));
      else assert.equal(jpeg.decode(bytes).width, 2);
    }
  const invalid = await fetch(base, { method: 'POST', body: '<svg>spoof</svg>' });
  assert.equal(invalid.status, 415);
  assert.deepEqual(await invalid.json(), { error: 'UNSUPPORTED_PHOTO' });
  const emailStatus = async () => {
    const response = await fetch(`${base}/email-result`, { signal: AbortSignal.timeout(2000) });
    return response.json();
  };
  assert.deepEqual(await emailStatus(), { emailResult: 'pending', emailInvocations: 0 });
  const email = await fetch(`${base}/email`, { signal: AbortSignal.timeout(5000) });
  assert.equal(await email.text(), 'accepted');
  const deadline = Date.now() + 10_000;
  let status = await emailStatus();
  while (status.emailResult === 'pending' && Date.now() < deadline) {
    await delay(100);
    status = await emailStatus();
  }
  assert.deepEqual(status, { emailResult: 'delivered', emailInvocations: 2 });
  console.log(
    'Worker photo processing, AWS signing and maximum-size inline email through Queues passed.',
  );
} finally {
  if (child.exitCode === null && child.signalCode === null) {
    const exited = once(child, 'exit');
    stopProcessTree(child, true);
    await Promise.race([exited, delay(5000)]);
  }
  await rm(temporary, { recursive: true, force: true });
}
