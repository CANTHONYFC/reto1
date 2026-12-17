import {
  EndorseTranslateInputDto,
  EndorseTranslateOutputDto,
} from '../entities/endorse.dto';
import { Template } from '../entities/template.domain';

export class EndorseMapper {
  toCoreEndorse(
    input: EndorseTranslateInputDto,
    template: Template,
  ): EndorseTranslateOutputDto {
    const orderedDynamicFields = [...template.dynamicFields].sort(
      (a, b) => a.orden - b.orden,
    );
    const orderedEvents = [...template.events].sort(
      (a, b) => a.orderEvent - b.orderEvent,
    );

    const dynamicData = orderedDynamicFields.map((field) => {
      const sourceValue =
        field.sourceField !== null && field.sourceField !== undefined
          ? input[field.sourceField]
          : undefined;
      const resolvedValue = sourceValue ?? field.defaultValue ?? '';

      return {
        etiqueta: field.etiqueta,
        value: String(resolvedValue),
      };
    });

    const eventAppliedEntities = orderedEvents.map((event) => ({
      description: event.description,
      orderEvent: event.orderEvent,
    }));

    return {
      policyNumber: input.policyNumber,
      idEnvio: input.idEnvio ?? '',
      financialPlansEntity: { description: input.frecuencia ?? '' },
      currency: { description: input.moneda ?? '' },
      productEntity: { description: input.producto ?? '' },
      eventEntity: {
        description: template.eventDescription,
        dynamicData,
      },
      eventAppliedEntities,
      riskUnitEntities: [
        {
          insuranceObjectEntities: [
            {
              insuranceObjectNumber: '1',
              coverageEntities: [],
              participationEntities: [],
            },
          ],
          plansEntity: { description: input.plan ?? '' },
          riskUnitNumber: '1',
        },
      ],
      participationEntities: [],
    };
  }
}
