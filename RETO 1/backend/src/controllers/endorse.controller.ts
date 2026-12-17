import { Request, ResponseObject, ResponseToolkit } from '@hapi/hapi';
import { HTTP_ERRORS } from '../constants/messages';
import { EndorseTranslateInputDto } from '../entities/endorse.dto';
import {
  EndorseService,
  TemplateNotFoundError,
  UnprocessableTemplateError,
} from '../services/endorse.service';

export class EndorseController {
  constructor(private readonly endorseService: EndorseService) {}

  translate = async (
    request: Request,
    h: ResponseToolkit,
  ): Promise<ResponseObject> => {
    try {
      const payload = request.payload as EndorseTranslateInputDto;
      const result = await this.endorseService.translate(payload);
      return h.response(result).code(200);
    } catch (error) {
      if (error instanceof TemplateNotFoundError) {
        return h
          .response({
            statusCode: 404,
            error: HTTP_ERRORS.NOT_FOUND,
            message: error.message,
          })
          .code(404);
      }

      if (error instanceof UnprocessableTemplateError) {
        return h
          .response({
            statusCode: 422,
            error: HTTP_ERRORS.UNPROCESSABLE_ENTITY,
            message: error.message,
            ...(error.missingFields ? { missingFields: error.missingFields } : {}),
          })
          .code(422);
      }

      throw error;
    }
  };
}
