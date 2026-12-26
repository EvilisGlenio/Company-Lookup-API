import { createServer, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { loadConfig } from "../../src/infrastructure/config/env.js";
import { validBrasilApiCompany } from "../fixtures/brasil-api-company.js";

const TAX_ID = "11222333000181";
const markedCompany = {
  ...validBrasilApiCompany,
  razao_social: "MARCA-RAZAO",
  email: "marca-email@example.com",
  ddd_telefone_1: "84912345678",
  logradouro: "MARCA-RUA",
};

let handler: (res: ServerResponse) => void;
let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = createServer((_, res) => handler(res));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

describe("logs estruturados", () => {
  let lines: string[];
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    lines = [];
    app = await buildApp({
      config: loadConfig({ BRASIL_API_BASE_URL: baseUrl }),
      logStream: { write: (line) => void lines.push(line) },
    });
    return () => app.close();
  });

  const get = (url: string) =>
    app.inject({ method: "GET", url, headers: { "x-request-id": "req-log" } });

  const event = (name: string) =>
    lines.map((line) => JSON.parse(line)).find((entry) => entry.msg === name);

  it("registra a consulta e o cache sem dados da empresa", async () => {
    handler = (res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(markedCompany));
    };

    expect((await get(`/v1/companies/${TAX_ID}`)).statusCode).toBe(200);
    expect(event("company_cache_miss")).toMatchObject({ cacheStatus: "miss" });
    expect(event("provider_request_completed")).toMatchObject({
      requestId: "req-log",
      provider: "BRASIL_API",
      providerStatus: 200,
      durationMs: expect.any(Number),
    });
    expect(event("company_lookup_completed")).toMatchObject({
      requestId: "req-log",
      taxId: "************81",
      cacheStatus: "miss",
      durationMs: expect.any(Number),
    });

    await get(`/v1/companies/${TAX_ID}`);
    expect(event("company_cache_hit")).toMatchObject({ cacheStatus: "hit" });

    const text = lines.join("");
    for (const secret of [
      TAX_ID,
      "MARCA-RAZAO",
      "marca-email",
      "912345678",
      "MARCA-RUA",
      "razao_social",
    ]) {
      expect(text).not.toContain(secret);
    }
  });

  it("registra o padrão da rota, o status e o código do erro", async () => {
    handler = (res) => void res.writeHead(503).end();

    await get(`/v1/companies/${TAX_ID}`);

    expect(event("provider_request_failed")).toMatchObject({
      requestId: "req-log",
      providerStatus: 503,
      errorCode: "PROVIDER_ERROR",
    });
    expect(event("request_completed")).toMatchObject({
      method: "GET",
      route: "/v1/companies/:cnpj",
      statusCode: 502,
      errorCode: "PROVIDER_ERROR",
    });
    expect(lines.join("")).not.toContain(TAX_ID);
  });

  it("não registra o CNPJ de uma rota que não existe", async () => {
    await get(`/v2/companies/${TAX_ID}`);

    expect(event("request_completed")).toMatchObject({
      statusCode: 404,
      errorCode: "ROUTE_NOT_FOUND",
    });
    expect(lines.join("")).not.toContain(TAX_ID);
  });
});
