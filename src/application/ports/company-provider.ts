import type { ProviderCompany } from "../../domain/company.js";
import type { LookupLogger } from "./lookup-logger.js";

export interface CompanyProvider {
  // `null` quando o provedor informa que o CNPJ não existe.
  findByTaxId(
    taxId: string,
    log?: LookupLogger,
  ): Promise<ProviderCompany | null>;
}
