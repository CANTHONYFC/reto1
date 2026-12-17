export interface TemplateField {
  id: number;
  orden: number;
  etiqueta: string;
  sourceField: string | null;
  defaultValue: string | null;
  required: boolean;
}

export interface TemplateEventItem {
  id: number;
  orderEvent: number;
  description: string;
}

export interface Template {
  id: number;
  producto: string;
  tipoEndoso: string;
  eventDescription: string;
  dynamicFields: TemplateField[];
  events: TemplateEventItem[];
}
