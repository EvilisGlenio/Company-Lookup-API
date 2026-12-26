import type { FastifyInstance } from "fastify";
import type { LookupCompanyService } from "../../../application/lookup-company.service.js";
import {
  CompanyNotFoundError,
  InvalidTaxIdError,
  ProviderError,
  ProviderInvalidResponseError,
  ProviderTimeoutError,
  RateLimitExceededError,
  type AppError,
} from "../../../domain/errors.js";
import { companyResponseSchema } from "../schemas/company-response.schema.js";
import { errorResponseSchema } from "../schemas/error-response.schema.js";
import { otherCompanyExample, workshopExample } from "../schemas/examples.js";

function errorResponse(description: string, errors: AppError[]) {
  return {
    description: `${description} (${errors.map((e) => e.code).join(" ou ")})`,
    ...errorResponseSchema,
    examples: errors.map(({ code, message }) => ({
      error: {
        code,
        message,
        requestId: "f4bb1944-a78f-4427-a106-2231d5932f72",
        details: null,
      },
    })),
  };
}

// O params só documenta. CNPJ inválido precisa virar InvalidTaxIdError (400 com
// envelope próprio), e o serviço já normaliza e valida antes de usar cache ou provedor.
const lookupSchema = {
  tags: ["Empresas"],
  summary: "Consulta uma empresa pelo CNPJ",
  params: {
    type: "object",
    required: ["cnpj"],
    properties: {
      cnpj: {
        type: "string",
        description: "CNPJ com 14 caracteres, sem pontuação",
        examples: ["11222333000181"],
      },
    },
  },
  response: {
    200: {
      description: "Empresa encontrada",
      ...companyResponseSchema,
      examples: [workshopExample, otherCompanyExample],
    },
    400: errorResponse("CNPJ inválido", [new InvalidTaxIdError()]),
    404: errorResponse("Empresa não encontrada", [new CompanyNotFoundError()]),
    429: errorResponse("Limite por IP excedido", [
      new RateLimitExceededError(),
    ]),
    502: errorResponse("Falha no provedor", [
      new ProviderError(),
      new ProviderInvalidResponseError(),
    ]),
    504: errorResponse("Provedor demorou demais", [new ProviderTimeoutError()]),
  },
};

export async function registerCompanyRoutes(
  app: FastifyInstance,
  service: Pick<LookupCompanyService, "execute">,
): Promise<void> {
  app.get<{ Params: { cnpj: string } }>(
    "/v1/companies/:cnpj",
    { schema: lookupSchema },
    async (request) => service.execute(request.params.cnpj, request.log),
  );
}
