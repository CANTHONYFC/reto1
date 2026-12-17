export interface CreateTemplateDynamicFieldDto {
  orden: number;
  etiqueta: string;
  sourceField?: string | null;
  defaultValue?: string | null;
  required?: boolean;
}

export interface CreateTemplateEventDto {
  orderEvent: number;
  description: string;
}

export interface CreateTemplateInputDto {
  producto: string;
  tipoEndoso: string;
  eventDescription: string;
  dynamicFields: CreateTemplateDynamicFieldDto[];
  events: CreateTemplateEventDto[];
}

export interface TemplateDynamicFieldResponseDto {
  id: number;
  orden: number;
  etiqueta: string;
  sourceField: string | null;
  defaultValue: string | null;
  required: boolean;
}

export interface TemplateEventResponseDto {
  id: number;
  orderEvent: number;
  description: string;
}

export interface TemplateResponseDto {
  id: number;
  producto: string;
  tipoEndoso: string;
  eventDescription: string;
  dynamicFields: TemplateDynamicFieldResponseDto[];
  events: TemplateEventResponseDto[];
}
