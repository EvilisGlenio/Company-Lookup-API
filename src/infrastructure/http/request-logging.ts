import type { FastifyInstance } from "fastify";

// Substitui os logs automáticos do Fastify, que gravam a URL com o CNPJ e o IP do cliente.
// Aqui entra só o padrão da rota, como /v1/companies/:cnpj.
export function registerRequestLogging(app: FastifyInstance) {
  app.addHook("onRequest", async (request) => {
    request.log.info(
      { method: request.method, route: request.routeOptions.url ?? null },
      "request_started",
    );
  });

  app.addHook("onResponse", async (request, reply) => {
    request.log.info(
      {
        method: request.method,
        route: request.routeOptions.url ?? null,
        statusCode: reply.statusCode,
        durationMs: Math.round(reply.elapsedTime),
        errorCode: request.errorCode,
      },
      "request_completed",
    );
  });
}
