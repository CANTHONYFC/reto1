import { DOMAIN_ERRORS } from '../constants/messages';
import {
  EndorseTranslateInputDto,
  EndorseTranslateOutputDto,
} from '../entities/endorse.dto';
import { Template } from '../entities/template.domain';
import { EndorseMapper } from '../mappers/endorse.mapper';
import { ITemplateFinder } from '../repositories/template-repository.interface';

export class TemplateNotFoundError extends Error {
  public readonly statusCode = 404;

  constructor(producto: string, tipoEndoso: string) {
    super(DOMAIN_ERRORS.templateNotFound(producto, tipoEndoso));
    this.name = 'TemplateNotFoundError';
  }
}

export class UnprocessableTemplateError extends Error {
  public readonly statusCode = 422;
  public readonly missingFields?: string[];

  constructor(message: string, missingFields?: string[]) {
    super(message);
    this.name = 'UnprocessableTemplateError';
    this.missingFields = missingFields;
  }
}

const isMissingInputValue = (value: unknown): boolean => {
  if (value === undefined || value === null) {
    return true;
  }
  if (typeof value === 'string' && value.trim() === '') {
    return true;
  }
  return false;
};

export class EndorseService {
  constructor(
    private readonly templateFinder: ITemplateFinder,
    private readonly mapper: EndorseMapper,
  ) {}

  async translate(
    input: EndorseTranslateInputDto,
  ): Promise<EndorseTranslateOutputDto> {
    const template = await this.templateFinder.findByProductoAndTipoEndoso(
      input.producto,
      input.tipoEndoso,
    );

    if (!template) {
      throw new TemplateNotFoundError(input.producto, input.tipoEndoso);
    }

    this.validateTemplateAndRequiredFields(input, template);

    return this.mapper.toCoreEndorse(input, template);
  }

  private validateTemplateAndRequiredFields(
    input: EndorseTranslateInputDto,
    template: Template,
  ): void {
    const { dynamicFields, events } = template;

    if (dynamicFields.length === 0 || events.length === 0) {
      throw new UnprocessableTemplateError(
        DOMAIN_ERRORS.incompleteTemplate(template.producto, template.tipoEndoso),
      );
    }

    const orderedFields = [...dynamicFields].sort((a, b) => a.orden - b.orden);
    const missingFields: string[] = [];

    for (const field of orderedFields) {
      if (!field.required) {
        continue;
      }

      const hasDefaultValue =
        field.defaultValue !== null && field.defaultValue !== undefined;
      if (hasDefaultValue) {
        continue;
      }

      const inputValue = field.sourceField ? input[field.sourceField] : undefined;
      if (isMissingInputValue(inputValue)) {
        missingFields.push(field.sourceField ?? field.etiqueta);
      }
    }

    if (missingFields.length > 0) {
      throw new UnprocessableTemplateError(
        DOMAIN_ERRORS.missingRequiredFields(missingFields),
        missingFields,
      );
    }
  }
}
