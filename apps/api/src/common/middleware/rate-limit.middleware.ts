import { NextFunction, Request, Response } from 'express';

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
let lastPruneAt = Date.now();

function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function checkBucket(key: string, maxRequests: number, windowMs: number): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  if (now - lastPruneAt > 60_000) {
    lastPruneAt = now;
    for (const [k, b] of buckets.entries()) {
      if (b.resetAt <= now) buckets.delete(k);
    }
  }

  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }

  existing.count += 1;
  if (existing.count > maxRequests) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return { allowed: false, retryAfterSec };
  }
  return { allowed: true, retryAfterSec: 0 };
}

/**
 * Lightweight per-IP sliding-window rate limiter protecting auth endpoints
 * from brute-force / lockout DoS and bounding overall API abuse.
 */
export function rateLimitMiddleware(req: Request, res: Response, next: NextFunction) {
  if (process.env.NODE_ENV === 'test' || process.env.DISABLE_RATE_LIMIT === 'true') {
    return next();
  }

  const ip = getClientIp(req);
  const path = req.path || req.originalUrl || '';

  let scope = 'global';
  let limit = 300;
  let windowMs = 60_000;

  if (req.method === 'POST' && path.endsWith('/auth/login')) {
    scope = 'auth_login';
    limit = 20;
    windowMs = 60_000;
  } else if (req.method === 'POST' && path.endsWith('/auth/request-reset')) {
    scope = 'auth_reset';
    limit = 5;
    windowMs = 15 * 60_000;
  } else if (req.method === 'POST' && (path.endsWith('/eoffice/parse') || path.endsWith('/mines/import-xlsx'))) {
    scope = 'file_upload';
    limit = 15;
    windowMs = 60_000;
  }

  const result = checkBucket(`${scope}:${ip}`, limit, windowMs);
  if (!result.allowed) {
    res.setHeader('Retry-After', String(result.retryAfterSec));
    return res.status(429).json({
      statusCode: 429,
      error: 'Too Many Requests',
      message: `Quá nhiều yêu cầu từ địa chỉ của bạn. Vui lòng thử lại sau ${result.retryAfterSec} giây.`,
    });
  }

  return next();
}
