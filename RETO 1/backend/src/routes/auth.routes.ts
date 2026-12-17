import { ServerRoute } from '@hapi/hapi';
import Joi from 'joi';
import { VALIDATION_MESSAGES } from '../constants/messages';
import { AUTH_SWAGGER } from '../constants/swagger';
import { AuthController } from '../controllers/auth.controller';
import { requiredText, validationFailAction } from './validation.helpers';

const { fields } = AUTH_SWAGGER;

export const authTokenPayloadSchema = Joi.object({
  username: requiredText(fields.username),
  password: requiredText(fields.password),
})
  .required()
  .label(AUTH_SWAGGER.payloadLabel)
  .description(AUTH_SWAGGER.payloadDescription)
  .messages({
    'object.base': VALIDATION_MESSAGES.OBJECT_BASE,
  });

const authTokenResponseSchema = Joi.object({
  accessToken: Joi.string().example('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'),
  tokenType: Joi.string().valid('Bearer').example('Bearer'),
  expiresIn: Joi.number().integer().example(3600),
}).label(AUTH_SWAGGER.responseLabel);

export const createAuthRoutes = (controller: AuthController): ServerRoute[] => [
  {
    method: 'POST',
    path: '/v1/auth/token',
    options: {
      auth: false,
      tags: [...AUTH_SWAGGER.tags],
      description: AUTH_SWAGGER.description,
      notes: [...AUTH_SWAGGER.notes],
      plugins: {
        'hapi-swagger': {
          security: [],
          responses: {
            200: {
              description: AUTH_SWAGGER.responses[200],
              schema: authTokenResponseSchema,
            },
            400: { description: AUTH_SWAGGER.responses[400] },
            401: { description: AUTH_SWAGGER.responses[401] },
          },
        },
      },
      validate: {
        payload: authTokenPayloadSchema,
        options: { abortEarly: false },
        failAction: validationFailAction,
      },
    },
    handler: controller.token,
  },
];
