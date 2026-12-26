import { pathToFileURL } from "node:url";
import { ZodError } from "zod";
import { buildApp } from "./app.js";
import { loadConfig } from "./infrastructure/config/env.js";

const SHUTDOWN_SIGNALS = ["SIGINT", "SIGTERM"] as const;

interface StartServerOptions {
  env?: NodeJS.ProcessEnv;
  signals?: Pick<NodeJS.Process, "on" | "off">;
}

export interface RunningServer {
  address: string;
  close(): Promise<void>;
}

export async function startServer({
  env = process.env,
  signals = process,
}: StartServerOptions = {}): Promise<RunningServer> {
  // Configuração inválida lança aqui, antes de abrir a porta.
  const config = loadConfig(env);
  const app = await buildApp({ config });

  // Promessa compartilhada: dois sinais seguidos não fecham a aplicação duas vezes.
  let closing: Promise<void> | undefined;
  const close = () => (closing ??= shutdown());

  async function shutdown() {
    try {
      // Para de aceitar conexões e espera as requisições em andamento.
      await app.close();
      app.log.info("server_closed");
    } finally {
      for (const signal of SHUTDOWN_SIGNALS) signals.off(signal, onSignal);
    }
  }

  function onSignal(signal: NodeJS.Signals) {
    app.log.info({ signal }, "shutdown_requested");
    close().catch((error: unknown) => {
      app.log.error({ err: error }, "shutdown_failed");
      process.exitCode = 1;
    });
  }

  const address = await app.listen({ host: config.host, port: config.port });
  for (const signal of SHUTDOWN_SIGNALS) signals.on(signal, onSignal);

  return { address, close };
}

// Só o nome da variável e a regra: o valor recebido nunca vai para o log.
function describeStartupError(error: unknown): string {
  if (error instanceof Error && error.cause instanceof ZodError) {
    const issues = error.cause.issues.map(
      (issue) => `${issue.path.join(".")}: ${issue.message}`,
    );
    return `Configuração inválida. ${issues.join("; ")}`;
  }
  return error instanceof Error ? error.message : "Erro desconhecido";
}

const entrypoint = process.argv[1];
if (entrypoint && import.meta.url === pathToFileURL(entrypoint).href) {
  startServer().catch((error: unknown) => {
    console.error(`Falha ao iniciar: ${describeStartupError(error)}`);
    process.exitCode = 1;
  });
}
