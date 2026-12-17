import { RouteOptions, ServerRoute } from '@hapi/hapi';
import Joi from 'joi';
import { VALIDATION_MESSAGES } from '../constants/messages';
import { ENDORSE_SWAGGER } from '../constants/swagger';
import { EndorseController } from '../controllers/endorse.controller';
import {
  optionalDate,
  optionalNumber,
  optionalText,
  requiredText,
  validationFailAction,
} from './validation.helpers';

const { fields } = ENDORSE_SWAGGER;

export const endorseTranslatePayloadSchema = Joi.object({
  policyNumber: requiredText(fields.policyNumber),
  producto: requiredText(fields.producto),
  tipoEndoso: requiredText(fields.tipoEndoso),
  idEnvio: optionalNumber(fields.idEnvio),
  frecuencia: optionalText(fields.frecuencia),
  plan: optionalText(fields.plan),
  moneda: optionalText(fields.moneda),
  usuario: optionalText(fields.usuario),
  fechaSolicitud: optionalDate(fields.fechaSolicitud),
  fechaCliente: optionalDate(fields.fechaCliente),
  fechaEfectiva: optionalDate(fields.fechaEfectiva),
})
  .unknown(true)
  .required()
  .label(ENDORSE_SWAGGER.payloadLabel)
  .description(ENDORSE_SWAGGER.payloadDescription)
  .messages({
    'object.base': VALIDATION_MESSAGES.OBJECT_BASE,
  });

const buildTranslateOptions = (description: string): RouteOptions => ({
  tags: [...ENDORSE_SWAGGER.tags],
  description,
  notes: [...ENDORSE_SWAGGER.notes],
  plugins: {
    'hapi-swagger': {
      responses: ENDORSE_SWAGGER.responses,
    },
  },
  validate: {
    payload: endorseTranslatePayloadSchema,
    options: { abortEarly: false },
    failAction: validationFailAction,
  },
});

export const createEndorseRoutes = (
  controller: EndorseController,
): ServerRoute[] => [
  {
    method: 'POST',
    path: '/v1/endorse/translate',
    options: buildTranslateOptions(ENDORSE_SWAGGER.description),
    handler: controller.translate,
  },
  {
    method: 'POST',
    path: '/endorse/translate',
    options: buildTranslateOptions(ENDORSE_SWAGGER.aliasDescription),
    handler: controller.translate,
  },
];
