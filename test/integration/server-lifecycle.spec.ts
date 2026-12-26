import { EventEmitter } from "node:events";
import { afterEach, describe, expect, it } from "vitest";
import { startServer, type RunningServer } from "../../src/server.js";

const env = { HOST: "127.0.0.1", PORT: "0", LOG_LEVEL: "silent" };

describe("startServer", () => {
  let server: RunningServer | undefined;

  afterEach(async () => {
    await server?.close();
    server = undefined;
  });

  function fakeSignals() {
    return new EventEmitter() as EventEmitter &
      Pick<NodeJS.Process, "on" | "off">;
  }

  it("abre a porta, responde e fecha", async () => {
    server = await startServer({ env, signals: fakeSignals() });

    expect((await fetch(`${server.address}/health`)).status).toBe(200);

    await server.close();
    await expect(fetch(`${server.address}/health`)).rejects.toThrow();
  });

  it.each(["SIGTERM", "SIGINT"])(
    "fecha uma vez só com %s repetido e remove os handlers",
    async (signal) => {
      const signals = fakeSignals();
      server = await startServer({ env, signals });

      signals.emit(signal, signal);
      signals.emit(signal, signal);
      await server.close();

      await expect(fetch(`${server.address}/health`)).rejects.toThrow();
      expect(signals.listenerCount("SIGTERM")).toBe(0);
      expect(signals.listenerCount("SIGINT")).toBe(0);
    },
  );

  it("não abre a porta com configuração inválida", async () => {
    const signals = fakeSignals();

    await expect(
      startServer({ env: { ...env, CACHE_MAX_ITEMS: "0" }, signals }),
    ).rejects.toThrow("Invalid environment");
    expect(signals.listenerCount("SIGTERM")).toBe(0);
  });
});
