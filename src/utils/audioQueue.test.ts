import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  ConcurrencyLimiter,
  createRateLimiter,
  pruneDiskCache,
} from '../../server/audioQueue.ts';

test('ConcurrencyLimiter enforces maxConcurrent and FIFO order', async () => {
  const limiter = new ConcurrencyLimiter(2);
  const events: string[] = [];

  const r1 = await limiter.acquire();
  const r2 = await limiter.acquire();
  assert.equal(limiter.getActiveCount(), 2);

  const p3 = limiter.acquire().then((rel) => {
    events.push('p3');
    return rel;
  });
  const p4 = limiter.acquire().then((rel) => {
    events.push('p4');
    return rel;
  });
  assert.equal(limiter.getQueueLength(), 2);

  r1.release();
  r1.release(); // Double release must be idempotent
  const r3 = await p3;
  assert.deepEqual(events, ['p3']);
  assert.equal(limiter.getActiveCount(), 2);

  r2.release();
  const r4 = await p4;
  assert.deepEqual(events, ['p3', 'p4']);
  r3.release();
  r4.release();
  assert.equal(limiter.getActiveCount(), 0);
});

test('ConcurrencyLimiter drops aborted queued waiter immediately', async () => {
  const limiter = new ConcurrencyLimiter(1);
  const r1 = await limiter.acquire();

  const ac = new AbortController();
  const waiter = limiter.acquire(ac.signal);
  assert.equal(limiter.getQueueLength(), 1);

  ac.abort();
  await assert.rejects(() => waiter, { name: 'AbortError' });
  assert.equal(limiter.getQueueLength(), 0);

  r1.release();
  assert.equal(limiter.getActiveCount(), 0);
});

test('pruneDiskCache evicts oldest WAV files until under byte and file limits', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'folio-prune-test-'));
  try {
    const mkFile = (name: string, bytes: number, ageSec: number) => {
      const full = path.join(tmpDir, name);
      fs.writeFileSync(full, Buffer.alloc(bytes, 1));
      const t = new Date(Date.now() - ageSec * 1000);
      fs.utimesSync(full, t, t);
    };

    mkFile('oldest.wav', 100, 300);
    mkFile('middle.wav', 100, 200);
    mkFile('newest.wav', 100, 100);
    mkFile('ignore.txt', 500, 400);

    const res = pruneDiskCache(tmpDir, 220, 10);
    assert.equal(res.removedFiles, 1);
    assert.equal(res.remainingFiles, 2);
    assert.equal(fs.existsSync(path.join(tmpDir, 'oldest.wav')), false);
    assert.equal(fs.existsSync(path.join(tmpDir, 'middle.wav')), true);
    assert.equal(fs.existsSync(path.join(tmpDir, 'newest.wav')), true);
    assert.equal(fs.existsSync(path.join(tmpDir, 'ignore.txt')), true);

    const res2 = pruneDiskCache(tmpDir, 1000, 1);
    assert.equal(res2.removedFiles, 1);
    assert.equal(res2.remainingFiles, 1);
    assert.equal(fs.existsSync(path.join(tmpDir, 'middle.wav')), false);
    assert.equal(fs.existsSync(path.join(tmpDir, 'newest.wav')), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('createRateLimiter allows within window, blocks excess, and resets after window', () => {
  let now = 1000;
  const limiter = createRateLimiter({
    windowMs: 10000,
    maxRequests: 2,
    now: () => now,
  });

  assert.equal(limiter.check('ip-1').allowed, true);
  assert.equal(limiter.check('ip-1').allowed, true);
  const blocked = limiter.check('ip-1');
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSeconds, 10);

  // Different key unaffected
  assert.equal(limiter.check('ip-2').allowed, true);

  // After window expires, resets cleanly
  now += 10001;
  assert.equal(limiter.check('ip-1').allowed, true);
});
