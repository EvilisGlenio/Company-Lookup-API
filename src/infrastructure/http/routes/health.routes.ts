import type { FastifyInstance } from "fastify";

const healthSchema = {
  tags: ["Operação"],
  summary: "Diz se o processo está no ar",
  response: {
    200: {
      description: "Processo no ar. Não consulta a BrasilAPI",
      type: "object",
      required: ["status", "uptimeSeconds", "timestamp"],
      properties: {
        status: { type: "string", enum: ["ok"] },
        uptimeSeconds: { type: "integer", minimum: 0 },
        timestamp: { type: "string", format: "date-time" },
      },
    },
  },
};

export async function registerHealthRoute(app: FastifyInstance) {
  app.get("/health", { schema: healthSchema }, async () => ({
    status: "ok",
    // Há quantos segundos o processo Node está rodando.
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  }));
}
