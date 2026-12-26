import rateLimit from "@fastify/rate-limit";
import fastify, { type FastifyInstance, LogController } from "fastify";
import { registerHealthRoute } from "./infrastructure/http/routes/health.routes.js";
import { type AppConfig, loadConfig } from "./infrastructure/config/env.js";
import { generateRequestId } from "./infrastructure/http/request-context.js";
import { registerErrorHandler } from "./infrastructure/http/error-handler.js";
import type { CompanyProvider } from "./application/ports/company-provider.js";
import type { CompanyCache } from "./application/ports/company-cache.js";
import { LookupCompanyService } from "./application/lookup-company.service.js";
import { BrasilApiCompanyProvider } from "./infrastructure/providers/brasil-api-company.provider.js";
import { InMemoryCompanyCache } from "./infrastructure/cache/in-memory-company-cache.js";
import { RateLimitExceededError } from "./domain/errors.js";
import { registerOpenApi } from "./infrastructure/http/openapi.js";
import { registerRequestLogging } from "./infrastructure/http/request-logging.js";
import { registerCompanyRoutes } from "./infrastructure/http/routes/company.routes.js";

// Portas opcionais: por padrão usa as implementações reais; testes injetam fakes.
interface BuildAppOptions {
  config?: AppConfig;
  companyProvider?: CompanyProvider;
  companyCache?: CompanyCache;
  logStream?: { write(line: string): void };
}

export async function buildApp(
  options: BuildAppOptions = {},
): Promise<FastifyInstance> {
  const config = options.config ?? loadConfig(process.env);

  const app = fastify({
    logger: {
      level: config.logLevel,
      ...(options.logStream ? { stream: options.logStream } : {}),
    },
    logController: new LogController({
      requestIdLogLabel: "requestId",
      disableRequestLogging: true,
    }),
    trustProxy: config.trustProxy,
    genReqId: generateRequestId,
  });

  const lookupCompany = new LookupCompanyService({
    provider: options.companyProvider ?? new BrasilApiCompanyProvider(config),
    cache:
      options.companyCache ??
      new InMemoryCompanyCache({
        ttlMs: config.cacheTtlSeconds * 1000,
        maxItems: config.cacheMaxItems,
      }),
  });

  registerErrorHandler(app);
  registerRequestLogging(app);
  await registerOpenApi(app, { uiEnabled: config.docsUiEnabled });
  await registerHealthRoute(app);

  // Escopo próprio: o limite vale para a consulta, não para /health nem /docs.
  await app.register(async (scope) => {
    await scope.register(rateLimit, {
      max: config.rateLimitMax,
      timeWindow: config.rateLimitWindowSeconds * 1000,
      errorResponseBuilder: () => new RateLimitExceededError(),
    });
    await registerCompanyRoutes(scope, lookupCompany);
  });

  return app;
}
