export const HTTP_ERRORS = {
  BAD_REQUEST: 'Bad Request',
  UNAUTHORIZED: 'Unauthorized',
  NOT_FOUND: 'Not Found',
  CONFLICT: 'Conflict',
  UNPROCESSABLE_ENTITY: 'Unprocessable Entity',
  INTERNAL_SERVER_ERROR: 'Internal Server Error',
  SERVICE_UNAVAILABLE: 'Service Unavailable',
} as const;

export const VALIDATION_MESSAGES = {
  OBJECT_BASE: 'El cuerpo de la petición debe ser un objeto JSON válido.',
  INVALID_INPUT: 'Entrada inválida.',
  REQUIRED: 'El campo "{{#label}}" es obligatorio.',
  STRING_BASE: 'El campo "{{#label}}" debe ser un texto (string).',
  STRING_EMPTY: 'El campo "{{#label}}" no puede estar vacío.',
  STRING_WHITESPACE_ONLY:
    'El campo "{{#label}}" no puede contener solo espacios.',
  DATE_FORMAT:
    'El campo "{{#label}}" debe tener formato AAAA-MM-DD (por ejemplo, 2025-08-27).',
  NUMBER_BASE: 'El campo "{{#label}}" debe ser un número.',
  NUMBER_INTEGER: 'El campo "{{#label}}" debe ser un número entero.',
  NUMBER_MIN: 'El campo "{{#label}}" debe ser mayor o igual a {{#limit}}.',
  BOOLEAN_BASE: 'El campo "{{#label}}" debe ser booleano (true o false).',
  ARRAY_MIN: 'Debe incluir al menos un elemento en "{{#label}}".',
  ARRAY_UNIQUE_ORDEN:
    'Los valores de "orden" en "{{#label}}" no pueden repetirse.',
  ARRAY_UNIQUE_ETIQUETA:
    'Los valores de "etiqueta" en "{{#label}}" no pueden repetirse.',
  ARRAY_UNIQUE_ORDER_EVENT:
    'Los valores de "orderEvent" en "{{#label}}" no pueden repetirse.',
} as const;

export const DOMAIN_ERRORS = {
  invalidCredentials: 'Credenciales inválidas.',
  templateNotFound: (producto: string, tipoEndoso: string): string =>
    `No se encontró una plantilla de endoso para producto "${producto}" y tipoEndoso "${tipoEndoso}".`,
  duplicateTemplate: (producto: string, tipoEndoso: string): string =>
    `Ya existe una plantilla registrada para producto "${producto}" y tipoEndoso "${tipoEndoso}".`,
  duplicateDynamicFieldOrden: (ordenes: number[]): string =>
    `Los valores de "orden" en dynamicFields no pueden repetirse: ${ordenes.join(', ')}.`,
  duplicateDynamicFieldEtiqueta: (etiquetas: string[]): string =>
    `Las etiquetas en dynamicFields no pueden repetirse: ${etiquetas.join(', ')}.`,
  duplicateEventOrder: (orders: number[]): string =>
    `Los valores de "orderEvent" en events no pueden repetirse: ${orders.join(', ')}.`,
  incompleteTemplate: (producto: string, tipoEndoso: string): string =>
    `La plantilla para producto "${producto}" y tipoEndoso "${tipoEndoso}" tiene una configuración incompleta (sin campos dinámicos o sin eventos).`,
  missingRequiredFields: (missingFields: string[]): string =>
    `Faltan campos requeridos por la plantilla: ${missingFields.join(', ')}.`,
} as const;

export const SYSTEM_ERRORS = {
  DATABASE_UNAVAILABLE:
    'El servicio de base de datos no está disponible temporalmente. Intente nuevamente más tarde.',
  UNIQUE_VIOLATION: 'Ya existe un registro con los mismos datos únicos.',
  INTERNAL_SERVER_ERROR:
    'Ocurrió un error interno inesperado. Intente nuevamente más tarde.',
} as const;
