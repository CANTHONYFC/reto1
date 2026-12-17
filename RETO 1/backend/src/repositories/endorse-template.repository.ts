import { DataSource, Repository } from 'typeorm';
import { Template } from '../entities/template.domain';
import { CreateTemplateInputDto } from '../entities/template.dto';
import { EndorseTemplate } from '../models/EndorseTemplate';
import { TemplateDynamicField } from '../models/TemplateDynamicField';
import { TemplateEvent } from '../models/TemplateEvent';
import { ITemplateManager } from './template-repository.interface';

export class EndorseTemplateRepository implements ITemplateManager {
  private readonly repository: Repository<EndorseTemplate>;

  constructor(private readonly dataSource: DataSource) {
    this.repository = dataSource.getRepository(EndorseTemplate);
  }

  async findByProductoAndTipoEndoso(
    producto: string,
    tipoEndoso: string,
  ): Promise<Template | null> {
    const model = await this.repository
      .createQueryBuilder('template')
      .leftJoinAndSelect('template.dynamicFields', 'dynamicField')
      .leftJoinAndSelect('template.events', 'event')
      .where('LOWER(TRIM(template.producto)) = LOWER(TRIM(:producto))', {
        producto,
      })
      .andWhere(
        'LOWER(TRIM(template.tipoEndoso)) = LOWER(TRIM(:tipoEndoso))',
        { tipoEndoso },
      )
      .orderBy('dynamicField.orden', 'ASC')
      .addOrderBy('event.orderEvent', 'ASC')
      .getOne();

    return model ? this.toDomain(model) : null;
  }

  async findAll(): Promise<Template[]> {
    const models = await this.repository
      .createQueryBuilder('template')
      .leftJoinAndSelect('template.dynamicFields', 'dynamicField')
      .leftJoinAndSelect('template.events', 'event')
      .orderBy('template.id', 'ASC')
      .addOrderBy('dynamicField.orden', 'ASC')
      .addOrderBy('event.orderEvent', 'ASC')
      .getMany();

    return models.map((model) => this.toDomain(model));
  }

  async createWithDetails(input: CreateTemplateInputDto): Promise<Template> {
    const savedModel = await this.dataSource.transaction(async (manager) => {
      const templateRepo = manager.getRepository(EndorseTemplate);
      const fieldRepo = manager.getRepository(TemplateDynamicField);
      const eventRepo = manager.getRepository(TemplateEvent);

      const template = templateRepo.create({
        producto: input.producto,
        tipoEndoso: input.tipoEndoso,
        eventDescription: input.eventDescription,
      });
      const savedTemplate = await templateRepo.save(template);

      const fields = input.dynamicFields.map((field) =>
        fieldRepo.create({
          templateId: savedTemplate.id,
          orden: field.orden,
          etiqueta: field.etiqueta,
          sourceField: field.sourceField ?? null,
          defaultValue: field.defaultValue ?? null,
          required: field.required ?? false,
        }),
      );
      const savedFields = await fieldRepo.save(fields);

      const events = input.events.map((event) =>
        eventRepo.create({
          templateId: savedTemplate.id,
          orderEvent: event.orderEvent,
          description: event.description,
        }),
      );
      const savedEvents = await eventRepo.save(events);

      savedTemplate.dynamicFields = savedFields;
      savedTemplate.events = savedEvents;

      return savedTemplate;
    });

    return this.toDomain(savedModel);
  }

  private toDomain(model: EndorseTemplate): Template {
    return {
      id: model.id,
      producto: model.producto,
      tipoEndoso: model.tipoEndoso,
      eventDescription: model.eventDescription,
      dynamicFields: [...(model.dynamicFields ?? [])]
        .sort((a, b) => a.orden - b.orden)
        .map((field) => ({
          id: field.id,
          orden: field.orden,
          etiqueta: field.etiqueta,
          sourceField: field.sourceField,
          defaultValue: field.defaultValue,
          required: Boolean(field.required),
        })),
      events: [...(model.events ?? [])]
        .sort((a, b) => a.orderEvent - b.orderEvent)
        .map((event) => ({
          id: event.id,
          orderEvent: event.orderEvent,
          description: event.description,
        })),
    };
  }
}
