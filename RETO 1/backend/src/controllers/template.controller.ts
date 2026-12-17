import { Request, ResponseObject, ResponseToolkit } from '@hapi/hapi';
import { HTTP_ERRORS } from '../constants/messages';
import { CreateTemplateInputDto } from '../entities/template.dto';
import {
  DuplicateTemplateError,
  InvalidTemplateError,
  TemplateService,
} from '../services/template.service';

export class TemplateController {
  constructor(private readonly templateService: TemplateService) {}

  list = async (
    _request: Request,
    h: ResponseToolkit,
  ): Promise<ResponseObject> => {
    const templates = await this.templateService.listTemplates();
    return h.response(templates).code(200);
  };

  create = async (
    request: Request,
    h: ResponseToolkit,
  ): Promise<ResponseObject> => {
    try {
      const payload = request.payload as CreateTemplateInputDto;
      const created = await this.templateService.createTemplate(payload);
      return h.response(created).code(201);
    } catch (error) {
      if (error instanceof InvalidTemplateError) {
        return h
          .response({
            statusCode: 400,
            error: HTTP_ERRORS.BAD_REQUEST,
            message: error.message,
            details: error.details,
          })
          .code(400);
      }
      if (error instanceof DuplicateTemplateError) {
        return h
          .response({
            statusCode: 409,
            error: HTTP_ERRORS.CONFLICT,
            message: error.message,
          })
          .code(409);
      }
      throw error;
    }
  };
}
