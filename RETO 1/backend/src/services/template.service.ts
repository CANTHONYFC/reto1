import { isUniqueViolationError } from '../config/error-handler';
import { DOMAIN_ERRORS } from '../constants/messages';
import {
  CreateTemplateInputDto,
  TemplateResponseDto,
} from '../entities/template.dto';
import { TemplateMapper } from '../mappers/template.mapper';
import { ITemplateManager } from '../repositories/template-repository.interface';

export class DuplicateTemplateError extends Error {
  public readonly statusCode = 409;

  constructor(producto: string, tipoEndoso: string) {
    super(DOMAIN_ERRORS.duplicateTemplate(producto, tipoEndoso));
    this.name = 'DuplicateTemplateError';
  }
}

export class InvalidTemplateError extends Error {
  public readonly statusCode = 400;
  public readonly details: string[];

  constructor(details: string[]) {
    super(details.join(' '));
    this.name = 'InvalidTemplateError';
    this.details = details;
  }
}

const normalizeKey = (value: string): string => value.trim().toLowerCase();

const findDuplicateNumbers = (values: number[]): number[] => {
  const seen = new Set<number>();
  const duplicates = new Set<number>();
  for (const value of values) {
    if (seen.has(value)) {
      duplicates.add(value);
    } else {
      seen.add(value);
    }
  }
  return Array.from(duplicates);
};

const findDuplicateNormalizedStrings = (values: string[]): string[] => {
  const seen = new Map<string, string>();
  const duplicates = new Set<string>();
  for (const value of values) {
    const key = normalizeKey(value);
    if (seen.has(key)) {
      duplicates.add(value.trim());
    } else {
      seen.set(key, value.trim());
    }
  }
  return Array.from(duplicates);
};

export class TemplateService {
  constructor(
    private readonly templateManager: ITemplateManager,
    private readonly mapper: TemplateMapper,
  ) {}

  async listTemplates(): Promise<TemplateResponseDto[]> {
    const templates = await this.templateManager.findAll();
    return this.mapper.toResponseList(templates);
  }

  async createTemplate(
    input: CreateTemplateInputDto,
  ): Promise<TemplateResponseDto> {
    this.validateTemplateUniqueness(input);

    const existing = await this.templateManager.findByProductoAndTipoEndoso(
      input.producto,
      input.tipoEndoso,
    );

    if (existing) {
      throw new DuplicateTemplateError(input.producto, input.tipoEndoso);
    }

    try {
      const created = await this.templateManager.createWithDetails(input);
      return this.mapper.toResponseDto(created);
    } catch (error) {
      if (isUniqueViolationError(error)) {
        throw new DuplicateTemplateError(input.producto, input.tipoEndoso);
      }
      throw error;
    }
  }

  private validateTemplateUniqueness(input: CreateTemplateInputDto): void {
    const errors: string[] = [];

    const duplicateOrdenes = findDuplicateNumbers(
      input.dynamicFields.map((field) => field.orden),
    );
    if (duplicateOrdenes.length > 0) {
      errors.push(DOMAIN_ERRORS.duplicateDynamicFieldOrden(duplicateOrdenes));
    }

    const duplicateEtiquetas = findDuplicateNormalizedStrings(
      input.dynamicFields.map((field) => field.etiqueta),
    );
    if (duplicateEtiquetas.length > 0) {
      errors.push(
        DOMAIN_ERRORS.duplicateDynamicFieldEtiqueta(duplicateEtiquetas),
      );
    }

    const duplicateEventOrders = findDuplicateNumbers(
      input.events.map((event) => event.orderEvent),
    );
    if (duplicateEventOrders.length > 0) {
      errors.push(DOMAIN_ERRORS.duplicateEventOrder(duplicateEventOrders));
    }

    if (errors.length > 0) {
      throw new InvalidTemplateError(errors);
    }
  }
}
