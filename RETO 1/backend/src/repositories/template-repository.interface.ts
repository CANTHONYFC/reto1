import { Template } from '../entities/template.domain';
import { CreateTemplateInputDto } from '../entities/template.dto';

export interface ITemplateFinder {
  findByProductoAndTipoEndoso(
    producto: string,
    tipoEndoso: string,
  ): Promise<Template | null>;
}

export interface ITemplateManager extends ITemplateFinder {
  findAll(): Promise<Template[]>;
  createWithDetails(input: CreateTemplateInputDto): Promise<Template>;
}
