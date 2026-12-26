<p align="center">
  <img src="docs/img/capa.png" alt="Company Lookup API: um CNPJ entra e saem os dados da empresa organizados" width="100%">
</p>

<p align="center">
  <a href="https://github.com/EvilisGlenio/Company-Lookup-API/actions/workflows/ci.yml"><img src="https://github.com/EvilisGlenio/Company-Lookup-API/actions/workflows/ci.yml/badge.svg?branch=main" alt="Situação do CI"></a>
  <img src="https://img.shields.io/badge/Node.js-24-5FA04E?logo=nodedotjs&logoColor=white" alt="Node.js 24">
  <img src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white" alt="TypeScript em modo estrito">
  <img src="https://img.shields.io/badge/Fastify-5-000000?logo=fastify&logoColor=white" alt="Fastify 5">
</p>

A **Company Lookup API** recebe um CNPJ e devolve os dados da empresa prontos para preencher um cadastro: razão social, endereço, telefone e atividades. Ela também diz se a empresa **parece ser uma oficina mecânica** e mostra quais atividades levaram a essa conclusão. Aceita o CNPJ antigo e o **novo, com letras**.

Os dados vêm da [BrasilAPI](https://brasilapi.com.br/). Quem usa esta API não depende do formato de lá: se ele mudar, o ajuste fica num lugar só.

> As empresas das imagens e dos exemplos de resposta são fictícias.

## O que ela resolve

Digitar o cadastro de uma empresa à mão é lento e gera erro. O uso imaginado aqui é o cadastro de uma oficina num sistema de gestão: a pessoa informa o CNPJ e o formulário já vem preenchido. Criar a empresa e os usuários continua sendo papel do sistema que consulta.

## Como funciona

```mermaid
flowchart LR
    U["Quem consulta"] -->|"CNPJ"| V["Confere os<br>dígitos"]
    V --> C{"Está no<br>cache?"}
    C -->|sim| R["Resposta"]
    C -->|não| B["BrasilAPI"]
    B --> Z["Confere e<br>organiza os dados"]
    Z --> O["Compara os CNAEs<br>com os de oficina"]
    O --> R
```

- **CNPJ com letras:** o cálculo dos dígitos segue o documento da Receita Federal para o formato alfanumérico.
- **Nada passa sem conferir:** a resposta da BrasilAPI é validada antes do uso. Se vier diferente do esperado, a API responde com um erro claro.
- **Menos chamadas externas:** as consultas ficam 15 minutos em memória. Pedidos simultâneos do mesmo CNPJ viram uma chamada só.
- **Privacidade nos logs:** o CNPJ aparece mascarado, e nenhum dado da empresa é registrado.
- **Limites:** há um máximo de consultas por IP, de tempo de espera e de tamanho da resposta externa.

O caminho completo, os erros e os logs estão em [`docs/architecture.md`](docs/architecture.md).

## Rodar na sua máquina

Você precisa do Node.js 24. Não precisa de banco de dados nem de chave.

```bash
git clone https://github.com/EvilisGlenio/Company-Lookup-API.git
cd Company-Lookup-API
npm ci
cp .env.example .env
npm run dev
```

Em outro terminal:

```bash
curl http://localhost:3000/health
curl http://localhost:3000/v1/companies/00000000000191
```

O segundo comando consulta de verdade a BrasilAPI, com o CNPJ do Banco do Brasil. Envie sempre os 14 caracteres, sem pontuação.

A documentação interativa abre em <http://localhost:3000/docs>:

<p align="center">
  <img src="docs/img/docs.png" alt="Documentação interativa da API, com a rota de consulta e as respostas possíveis" width="820">
</p>

### Com Docker

```bash
docker build -t company-lookup-api .
docker run --rm -p 3000:3000 company-lookup-api
```

No container, a página `/docs` vem desligada. Para abrir, acrescente `-e DOCS_UI_ENABLED=true` depois de `--rm`.

## Exemplo de resposta

```json
{
  "taxId": "11222333000181",
  "legalName": "OFICINA EXEMPLO LTDA",
  "status": "ACTIVE",
  "phone": { "areaCode": "84", "number": "999999999" },
  "address": {
    "street": "RUA EXEMPLO",
    "number": "100",
    "city": "NATAL",
    "state": "RN"
  },
  "workshop": {
    "isLikelyWorkshop": true,
    "vehicleSegments": ["CAR_OR_LIGHT_VEHICLE"],
    "matchedActivities": [
      {
        "code": "4520001",
        "description": "Serviços de manutenção e reparação mecânica de veículos automotores",
        "isPrimary": true
      }
    ]
  },
  "metadata": {
    "source": "BRASIL_API",
    "cached": false,
    "fetchedAt": "2026-09-12T15:00:00.000Z"
  }
}
```

A resposta foi encurtada. O contrato inteiro está em `/docs`.

## Configuração

Tudo tem valor padrão. Uma configuração inválida impede a API de abrir a porta.

| Variável                                      | Padrão                         | Para que serve                                                       |
| --------------------------------------------- | ------------------------------ | -------------------------------------------------------------------- |
| `NODE_ENV`                                    | `development`                  | Em `production`, exige HTTPS na BrasilAPI e desliga a página `/docs` |
| `HOST`, `PORT`                                | `0.0.0.0`, `3000`              | Onde a API escuta                                                    |
| `LOG_LEVEL`                                   | `info`                         | Nível dos logs                                                       |
| `BRASIL_API_BASE_URL`                         | `https://brasilapi.com.br/api` | Endereço do provedor                                                 |
| `PROVIDER_TIMEOUT_MS`                         | `5000`                         | Tempo máximo de espera pela BrasilAPI                                |
| `PROVIDER_MAX_RESPONSE_BYTES`                 | `1048576`                      | Tamanho máximo da resposta externa                                   |
| `CACHE_TTL_SECONDS`, `CACHE_MAX_ITEMS`        | `900`, `500`                   | Duração e tamanho do cache                                           |
| `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_SECONDS` | `30`, `60`                     | Consultas por IP em cada janela de tempo                             |
| `DOCS_UI_ENABLED`                             | ligada fora de produção        | Mostra ou esconde a página `/docs`. O `/docs/json` fica sempre no ar |
| `TRUST_PROXY`                                 | `false`                        | Ligue só atrás de um proxy seu, para o limite usar o IP real         |

## Por dentro do código

| Onde                                                            | O que tem                                                                     |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| [`src/domain/`](src/domain)                                     | Regras puras: cálculo do CNPJ, classificador de oficina e erros               |
| [`src/application/`](src/application)                           | O caso de uso: cache, consulta única para pedidos simultâneos e classificação |
| [`src/infrastructure/providers/`](src/infrastructure/providers) | Cliente da BrasilAPI, validação da resposta e conversão para o contrato       |
| [`src/infrastructure/http/`](src/infrastructure/http)           | Rotas, erros, logs e documentação OpenAPI                                     |
| [`src/server.ts`](src/server.ts)                                | Abre a porta e encerra com calma, esperando as consultas em andamento         |
| [`test/`](test)                                                 | Testes unitários e de integração. Nenhum acessa a BrasilAPI real              |

```bash
npm test               # testes
npm run test:coverage  # testes com cobertura mínima exigida
npm run lint && npm run typecheck
```

### Decisões

- **Fastify sem NestJS:** é um projeto de estudo, e a ideia é deixar à vista o que um framework maior esconde, como a montagem das dependências.
- **Sem nova tentativa automática:** a BrasilAPI é um serviço comunitário. Se ela falhar, a API avisa, e quem consulta decide se tenta de novo.
- **Classificação só por CNAE:** o nome da empresa não conta, porque "oficina" no nome não prova nada. Toda resposta positiva mostra o motivo.

## Limites desta versão

- O cache e o limite de uso ficam na memória de cada processo. Com várias cópias da API, cada uma tem os seus.
- A API valida o CNPJ com letras, mas a consulta depende de a BrasilAPI já ter esse cadastro.
- `isLikelyWorkshop` é uma pista tirada dos CNAEs. Não é validação jurídica nem fiscal.

**Use com responsabilidade:** não faça consultas em massa nem varredura de CNPJs. A BrasilAPI é gratuita e mantida pela comunidade.

## Ideias para depois

Nada disto está feito: um segundo provedor para quando a BrasilAPI falhar, cache compartilhado com Redis e métricas.

## Licença

[ISC](LICENSE)
