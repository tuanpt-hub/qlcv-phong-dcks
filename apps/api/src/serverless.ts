import 'reflect-metadata';
import express, { Express, Request, Response } from 'express';
import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter';
import { rateLimitMiddleware } from './common/middleware/rate-limit.middleware';

let cachedExpressApp: Express | null = null;
let bootstrapPromise: Promise<Express> | null = null;

function buildCorsOriginChecker() {
  const configured = (process.env.CORS_ORIGIN ?? 'http://localhost:3000')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const allowVercelPreviews = process.env.ALLOW_VERCEL_PREVIEWS === 'true';

  return (
    origin: string | undefined,
    callback: (err: Error | null, allow?: boolean) => void,
  ) => {
    if (!origin) return callback(null, true);
    if (configured.includes('*') || configured.includes(origin)) {
      return callback(null, true);
    }
    // Strictly allow only this project's own Vercel preview deployments
    if (
      allowVercelPreviews &&
      /^https:\/\/qlcv-phong-dcks(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(origin)
    ) {
      return callback(null, true);
    }
    return callback(new Error(`CORS blocked origin: ${origin}`), false);
  };
}

async function bootstrapServerless(): Promise<Express> {
  if (cachedExpressApp) return cachedExpressApp;
  if (bootstrapPromise) return bootstrapPromise;

  bootstrapPromise = (async () => {
    const server = express();
    server.set('trust proxy', 1);
    server.use(
      helmet({
        crossOriginResourcePolicy: { policy: 'cross-origin' },
      }),
    );
    server.use(express.json({ limit: '2mb' }));
    server.use(express.urlencoded({ extended: true, limit: '2mb' }));
    server.use(rateLimitMiddleware);

    server.get('/', (_req: Request, res: Response) => {
      res.json({
        service: 'qlcv-phong-dcks-api',
        status: 'ok',
        health: '/api/health',
      });
    });

    const app = await NestFactory.create(AppModule, new ExpressAdapter(server), {
      logger: ['error', 'warn'],
    });

    app.useGlobalFilters(new PrismaExceptionFilter());
    app.setGlobalPrefix('api');
    app.enableCors({
      origin: buildCorsOriginChecker(),
      credentials: true,
    });

    // Skip expensive Swagger scanning on production cold starts unless explicitly enabled
    if (process.env.NODE_ENV !== 'production' || process.env.ENABLE_SWAGGER === 'true') {
      const swaggerConfig = new DocumentBuilder()
        .setTitle('QLCV Phòng Địa chất và Khoáng sản – API')
        .setDescription('Production Serverless API (NestJS + Prisma + Supabase PostgreSQL)')
        .setVersion('2.0.0')
        .addBearerAuth()
        .build();

      const doc = SwaggerModule.createDocument(app, swaggerConfig);
      SwaggerModule.setup('api/docs', app, doc);
    }

    await app.init();
    cachedExpressApp = server;
    return server;
  })();

  return bootstrapPromise;
}

export default async function handler(req: Request, res: Response) {
  const app = await bootstrapServerless();
  return app(req, res);
}
