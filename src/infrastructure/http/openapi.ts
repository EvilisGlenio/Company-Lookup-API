import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import type { FastifyInstance } from "fastify";

const DESCRIPTION = `Consulta um CNPJ na BrasilAPI e devolve os dados da empresa em um contrato próprio e estável.

- **Formato do CNPJ:** 14 caracteres, sem pontuação. Aceita o formato numérico e o alfanumérico.
- **\`isLikelyWorkshop\`** é uma inferência feita só com os CNAEs declarados. Não é validação jurídica nem fiscal.
- **Fonte externa:** os dados vêm da BrasilAPI, um serviço comunitário sem garantia de disponibilidade (SLA) para esta API.
- **Erros:** todos usam o mesmo envelope, com \`code\`, \`message\`, \`requestId\` e \`details\`.`;

// Precisa ser registrado antes das rotas: o plugin coleta cada rota na criação.
export async function registerOpenApi(
  app: FastifyInstance,
  { uiEnabled }: { uiEnabled: boolean },
): Promise<void> {
  await app.register(swagger, {
    openapi: {
      openapi: "3.1.0",
      info: {
        title: "Company Lookup API",
        version: "0.1.0",
        description: DESCRIPTION,
      },
      tags: [
        { name: "Empresas", description: "Consulta de CNPJ" },
        { name: "Operação", description: "Estado do processo" },
      ],
    },
  });

  if (uiEnabled) {
    // A interface já publica o documento em /docs/json.
    await app.register(swaggerUi, { routePrefix: "/docs" });
  } else {
    app.get("/docs/json", { schema: { hide: true } }, async () =>
      app.swagger(),
    );
  }
}
