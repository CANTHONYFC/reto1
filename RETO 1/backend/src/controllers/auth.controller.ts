import { Request, ResponseObject, ResponseToolkit } from '@hapi/hapi';
import { HTTP_ERRORS } from '../constants/messages';
import { AuthTokenRequestDto } from '../entities/auth.dto';
import { AuthService, InvalidCredentialsError } from '../services/auth.service';

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  token = (request: Request, h: ResponseToolkit): ResponseObject => {
    try {
      const payload = request.payload as AuthTokenRequestDto;
      const result = this.authService.issueToken(payload);
      return h.response(result).code(200);
    } catch (error) {
      if (error instanceof InvalidCredentialsError) {
        return h
          .response({
            statusCode: 401,
            error: HTTP_ERRORS.UNAUTHORIZED,
            message: error.message,
          })
          .code(401);
      }
      throw error;
    }
  };
}
