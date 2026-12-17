export interface EndorseTranslateInputDto {
  policyNumber: string;
  producto: string;
  tipoEndoso: string;
  idEnvio?: number;
  frecuencia?: string;
  plan?: string;
  moneda?: string;
  usuario?: string;
  fechaSolicitud?: string;
  fechaCliente?: string;
  fechaEfectiva?: string;
  [key: string]: unknown;
}

export interface DescriptionEntityDto {
  description: string;
}

export interface DynamicDataItemDto {
  etiqueta: string;
  value: string;
}

export interface EventEntityDto {
  description: string;
  dynamicData: DynamicDataItemDto[];
}

export interface EventAppliedEntityDto {
  description: string;
  orderEvent: number;
}

export interface InsuranceObjectEntityDto {
  insuranceObjectNumber: string;
  coverageEntities: unknown[];
  participationEntities: unknown[];
}

export interface RiskUnitEntityDto {
  insuranceObjectEntities: InsuranceObjectEntityDto[];
  plansEntity: DescriptionEntityDto;
  riskUnitNumber: string;
}

export interface EndorseTranslateOutputDto {
  policyNumber: string;
  idEnvio: number | string;
  financialPlansEntity: DescriptionEntityDto;
  currency: DescriptionEntityDto;
  productEntity: DescriptionEntityDto;
  eventEntity: EventEntityDto;
  eventAppliedEntities: EventAppliedEntityDto[];
  riskUnitEntities: RiskUnitEntityDto[];
  participationEntities: unknown[];
}
