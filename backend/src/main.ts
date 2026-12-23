import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.enableCors({ origin: ['http://127.0.0.1:3001', 'http://localhost:3001'] });

  await app.listen(3000, process.env.HOST || '127.0.0.1');
}

bootstrap();
