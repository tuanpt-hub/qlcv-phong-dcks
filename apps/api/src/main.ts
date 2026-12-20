import 'reflect-metadata';
import express from 'express';
import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter';
import { rateLimitMiddleware } from './common/middleware/rate-limit.middleware';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const httpAdapter = app.getHttpAdapter().getInstance();
  httpAdapter.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(rateLimitMiddleware);
  app.useGlobalFilters(new PrismaExceptionFilter());
  app.setGlobalPrefix('api');

  const corsOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:3000')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
  });

  if (process.env.NODE_ENV !== 'production' || process.env.ENABLE_SWAGGER === 'true') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('QLCV Phòng Địa chất và Khoáng sản – API')
      .setDescription(
        'Backend NestJS + PostgreSQL (PRD v2.0 – Đủ 10/10 Module: M01 Auth/RBAC/Audit, M02 Core Tasks & 2-Level Workflow, M03 Views/Quick Update/Excel, M04 eOffice 4-Step Import, M05 Weekly Schedule, M06 Delegation Điều 5.7, M07 TTHC Engine & Pause Clock, M08 Working Groups, M09 Mines DB & Reports, M10 Notifications & Reminder Scheduler)',
      )
      .setVersion('2.0.0')
      .addBearerAuth()
      .build();

    const doc = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, doc);
  }

  const port = Number(process.env.API_PORT ?? 4000);
  await app.listen(port);
  console.log(`QLCV API running at http://localhost:${port}/api`);
}

bootstrap();
