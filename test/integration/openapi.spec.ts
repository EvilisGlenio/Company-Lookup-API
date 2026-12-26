import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { loadConfig } from "../../src/infrastructure/config/env.js";

describe("OpenAPI", () => {
  const apps: Awaited<ReturnType<typeof buildApp>>[] = [];

  afterEach(async () => {
    await Promise.all(apps.map((app) => app.close()));
    apps.length = 0;
  });

  async function build(env: NodeJS.ProcessEnv = {}) {
    const app = await buildApp({
      config: loadConfig({ LOG_LEVEL: "silent", ...env }),
    });
    apps.push(app);
    return app;
  }

  it("descreve as rotas, as respostas e os exemplos", async () => {
    const app = await build();

    const response = await app.inject({ method: "GET", url: "/docs/json" });

    expect(response.statusCode).toBe(200);
    const { paths } = response.json();
    expect(Object.keys(paths)).toEqual(["/health", "/v1/companies/{cnpj}"]);

    const lookup = paths["/v1/companies/{cnpj}"].get;
    expect(lookup.parameters).toHaveLength(1);
    expect(Object.keys(lookup.responses)).toEqual([
      "200",
      "400",
      "404",
      "429",
      "502",
      "504",
    ]);
    const { schema } = lookup.responses["200"].content["application/json"];
    expect(
      schema.properties.workshop.properties.matchedActivities.items.required,
    ).toEqual(["code", "description", "isPrimary"]);

    const success = JSON.stringify(lookup.responses["200"]);
    expect(success).toContain("OFICINA EXEMPLO LTDA");
    expect(success).toContain("PADARIA EXEMPLO LTDA");
    expect(JSON.stringify(lookup.responses["502"])).toContain(
      "PROVIDER_INVALID_RESPONSE",
    );
  });

  it("abre a interface em desenvolvimento", async () => {
    const app = await build();

    const response = await app.inject({ method: "GET", url: "/docs/" });

    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("text/html");
  });

  it("em produção mantém só o JSON, salvo se DOCS_UI_ENABLED ligar a interface", async () => {
    const production = await build({ NODE_ENV: "production" });
    const enabled = await build({
      NODE_ENV: "production",
      DOCS_UI_ENABLED: "true",
    });
    const status = async (app: typeof production, url: string) =>
      (await app.inject({ method: "GET", url })).statusCode;

    expect(await status(production, "/docs/json")).toBe(200);
    expect(await status(production, "/docs/")).toBe(404);
    expect(await status(enabled, "/docs/")).toBe(200);
  });
});
