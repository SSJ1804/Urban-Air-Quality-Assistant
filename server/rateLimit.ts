import type { Request, Response, NextFunction } from 'express';

interface RateBucket {
  timestamps: number[];
}

export interface RateCheckResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

/**
 * In-memory sliding-window per-IP rate limiter with bounded bucket storage
 * and standard X-RateLimit-* response headers.
 */
export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message?: string;
}) {
  const buckets = new Map<string, RateBucket>();
  const {
    windowMs,
    maxRequests,
    message = 'Too many requests. Please wait a moment and try again.',
  } = options;

  function pruneStaleBuckets(now: number): void {
    const cutoff = now - windowMs;
    for (const [key, bucket] of buckets.entries()) {
      if (bucket.timestamps.length === 0 || bucket.timestamps[bucket.timestamps.length - 1] <= cutoff) {
        buckets.delete(key);
      }
    }
  }

  function checkAndRecord(key: string, now = Date.now()): RateCheckResult {
    const cutoff = now - windowMs;
    const bucket = buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

    if (bucket.timestamps.length >= maxRequests) {
      const oldest = bucket.timestamps[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      buckets.set(key, bucket);
      return { allowed: false, remaining: 0, retryAfterSec };
    }

    bucket.timestamps.push(now);
    buckets.set(key, bucket);

    if (buckets.size > 2000) {
      pruneStaleBuckets(now);
      if (buckets.size > 2000) {
        const firstKey = buckets.keys().next().value;
        if (firstKey !== undefined) {
          buckets.delete(firstKey);
        }
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - bucket.timestamps.length),
      retryAfterSec: 0,
    };
  }

  const middleware = (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const result = checkAndRecord(ip);
    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));

    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSec));
      res.status(429).json({
        error: message,
        retryAfterSec: result.retryAfterSec,
      });
      return;
    }
    next();
  };

  return { middleware, checkAndRecord, pruneStaleBuckets };
}
