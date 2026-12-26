import type { CompanyProvider } from "../../application/ports/company-provider.js";
import {
  silentLogger,
  type LookupLogger,
} from "../../application/ports/lookup-logger.js";
import type { ProviderCompany } from "../../domain/company.js";
import {
  AppError,
  ProviderError,
  ProviderInvalidResponseError,
  ProviderTimeoutError,
  ResponseTooLargeError,
} from "../../domain/errors.js";
import type { AppConfig } from "../config/env.js";
import { mapBrasilApiCompany } from "./brasil-api-company.mapper.js";
import { brasilApiCompanySchema } from "./brasil-api-company.schema.js";

const PROVIDER = "BRASIL_API";
const USER_AGENT = "company-lookup-api/0.1.0";

type ProviderConfig = Pick<
  AppConfig,
  "brasilApiBaseUrl" | "providerTimeoutMs" | "providerMaxResponseBytes"
>;

// Content-Length pode faltar ou mentir: o limite vale para os bytes realmente lidos.
async function readBodyWithLimit(
  response: Response,
  maxBytes: number,
): Promise<string> {
  const declared = Number(response.headers.get("content-length"));
  if (declared > maxBytes) {
    await response.body?.cancel();
    throw new ResponseTooLargeError();
  }

  const reader = response.body?.getReader();
  if (!reader) return "";

  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new ResponseTooLargeError();
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

// Sem retry: uma chamada por consulta. Nunca registra nem devolve o corpo bruto.
export class BrasilApiCompanyProvider implements CompanyProvider {
  private readonly baseUrl: string;

  constructor(private readonly config: ProviderConfig) {
    // Barra final garante que new URL acrescente o path em vez de substituir o último segmento.
    this.baseUrl = config.brasilApiBaseUrl.replace(/\/*$/, "/");
  }

  async findByTaxId(
    taxId: string,
    log: LookupLogger = silentLogger,
  ): Promise<ProviderCompany | null> {
    const startedAt = performance.now();
    let providerStatus: number | null = null;
    const fields = () => ({
      provider: PROVIDER,
      providerStatus,
      durationMs: Math.round(performance.now() - startedAt),
    });

    try {
      const company = await this.request(taxId, (status) => {
        providerStatus = status;
      });
      log.info(fields(), "provider_request_completed");
      return company;
    } catch (error) {
      const errorCode = error instanceof AppError ? error.code : "UNKNOWN";
      const errorName = error instanceof Error ? error.name : "UNKNOWN";
      log.warn(
        { ...fields(), errorCode, errorName },
        "provider_request_failed",
      );
      throw error;
    }
  }

  private async request(
    taxId: string,
    onStatus: (status: number) => void,
  ): Promise<ProviderCompany | null> {
    const url = new URL(`cnpj/v1/${encodeURIComponent(taxId)}`, this.baseUrl);
    let body: string;

    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(this.config.providerTimeoutMs),
      });

      onStatus(response.status);

      if (response.status === 404) {
        await response.body?.cancel();
        return null;
      }
      if (response.status !== 200) {
        await response.body?.cancel();
        throw new ProviderError();
      }

      body = await readBodyWithLimit(
        response,
        this.config.providerMaxResponseBytes,
      );
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (error instanceof Error && error.name === "TimeoutError") {
        throw new ProviderTimeoutError();
      }
      // Falha de rede (DNS, conexão recusada, conexão interrompida).
      throw new ProviderError();
    }

    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch {
      throw new ProviderInvalidResponseError();
    }

    const parsed = brasilApiCompanySchema.safeParse(json);
    if (!parsed.success) throw new ProviderInvalidResponseError();

    return mapBrasilApiCompany(parsed.data);
  }
}
