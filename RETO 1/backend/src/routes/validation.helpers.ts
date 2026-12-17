import { Lifecycle } from '@hapi/hapi';
import Joi from 'joi';
import { HTTP_ERRORS, VALIDATION_MESSAGES } from '../constants/messages';

export interface FieldDoc<T = string> {
  readonly description: string;
  readonly example: T;
}

export interface OptionalTextOptions {
  strict?: boolean;
  allowEmpty?: boolean;
  allowNull?: boolean;
  defaultNull?: boolean;
  noWhitespaceOnly?: boolean;
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const requiredText = (doc: FieldDoc<string>): Joi.StringSchema =>
  Joi.string()
    .strict()
    .min(1)
    .pattern(/\S/)
    .required()
    .description(doc.description)
    .example(doc.example)
    .messages({
      'any.required': VALIDATION_MESSAGES.REQUIRED,
      'string.base': VALIDATION_MESSAGES.STRING_BASE,
      'string.empty': VALIDATION_MESSAGES.STRING_EMPTY,
      'string.min': VALIDATION_MESSAGES.STRING_EMPTY,
      'string.pattern.base': VALIDATION_MESSAGES.STRING_WHITESPACE_ONLY,
    });

export const optionalText = (
  doc: FieldDoc<string | null>,
  options: OptionalTextOptions = {},
): Joi.StringSchema => {
  const {
    strict = false,
    allowEmpty = true,
    allowNull = false,
    defaultNull = false,
    noWhitespaceOnly = false,
  } = options;

  let schema = Joi.string();
  if (strict) schema = schema.strict();
  if (!allowEmpty) schema = schema.min(1);
  if (noWhitespaceOnly) schema = schema.pattern(/\S/);
  if (allowEmpty) schema = schema.allow('');
  if (allowNull) schema = schema.allow(null);
  schema = schema.optional();
  if (defaultNull) schema = schema.default(null);

  return schema
    .description(doc.description)
    .example(doc.example)
    .messages({
      'string.base': VALIDATION_MESSAGES.STRING_BASE,
      'string.empty': VALIDATION_MESSAGES.STRING_EMPTY,
      'string.min': VALIDATION_MESSAGES.STRING_EMPTY,
      'string.pattern.base': VALIDATION_MESSAGES.STRING_WHITESPACE_ONLY,
    });
};

export const optionalDate = (doc: FieldDoc<string>): Joi.StringSchema =>
  Joi.string()
    .strict()
    .pattern(ISO_DATE_PATTERN)
    .allow('')
    .optional()
    .description(doc.description)
    .example(doc.example)
    .messages({
      'string.base': VALIDATION_MESSAGES.STRING_BASE,
      'string.pattern.base': VALIDATION_MESSAGES.DATE_FORMAT,
    });

export const optionalNumber = (doc: FieldDoc<number>): Joi.NumberSchema =>
  Joi.number()
    .strict()
    .optional()
    .description(doc.description)
    .example(doc.example)
    .messages({
      'number.base': VALIDATION_MESSAGES.NUMBER_BASE,
    });

export const requiredPositiveInt = (doc: FieldDoc<number>): Joi.NumberSchema =>
  Joi.number()
    .integer()
    .min(1)
    .strict()
    .required()
    .description(doc.description)
    .example(doc.example)
    .messages({
      'any.required': VALIDATION_MESSAGES.REQUIRED,
      'number.base': VALIDATION_MESSAGES.NUMBER_INTEGER,
      'number.integer': VALIDATION_MESSAGES.NUMBER_INTEGER,
      'number.min': VALIDATION_MESSAGES.NUMBER_MIN,
    });

export const optionalBoolean = (
  doc: FieldDoc<boolean>,
  defaultValue = false,
): Joi.BooleanSchema =>
  Joi.boolean()
    .strict()
    .optional()
    .default(defaultValue)
    .description(doc.description)
    .example(doc.example)
    .messages({
      'boolean.base': VALIDATION_MESSAGES.BOOLEAN_BASE,
    });

export const validationFailAction: Lifecycle.FailAction = (_request, h, err) => {
  const details = Joi.isError(err)
    ? err.details.map((detail) => detail.message)
    : [err?.message ?? VALIDATION_MESSAGES.INVALID_INPUT];

  return h
    .response({
      statusCode: 400,
      error: HTTP_ERRORS.BAD_REQUEST,
      message: details.join(' '),
      details,
    })
    .code(400)
    .takeover();
};
