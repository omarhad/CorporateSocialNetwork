import { NestFactory } from '@nestjs/core';
import { applyHttpSecurity, trustedProxyAddresses } from './media/http-security';

async function bootstrap() {
  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be an integer from 1 to 65535");
  const host=process.env.HOST||"127.0.0.1";
  if(process.env.NODE_ENV!=="production"&&!["127.0.0.1","::1","localhost"].includes(host))throw new Error("Non-production HOST must bind to loopback");
  const origins = process.env.CORS_ORIGINS?.split(",").map(s => s.trim()) ?? ["http://127.0.0.1:3001", "http://localhost:3001"];
  const trustedProxies=trustedProxyAddresses(process.env.TRUST_PROXY);
  if(!process.env.DATABASE_URL)throw new Error("DATABASE_URL must be supplied to the process");
  if (!process.env.JWT_SECRET || Buffer.byteLength(process.env.JWT_SECRET) < 32)
    throw new Error("JWT_SECRET must contain at least 32 bytes");
  if (process.env.NODE_ENV === "production") {
    if (!process.env.CORS_ORIGINS || origins.some(origin => { try { const url = new URL(origin); return url.protocol !== "https:" || url.origin !== origin; } catch { return true; } })) throw new Error("CORS_ORIGINS must contain trusted HTTPS origins");
    if (!process.env.FFMPEG_PATH) throw new Error("FFMPEG_PATH must reference a maintained system decoder in production");
  }
  // Import Prisma-consuming modules only after validating process configuration.
  const { AppModule } = await import("./app.module");
  const app = await NestFactory.create(AppModule);

  applyHttpSecurity(app,origins,trustedProxies);

  await app.listen(port,host);
}

bootstrap();
