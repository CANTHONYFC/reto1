import { Template } from '../entities/template.domain';
import { TemplateResponseDto } from '../entities/template.dto';

export class TemplateMapper {
  toResponseDto(template: Template): TemplateResponseDto {
    const dynamicFields = [...template.dynamicFields]
      .sort((a, b) => a.orden - b.orden)
      .map((field) => ({
        id: field.id,
        orden: field.orden,
        etiqueta: field.etiqueta,
        sourceField: field.sourceField,
        defaultValue: field.defaultValue,
        required: field.required,
      }));

    const events = [...template.events]
      .sort((a, b) => a.orderEvent - b.orderEvent)
      .map((event) => ({
        id: event.id,
        orderEvent: event.orderEvent,
        description: event.description,
      }));

    return {
      id: template.id,
      producto: template.producto,
      tipoEndoso: template.tipoEndoso,
      eventDescription: template.eventDescription,
      dynamicFields,
      events,
    };
  }

  toResponseList(templates: Template[]): TemplateResponseDto[] {
    return templates.map((template) => this.toResponseDto(template));
  }
}
