import type { CompanyLookupResult } from "../../../domain/company.js";

// Empresas fictícias, usadas só na documentação OpenAPI.
export const workshopExample: CompanyLookupResult = {
  taxId: "11222333000181",
  legalName: "OFICINA EXEMPLO LTDA",
  tradeName: "OFICINA EXEMPLO",
  status: "ACTIVE",
  openedAt: "2020-04-15",
  legalNature: { code: "2062", description: "Sociedade Empresária Limitada" },
  companySize: "MICRO_COMPANY",
  shareCapital: 10000,
  email: "contato@example.com",
  phone: { areaCode: "84", number: "999999999" },
  address: {
    postalCode: "59000000",
    street: "RUA EXEMPLO",
    number: "100",
    complement: null,
    district: "PLANALTO",
    city: "NATAL",
    state: "RN",
  },
  primaryActivity: {
    code: "4520001",
    description:
      "Serviços de manutenção e reparação mecânica de veículos automotores",
  },
  secondaryActivities: [],
  workshop: {
    isLikelyWorkshop: true,
    vehicleSegments: ["CAR_OR_LIGHT_VEHICLE"],
    matchedActivities: [
      {
        code: "4520001",
        description:
          "Serviços de manutenção e reparação mecânica de veículos automotores",
        isPrimary: true,
      },
    ],
  },
  metadata: {
    source: "BRASIL_API",
    cached: false,
    fetchedAt: "2026-09-12T15:00:00.000Z",
  },
};

export const otherCompanyExample: CompanyLookupResult = {
  ...workshopExample,
  taxId: "12ABC34501DE35",
  legalName: "PADARIA EXEMPLO LTDA",
  tradeName: null,
  primaryActivity: {
    code: "4721102",
    description: "Padaria e confeitaria com predominância de revenda",
  },
  workshop: {
    isLikelyWorkshop: false,
    vehicleSegments: [],
    matchedActivities: [],
  },
};
