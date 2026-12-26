# Arquitetura

O código tem três camadas. As dependências apontam para dentro: o domínio não conhece o Fastify nem a BrasilAPI.

```mermaid
flowchart TD
    subgraph infra["Infraestrutura"]
        S["server.ts<br>porta e sinais"] --> A["app.ts<br>monta as peças"]
        A --> R["Rotas, limite de uso,<br>logs e OpenAPI"]
        P["BrasilApiCompanyProvider"]
        C["InMemoryCompanyCache"]
    end
    subgraph app["Aplicação"]
        L["LookupCompanyService"]
        PP(["porta CompanyProvider"])
        PC(["porta CompanyCache"])
    end
    subgraph dom["Domínio"]
        T["CNPJ"]
        W["Classificador de oficina"]
        E["Empresa e erros"]
    end
    R --> L
    L --> PP
    L --> PC
    P -.implementa.-> PP
    C -.implementa.-> PC
    L --> T
    L --> W
    L --> E
```

## Caminho de uma consulta

1. A requisição ganha um `requestId`: o `x-request-id` recebido, se for válido, ou um UUID.
2. O limite por IP é conferido. Ele vale só para `/v1`.
3. O serviço tira a pontuação do CNPJ e confere os dígitos verificadores. CNPJ inválido para aqui, sem chamada externa.
4. O cache é consultado. Se outra requisição já estiver buscando o mesmo CNPJ, esta espera a mesma resposta.
5. O provedor chama a BrasilAPI uma vez, com tempo limite e tamanho máximo de resposta.
6. O Zod confere a resposta, e o mapeador a transforma no contrato da API.
7. O classificador compara os CNAEs com a lista de atividades de oficina.
8. O resultado vai para o cache e para quem pediu. Falhas não são guardadas.

## Erros

| HTTP | Código                      | Quando                                                                      |
| ---- | --------------------------- | --------------------------------------------------------------------------- |
| 400  | `INVALID_TAX_ID`            | Formato ou dígitos verificadores errados                                    |
| 404  | `COMPANY_NOT_FOUND`         | A BrasilAPI não encontrou o CNPJ                                            |
| 404  | `ROUTE_NOT_FOUND`           | A rota não existe                                                           |
| 429  | `RATE_LIMIT_EXCEEDED`       | O IP passou do limite                                                       |
| 502  | `PROVIDER_ERROR`            | A BrasilAPI falhou, recusou a consulta ou mandou uma resposta grande demais |
| 502  | `PROVIDER_INVALID_RESPONSE` | A resposta da BrasilAPI não tem o formato esperado                          |
| 504  | `PROVIDER_TIMEOUT`          | A BrasilAPI passou do tempo limite                                          |
| 500  | `INTERNAL_ERROR`            | Falha inesperada. O detalhe fica só no log                                  |

## Logs

Cada linha é um JSON com `requestId`. O CNPJ aparece mascarado (`************81`), e a URL é trocada pelo padrão da rota. Dados da empresa e o IP de quem consultou não são registrados.

| Evento                                                  | Campos principais                                          |
| ------------------------------------------------------- | ---------------------------------------------------------- |
| `request_started`, `request_completed`                  | `method`, `route`, `statusCode`, `durationMs`, `errorCode` |
| `company_cache_hit`, `company_cache_miss`               | `taxId`, `cacheStatus`                                     |
| `provider_request_completed`, `provider_request_failed` | `provider`, `providerStatus`, `durationMs`, `errorCode`    |
| `company_lookup_completed`                              | `taxId`, `cacheStatus`, `durationMs`                       |

`cacheStatus` pode ser `hit` (veio do cache), `miss` (foi à BrasilAPI) ou `shared` (esperou uma consulta igual que já estava em andamento).
