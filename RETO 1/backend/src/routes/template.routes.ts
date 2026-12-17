import { ServerRoute } from '@hapi/hapi';
import Joi from 'joi';
import { VALIDATION_MESSAGES } from '../constants/messages';
import { TEMPLATE_SWAGGER } from '../constants/swagger';
import { TemplateController } from '../controllers/template.controller';
import {
  optionalBoolean,
  optionalText,
  requiredPositiveInt,
  requiredText,
  validationFailAction,
} from './validation.helpers';

const { fields, list, create } = TEMPLATE_SWAGGER;

const templateDynamicFieldInputSchema = Joi.object({
  orden: requiredPositiveInt(fields.dynamicField.orden),
  etiqueta: requiredText(fields.dynamicField.etiqueta),
  sourceField: optionalText(fields.dynamicField.sourceField, {
    strict: true,
    allowEmpty: false,
    allowNull: true,
    defaultNull: true,
    noWhitespaceOnly: true,
  }),
  defaultValue: optionalText(fields.dynamicField.defaultValue, {
    strict: true,
    allowEmpty: true,
    allowNull: true,
    defaultNull: true,
  }),
  required: optionalBoolean(fields.dynamicField.required, false),
}).label(create.dynamicFieldLabel);

const templateEventInputSchema = Joi.object({
  orderEvent: requiredPositiveInt(fields.event.orderEvent),
  description: requiredText(fields.event.description),
}).label(create.eventLabel);

export const createTemplatePayloadSchema = Joi.object({
  producto: requiredText(fields.producto),
  tipoEndoso: requiredText(fields.tipoEndoso),
  eventDescription: requiredText(fields.eventDescription),
  dynamicFields: Joi.array()
    .items(templateDynamicFieldInputSchema)
    .min(1)
    .unique('orden')
    .custom((items: Array<{ etiqueta?: unknown }>, helpers) => {
      const seenEtiquetas = new Set<string>();
      for (const item of items) {
        if (typeof item?.etiqueta !== 'string') {
          continue;
        }
        const normalized = item.etiqueta.trim().toLowerCase();
        if (seenEtiquetas.has(normalized)) {
          return helpers.error('array.uniqueEtiqueta');
        }
        seenEtiquetas.add(normalized);
      }
      return items;
    }, 'unique etiqueta validation')
    .required()
    .description(fields.dynamicFields.description)
    .example(fields.dynamicFields.example)
    .messages({
      'any.required': VALIDATION_MESSAGES.REQUIRED,
      'array.min': VALIDATION_MESSAGES.ARRAY_MIN,
      'array.unique': VALIDATION_MESSAGES.ARRAY_UNIQUE_ORDEN,
      'array.uniqueEtiqueta': VALIDATION_MESSAGES.ARRAY_UNIQUE_ETIQUETA,
    }),
  events: Joi.array()
    .items(templateEventInputSchema)
    .min(1)
    .unique('orderEvent')
    .required()
    .description(fields.events.description)
    .example(fields.events.example)
    .messages({
      'any.required': VALIDATION_MESSAGES.REQUIRED,
      'array.min': VALIDATION_MESSAGES.ARRAY_MIN,
      'array.unique': VALIDATION_MESSAGES.ARRAY_UNIQUE_ORDER_EVENT,
    }),
})
  .required()
  .label(create.payloadLabel)
  .description(create.payloadDescription)
  .messages({
    'object.base': VALIDATION_MESSAGES.OBJECT_BASE,
  });

const templateResponseSchema = Joi.object({
  id: Joi.number().integer().example(1),
  producto: Joi.string().example('Rumbo'),
  tipoEndoso: Joi.string().example('CambioFrecuencia'),
  eventDescription: Joi.string().example('SolicitarEndoso'),
  dynamicFields: Joi.array().items(
    Joi.object({
      id: Joi.number().integer().example(1),
      orden: Joi.number().integer().example(1),
      etiqueta: Joi.string().example('ProductosVida'),
      sourceField: Joi.string().allow(null).example('producto'),
      defaultValue: Joi.string().allow('', null).example(null),
      required: Joi.boolean().example(true),
    }),
  ),
  events: Joi.array().items(
    Joi.object({
      id: Joi.number().integer().example(1),
      orderEvent: Joi.number().integer().example(1),
      description: Joi.string().example('SolicitarEndoso'),
    }),
  ),
}).label(create.responseLabel);

export const createTemplateRoutes = (
  controller: TemplateController,
): ServerRoute[] => [
  {
    method: 'GET',
    path: '/v1/templates',
    options: {
      tags: [...TEMPLATE_SWAGGER.tags],
      description: list.description,
      notes: [...list.notes],
      plugins: {
        'hapi-swagger': {
          responses: {
            200: {
              description: list.responseDescription,
              schema: Joi.array()
                .items(templateResponseSchema)
                .label(list.responseLabel),
            },
            401: { description: list.responses[401] },
            503: { description: list.responses[503] },
          },
        },
      },
    },
    handler: controller.list,
  },
  {
    method: 'POST',
    path: '/v1/templates',
    options: {
      tags: [...TEMPLATE_SWAGGER.tags],
      description: create.description,
      notes: [...create.notes],
      plugins: {
        'hapi-swagger': {
          responses: {
            201: {
              description: create.responses[201],
              schema: templateResponseSchema,
            },
            400: { description: create.responses[400] },
            401: { description: create.responses[401] },
            409: { description: create.responses[409] },
            503: { description: create.responses[503] },
          },
        },
      },
      validate: {
        payload: createTemplatePayloadSchema,
        options: { abortEarly: false },
        failAction: validationFailAction,
      },
    },
    handler: controller.create,
  },
];
