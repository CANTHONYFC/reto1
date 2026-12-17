import { Template } from '../src/entities/template.domain';
import { CreateTemplateInputDto } from '../src/entities/template.dto';
import { ITemplateManager } from '../src/repositories/template-repository.interface';

const normalizeKey = (value: string): string => value.trim().toLowerCase();

const createUniqueConstraintError = (
  constraint: string,
  detail: string,
): Error & { code: string; constraint: string } => {
  const uniqueError = new Error(
    `duplicate key value violates unique constraint "${constraint}" (${detail})`,
  ) as Error & { code: string; constraint: string };
  uniqueError.code = '23505';
  uniqueError.constraint = constraint;
  return uniqueError;
};

const cloneAndSortTemplate = (template: Template): Template => ({
  id: template.id,
  producto: template.producto,
  tipoEndoso: template.tipoEndoso,
  eventDescription: template.eventDescription,
  dynamicFields: [...template.dynamicFields]
    .sort((a, b) => a.orden - b.orden)
    .map((field) => ({ ...field })),
  events: [...template.events]
    .sort((a, b) => a.orderEvent - b.orderEvent)
    .map((event) => ({ ...event })),
});

export class InMemoryTemplateRepository implements ITemplateManager {
  private readonly store: Template[] = [];
  private nextTemplateId = 1;
  private nextFieldId = 1;
  private nextEventId = 1;

  constructor(initialTemplates: Template[] = []) {
    for (const template of initialTemplates) {
      this.store.push(cloneAndSortTemplate(template));
      if (template.id >= this.nextTemplateId) {
        this.nextTemplateId = template.id + 1;
      }
      for (const field of template.dynamicFields) {
        if (field.id >= this.nextFieldId) {
          this.nextFieldId = field.id + 1;
        }
      }
      for (const event of template.events) {
        if (event.id >= this.nextEventId) {
          this.nextEventId = event.id + 1;
        }
      }
    }
  }

  async findByProductoAndTipoEndoso(
    producto: string,
    tipoEndoso: string,
  ): Promise<Template | null> {
    const normalizedProducto = normalizeKey(producto);
    const normalizedTipoEndoso = normalizeKey(tipoEndoso);
    const found = this.store.find(
      (item) =>
        normalizeKey(item.producto) === normalizedProducto &&
        normalizeKey(item.tipoEndoso) === normalizedTipoEndoso,
    );
    return found ? cloneAndSortTemplate(found) : null;
  }

  async findAll(): Promise<Template[]> {
    return [...this.store]
      .sort((a, b) => a.id - b.id)
      .map((template) => cloneAndSortTemplate(template));
  }

  async createWithDetails(input: CreateTemplateInputDto): Promise<Template> {
    const normalizedProducto = normalizeKey(input.producto);
    const normalizedTipoEndoso = normalizeKey(input.tipoEndoso);

    const duplicate = this.store.some(
      (item) =>
        normalizeKey(item.producto) === normalizedProducto &&
        normalizeKey(item.tipoEndoso) === normalizedTipoEndoso,
    );

    if (duplicate) {
      throw createUniqueConstraintError(
        'uq_endorse_template_producto_tipo',
        `${input.producto}, ${input.tipoEndoso}`,
      );
    }

    const seenOrden = new Set<number>();
    const seenEtiqueta = new Set<string>();
    for (const field of input.dynamicFields) {
      if (seenOrden.has(field.orden)) {
        throw createUniqueConstraintError(
          'uq_template_dynamic_field_orden',
          `orden=${field.orden}`,
        );
      }
      seenOrden.add(field.orden);

      const normalizedEtiqueta = normalizeKey(field.etiqueta);
      if (seenEtiqueta.has(normalizedEtiqueta)) {
        throw createUniqueConstraintError(
          'uq_template_dynamic_field_etiqueta',
          `etiqueta=${field.etiqueta}`,
        );
      }
      seenEtiqueta.add(normalizedEtiqueta);
    }

    const seenOrderEvent = new Set<number>();
    for (const event of input.events) {
      if (seenOrderEvent.has(event.orderEvent)) {
        throw createUniqueConstraintError(
          'uq_template_event_order',
          `orderEvent=${event.orderEvent}`,
        );
      }
      seenOrderEvent.add(event.orderEvent);
    }

    const created: Template = {
      id: this.nextTemplateId++,
      producto: input.producto,
      tipoEndoso: input.tipoEndoso,
      eventDescription: input.eventDescription,
      dynamicFields: input.dynamicFields.map((field) => ({
        id: this.nextFieldId++,
        orden: field.orden,
        etiqueta: field.etiqueta,
        sourceField: field.sourceField ?? null,
        defaultValue: field.defaultValue ?? null,
        required: field.required ?? false,
      })),
      events: input.events.map((event) => ({
        id: this.nextEventId++,
        orderEvent: event.orderEvent,
        description: event.description,
      })),
    };

    this.store.push(cloneAndSortTemplate(created));
    return cloneAndSortTemplate(created);
  }
}
