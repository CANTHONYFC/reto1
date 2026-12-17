import { Lifecycle, Request } from '@hapi/hapi';
import { HTTP_ERRORS, SYSTEM_ERRORS } from '../constants/messages';

export type ErrorLogger = (message: string, error: unknown) => void;

interface InspectableError {
  code?: unknown;
  errno?: unknown;
  message?: unknown;
  driverError?: unknown;
  cause?: unknown;
  errors?: unknown;
}

const DB_CONNECTION_CODES = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ETIMEDOUT',
  'ECONNRESET',
  'EPIPE',
  '57P01', // admin_shutdown
  '57014', // query_canceled (e.g. statement_timeout)
]);

const PG_CONNECTION_CLASS_REGEX = /^08[0-9A-Z]{3}$/;

const DB_TIMEOUT_OR_CONNECTION_PATTERNS = [
  /timeout/i,
  /timed out/i,
  /connection terminated/i,
  /canceling statement due to statement timeout/i,
  /connection is not established/i,
  /cannot connect/i,
];

const collectErrorNodes = (
  root: unknown,
  visited = new Set<unknown>(),
): InspectableError[] => {
  if (!root || typeof root !== 'object' || visited.has(root)) {
    return [];
  }
  visited.add(root);

  const node = root as InspectableError;
  const result: InspectableError[] = [node];

  if (node.driverError) {
    result.push(...collectErrorNodes(node.driverError, visited));
  }
  if (node.cause) {
    result.push(...collectErrorNodes(node.cause, visited));
  }
  if (Array.isArray(node.errors)) {
    for (const subError of node.errors) {
      result.push(...collectErrorNodes(subError, visited));
    }
  }

  return result;
};

export const isDatabaseConnectionError = (error: unknown): boolean => {
  const nodes = collectErrorNodes(error);

  return nodes.some((node) => {
    const code = typeof node.code === 'string' ? node.code : undefined;
    if (
      code &&
      (DB_CONNECTION_CODES.has(code) || PG_CONNECTION_CLASS_REGEX.test(code))
    ) {
      return true;
    }

    const message = typeof node.message === 'string' ? node.message : undefined;
    if (
      message &&
      DB_TIMEOUT_OR_CONNECTION_PATTERNS.some((pattern) => pattern.test(message))
    ) {
      return true;
    }

    return false;
  });
};

export const isUniqueViolationError = (error: unknown): boolean => {
  const nodes = collectErrorNodes(error);
  return nodes.some((node) => node.code === '23505');
};

const defaultLogger: ErrorLogger = (message, error) => {
  console.error(message, error);
};

export const createErrorPreResponseHandler = (
  logger: ErrorLogger = defaultLogger,
): Lifecycle.Method => {
  return (request: Request, h) => {
    const response = request.response;

    if (!('isBoom' in response) || !response.isBoom) {
      return h.continue;
    }

    const context = `[${request.method.toUpperCase()} ${request.path}]`;

    if (isDatabaseConnectionError(response)) {
      logger(`${context} Error de conexión/timeout con base de datos:`, response);
      return h
        .response({
          statusCode: 503,
          error: HTTP_ERRORS.SERVICE_UNAVAILABLE,
          message: SYSTEM_ERRORS.DATABASE_UNAVAILABLE,
        })
        .code(503);
    }

    if (isUniqueViolationError(response)) {
      logger(`${context} Violación de unicidad en base de datos:`, response);
      return h
        .response({
          statusCode: 409,
          error: HTTP_ERRORS.CONFLICT,
          message: SYSTEM_ERRORS.UNIQUE_VIOLATION,
        })
        .code(409);
    }

    // Dejar pasar errores HTTP 4xx propios de Hapi (ej. 404 de ruta inexistente o 400 JSON mal formado)
    if (response.output.statusCode < 500) {
      return h.continue;
    }

    logger(`${context} Error interno inesperado:`, response);
    return h
      .response({
        statusCode: 500,
        error: HTTP_ERRORS.INTERNAL_SERVER_ERROR,
        message: SYSTEM_ERRORS.INTERNAL_SERVER_ERROR,
      })
      .code(500);
  };
};
