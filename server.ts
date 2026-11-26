import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import { TtlCache } from './server/cache.ts';
import { createRateLimiter } from './server/rateLimit.ts';
import {
  chatRequestSchema,
  cityQuerySchema,
  planRequestSchema,
  smogBriefRequestSchema,
} from './server/validation.ts';
import { fetchLiveAirQuality } from './server/airQuality.ts';
import {
  generatePersonalizedPlan,
  generateSmogBrief,
  sendAssistantMessage,
} from './server/gemini.ts';
import type {
  ActionPlanResponse,
  AirQualitySnapshot,
  SmogBriefResponse,
} from './src/shared/types.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const airQualityCache = new TtlCache<AirQualitySnapshot>(120, 10 * 60 * 1000);
const planCache = new TtlCache<ActionPlanResponse>(80, 15 * 60 * 1000);
const briefCache = new TtlCache<SmogBriefResponse>(80, 15 * 60 * 1000);

function hashKey(input: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(input)).digest('hex').slice(0, 24);
}

function getSafeErrorMessage(error: unknown, fallback: string): { status: number; message: string } {
  if (error instanceof Error) {
    const statusCode = (error as Error & { statusCode?: number }).statusCode;
    const msg = error.message;

    if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
      return {
        status: 403,
        message: 'Gemini API authentication failed. Verify GEMINI_API_KEY in Settings > Secrets.',
      };
    }
    if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
      return {
        status: 429,
        message: 'AI request rate limit reached. Please wait a few seconds and try again.',
      };
    }
    if (statusCode && statusCode >= 400 && statusCode < 600) {
      return { status: statusCode, message: msg };
    }
    if (msg.startsWith('Could not find a matching city')) {
      return { status: 404, message: msg };
    }
    return { status: 502, message: msg.length <= 240 ? msg : fallback };
  }
  return { status: 500, message: fallback };
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers (omitting X-Frame-Options so AI Studio preview iframe works seamlessly)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Download-Options', 'noopen');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    if (isProduction) {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self';"
      );
    }
    next();
  });

  // Require application/json on mutating /api/* POST requests to block form-based CSRF payloads
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'POST' && !req.is('application/json')) {
      res.status(415).json({
        error: 'Content-Type must be application/json.',
      });
      return;
    }
    next();
  });

  app.use(express.json({ limit: '64kb' }));

  const generalApiLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 60,
    message: 'Too many API requests from your connection. Please retry shortly.',
  });

  const aiLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 24,
    message: 'AI generation rate limit reached. Please wait a moment before generating again.',
  });

  app.use('/api', generalApiLimiter.middleware);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/air-quality', async (req: Request, res: Response) => {
    const parsed = cityQuerySchema.safeParse({ city: req.query.city });
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid city parameter.',
      });
      return;
    }

    const normalizedCity = parsed.data.city.toLowerCase();

    try {
      const { value: snapshot, cached } = await airQualityCache.getOrLoad(normalizedCity, () =>
        fetchLiveAirQuality(parsed.data.city)
      );
      res.setHeader('X-Cache', cached ? 'HIT' : 'MISS');
      res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=60');
      res.json(snapshot);
    } catch (error) {
      const safeErr = getSafeErrorMessage(
        error,
        'Unable to retrieve live air quality data right now.'
      );
      res.status(safeErr.status).json({ error: safeErr.message });
    }
  });

  app.post('/api/plan', aiLimiter.middleware, async (req: Request, res: Response) => {
    const parsed = planRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid household profile payload.',
      });
      return;
    }

    const { profile, airQuality, forceRefresh } = parsed.data;
    const cacheKey = hashKey({
      profile: {
        ...profile,
        city: profile.city.toLowerCase(),
        sensitivities: [...profile.sensitivities].sort(),
      },
      aqiBand: airQuality ? Math.round(airQuality.usAqi / 25) : null,
    });

    try {
      const { value: plan, cached } = await planCache.getOrLoad(
        cacheKey,
        () => generatePersonalizedPlan(profile, airQuality),
        { forceRefresh }
      );
      res.setHeader('X-Cache', cached ? 'HIT' : 'MISS');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.json({ ...plan, cached });
    } catch (error) {
      const safeErr = getSafeErrorMessage(
        error,
        'Could not generate your personalized winter smog plan. Please try again.'
      );
      res.status(safeErr.status).json({ error: safeErr.message });
    }
  });

  app.post('/api/smog-brief', aiLimiter.middleware, async (req: Request, res: Response) => {
    const parsed = smogBriefRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid smog brief request.',
      });
      return;
    }

    const { city, sensitivities, airQuality, forceRefresh } = parsed.data;
    const cacheKey = hashKey({
      city: city.toLowerCase(),
      sensitivities: [...sensitivities].sort(),
    });

    try {
      const { value: brief, cached } = await briefCache.getOrLoad(
        cacheKey,
        () => generateSmogBrief(city, sensitivities, airQuality),
        { forceRefresh }
      );
      res.setHeader('X-Cache', cached ? 'HIT' : 'MISS');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.json({ ...brief, cached });
    } catch (error) {
      const safeErr = getSafeErrorMessage(
        error,
        'Could not load the web-grounded smog advisory right now.'
      );
      res.status(safeErr.status).json({ error: safeErr.message });
    }
  });

  app.post('/api/chat', aiLimiter.middleware, async (req: Request, res: Response) => {
    const parsed = chatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid chat request.',
      });
      return;
    }

    try {
      const { profile, airQuality, history, message, responseStyle } = parsed.data;
      const result = await sendAssistantMessage(
        profile,
        airQuality,
        history,
        message,
        responseStyle
      );
      res.setHeader('Cache-Control', 'no-store');
      res.json(result);
    } catch (error) {
      const safeErr = getSafeErrorMessage(
        error,
        'The assistant could not complete your request right now.'
      );
      res.status(safeErr.status).json({ error: safeErr.message });
    }
  });

  // Return JSON 404 for unknown API paths
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Handle malformed JSON bodies and unexpected errors without leaking stack traces
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    const status =
      typeof err === 'object' &&
      err !== null &&
      'status' in err &&
      typeof (err as { status?: unknown }).status === 'number'
        ? (err as { status: number }).status
        : 500;
    if (status === 413) {
      res.status(413).json({ error: 'Request payload exceeds the 64 KB size limit.' });
      return;
    }
    res.status(status >= 400 && status < 600 ? status : 500).json({
      error: 'An unexpected server error occurred.',
    });
  });

  return app;
}

async function startServer() {
  const app = createApp();

  if (isProduction) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { maxAge: '1h', index: false }));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.use('*', async (req: Request, res: Response, next: NextFunction) => {
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        next(err);
      }
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`ClearWinter server running on http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

// Only bind port when run directly (allows importing createApp in tests cleanly)
const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectRun) {
  startServer().catch((err) => {
    console.error('Failed to start ClearWinter server:', err);
    process.exit(1);
  });
}
