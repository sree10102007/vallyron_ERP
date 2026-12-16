import "./config/load-env.js";
import "reflect-metadata";
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./modules/app.module.js";
import { initializeRealtime } from "./realtime.js";

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    cors: { origin: process.env.WEB_URL ?? "http://localhost:3000", credentials: true },
  });
  app.setGlobalPrefix("api");
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  const docs = new DocumentBuilder()
    .setTitle("Vallyron ERP API")
    .setDescription("Internal ERP API")
    .setVersion("1.0")
    .addCookieAuth("better-auth.session_token")
    .build();
  SwaggerModule.setup("api/docs", app, SwaggerModule.createDocument(app, docs));
  initializeRealtime(app.getHttpServer(), process.env.WEB_URL ?? "http://localhost:3000");
  await app.listen(Number(process.env.PORT ?? 4000), "0.0.0.0");
}
void bootstrap();
