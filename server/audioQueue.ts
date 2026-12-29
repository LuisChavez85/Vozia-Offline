import fs from 'node:fs';
import path from 'node:path';

export interface LimiterRelease {
  release: () => void;
}

/**
 * Bounded FIFO concurrency limiter with AbortSignal support.
 * Ensures at most `maxConcurrent` CPU-heavy Piper jobs run simultaneously,
 * and drops queued waiters immediately if their HTTP client disconnects.
 */
export class ConcurrencyLimiter {
  private readonly maxConcurrent: number;
  private active = 0;
  private readonly queue: Array<{
    grant: () => void;
    abort: (reason: Error) => void;
    signal?: AbortSignal;
    onAbort?: () => void;
  }> = [];

  constructor(maxConcurrent: number) {
    this.maxConcurrent = Math.max(1, Math.floor(maxConcurrent));
  }

  getActiveCount(): number {
    return this.active;
  }

  getQueueLength(): number {
    return this.queue.length;
  }

  acquire(signal?: AbortSignal): Promise<LimiterRelease> {
    if (signal?.aborted) {
      return Promise.reject(createAbortError());
    }

    if (this.active < this.maxConcurrent) {
      this.active += 1;
      return Promise.resolve({ release: this.createRelease() });
    }

    return new Promise<LimiterRelease>((resolve, reject) => {
      const entry: {
        grant: () => void;
        abort: (reason: Error) => void;
        signal?: AbortSignal;
        onAbort?: () => void;
      } = {
        signal,
        grant: () => {
          if (entry.signal && entry.onAbort) {
            entry.signal.removeEventListener('abort', entry.onAbort);
          }
          this.active += 1;
          resolve({ release: this.createRelease() });
        },
        abort: (err: Error) => {
          if (entry.signal && entry.onAbort) {
            entry.signal.removeEventListener('abort', entry.onAbort);
          }
          reject(err);
        },
      };

      if (signal) {
        entry.onAbort = () => {
          const idx = this.queue.indexOf(entry);
          if (idx !== -1) {
            this.queue.splice(idx, 1);
            entry.abort(createAbortError());
          }
        };
        signal.addEventListener('abort', entry.onAbort, { once: true });
      }

      this.queue.push(entry);
    });
  }

  private createRelease(): () => void {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.active = Math.max(0, this.active - 1);
      while (this.queue.length > 0 && this.active < this.maxConcurrent) {
        const next = this.queue.shift();
        if (!next) break;
        if (next.signal?.aborted) {
          next.abort(createAbortError());
          continue;
        }
        next.grant();
        break;
      }
    };
  }
}

export function createAbortError(message = 'Síntesis cancelada por el cliente.'): Error {
  const err = new Error(message);
  err.name = 'AbortError';
  return err;
}

export interface PruneResult {
  removedFiles: number;
  removedBytes: number;
  remainingFiles: number;
  remainingBytes: number;
}

/**
 * Enforces an LRU-style cap (by mtimeMs) on a disk cache directory of `.wav` files.
 */
export function pruneDiskCache(
  dir: string,
  maxBytes: number,
  maxFiles: number
): PruneResult {
  let entries: Array<{ fullPath: string; size: number; mtimeMs: number }> = [];
  try {
    const names = fs.readdirSync(dir);
    for (const name of names) {
      if (!name.endsWith('.wav')) continue;
      const fullPath = path.join(dir, name);
      try {
        const stat = fs.statSync(fullPath);
        if (!stat.isFile()) continue;
        entries.push({ fullPath, size: stat.size, mtimeMs: stat.mtimeMs });
      } catch {
        // File vanished concurrently
      }
    }
  } catch {
    return { removedFiles: 0, removedBytes: 0, remainingFiles: 0, remainingBytes: 0 };
  }

  let totalBytes = entries.reduce((sum, e) => sum + e.size, 0);
  if (totalBytes <= maxBytes && entries.length <= maxFiles) {
    return {
      removedFiles: 0,
      removedBytes: 0,
      remainingFiles: entries.length,
      remainingBytes: totalBytes,
    };
  }

  // Sort oldest first so we evict least-recently-used entries
  entries.sort((a, b) => a.mtimeMs - b.mtimeMs);

  let removedFiles = 0;
  let removedBytes = 0;
  let remainingFiles = entries.length;

  for (const item of entries) {
    if (totalBytes <= maxBytes && remainingFiles <= maxFiles) break;
    try {
      fs.rmSync(item.fullPath, { force: true });
      totalBytes -= item.size;
      removedBytes += item.size;
      remainingFiles -= 1;
      removedFiles += 1;
    } catch {
      // Ignore concurrent deletion errors
    }
  }

  return {
    removedFiles,
    removedBytes,
    remainingFiles,
    remainingBytes: Math.max(0, totalBytes),
  };
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

/**
 * Lightweight per-key fixed-window rate limiter to protect CPU-bound TTS endpoints.
 */
export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  now?: () => number;
}) {
  const nowFn = options.now ?? (() => Date.now());
  const buckets = new Map<string, { count: number; resetAt: number }>();

  function sweepExpired(current: number) {
    if (buckets.size < 500) return;
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= current) {
        buckets.delete(key);
      }
    }
  }

  return {
    check(key: string): RateLimitResult {
      const current = nowFn();
      sweepExpired(current);
      const existing = buckets.get(key);
      if (!existing || existing.resetAt <= current) {
        buckets.set(key, { count: 1, resetAt: current + options.windowMs });
        return {
          allowed: true,
          retryAfterSeconds: 0,
          remaining: Math.max(0, options.maxRequests - 1),
        };
      }
      if (existing.count >= options.maxRequests) {
        const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - current) / 1000));
        return {
          allowed: false,
          retryAfterSeconds,
          remaining: 0,
        };
      }
      existing.count += 1;
      return {
        allowed: true,
        retryAfterSeconds: 0,
        remaining: Math.max(0, options.maxRequests - existing.count),
      };
    },
  };
}
