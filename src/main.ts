import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  // This bot has no HTTP surface -- it's a background worker driven by the
  // Discord gateway -- so we use an application context rather than an
  // HTTP server.
  await NestFactory.createApplicationContext(AppModule);
  logger.log('TeamStarMagic join-ID bot is running.');
}

bootstrap().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Fatal error during bootstrap:', err);
  process.exit(1);
});
