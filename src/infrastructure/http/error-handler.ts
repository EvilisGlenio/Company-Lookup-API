import type { FastifyInstance } from "fastify";
import { AppError } from "../../domain/errors.js";

declare module "fastify" {
  interface FastifyRequest {
    // Código público do erro respondido, para o log de fim da requisição.
    errorCode: string | null;
  }
}

export function registerErrorHandler(app: FastifyInstance) {
  app.decorateRequest("errorCode", null);

  // O 404 padrão do Fastify registra a URL inteira, que pode conter um CNPJ.
  app.setNotFoundHandler((request, reply) => {
    request.errorCode = "ROUTE_NOT_FOUND";
    return reply.status(404).send({
      error: {
        code: "ROUTE_NOT_FOUND",
        message: "Rota não encontrada.",
        requestId: request.id,
        details: null,
      },
    });
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      request.errorCode = error.code;
      return reply.status(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          requestId: request.id,
          details: error.publicDetails,
        },
      });
    }

    // Erro desconhecido: registra o detalhe internamente e responde sem expô-lo.
    request.errorCode = "INTERNAL_ERROR";
    request.log.error({ err: error }, "unhandled error");
    return reply.status(500).send({
      error: {
        code: "INTERNAL_ERROR",
        message: "Erro interno inesperado.",
        requestId: request.id,
        details: null,
      },
    });
  });
}
