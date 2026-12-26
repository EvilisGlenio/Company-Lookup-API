import type { CompanyLookupResult } from "../domain/company.js";
import { CompanyNotFoundError } from "../domain/errors.js";
import { maskTaxId, parseTaxId } from "../domain/tax-id.js";
import { classifyWorkshop } from "../domain/workshop-classifier.js";
import type { Clock, CompanyCache } from "./ports/company-cache.js";
import type { CompanyProvider } from "./ports/company-provider.js";
import { silentLogger, type LookupLogger } from "./ports/lookup-logger.js";

interface LookupCompanyServiceDeps {
  provider: CompanyProvider;
  cache: CompanyCache;
  clock?: Clock;
}

// shared: outra requisição já buscava o mesmo CNPJ, e esta esperou a mesma resposta.
type CacheStatus = "hit" | "miss" | "shared";

export class LookupCompanyService {
  // Consultas em andamento por CNPJ: chamadas simultâneas compartilham a mesma promessa.
  private readonly inFlight = new Map<string, Promise<CompanyLookupResult>>();
  private readonly provider: CompanyProvider;
  private readonly cache: CompanyCache;
  private readonly clock: Clock;

  constructor({ provider, cache, clock = Date }: LookupCompanyServiceDeps) {
    this.provider = provider;
    this.cache = cache;
    this.clock = clock;
  }

  // Lança InvalidTaxIdError, CompanyNotFoundError ou os erros do provedor.
  async execute(
    rawTaxId: string,
    log: LookupLogger = silentLogger,
  ): Promise<CompanyLookupResult> {
    const startedAt = performance.now();
    // Normaliza antes de tudo: a chave do cache e do inFlight é sempre o CNPJ canônico.
    const taxId = parseTaxId(rawTaxId);
    const { result, cacheStatus } = await this.lookup(taxId, log);

    log.info(
      {
        taxId: maskTaxId(taxId),
        cacheStatus,
        durationMs: Math.round(performance.now() - startedAt),
      },
      "company_lookup_completed",
    );
    return result;
  }

  private async lookup(
    taxId: string,
    log: LookupLogger,
  ): Promise<{ result: CompanyLookupResult; cacheStatus: CacheStatus }> {
    const cached = this.cache.get(taxId);
    if (cached) {
      // Cópia rasa com metadata novo: o objeto armazenado nunca é alterado.
      const result = {
        ...cached,
        metadata: { ...cached.metadata, cached: true },
      };
      log.info(
        { taxId: maskTaxId(taxId), cacheStatus: "hit" },
        "company_cache_hit",
      );
      return { result, cacheStatus: "hit" };
    }

    const pending = this.inFlight.get(taxId);
    const cacheStatus = pending ? "shared" : "miss";
    log.info({ taxId: maskTaxId(taxId), cacheStatus }, "company_cache_miss");
    if (pending) return { result: await pending, cacheStatus };

    const promise = this.loadAndCache(taxId, log).finally(() => {
      if (this.inFlight.get(taxId) === promise) this.inFlight.delete(taxId);
    });
    this.inFlight.set(taxId, promise);
    return { result: await promise, cacheStatus };
  }

  // Falhas e "não encontrado" não vão para o cache.
  private async loadAndCache(
    taxId: string,
    log: LookupLogger,
  ): Promise<CompanyLookupResult> {
    const company = await this.provider.findByTaxId(taxId, log);
    if (!company) throw new CompanyNotFoundError();

    const result: CompanyLookupResult = {
      ...company,
      workshop: classifyWorkshop(
        company.primaryActivity,
        company.secondaryActivities,
      ),
      metadata: {
        source: "BRASIL_API",
        cached: false,
        fetchedAt: new Date(this.clock.now()).toISOString(),
      },
    };
    this.cache.set(taxId, result);
    return result;
  }
}
