import { Server } from '@hapi/hapi';
import { PostgresConnectionOptions } from 'typeorm/driver/postgres/PostgresConnectionOptions';
import { createDataSource } from '../src/config/database';
import { AuthConfig } from '../src/config/env';
import { ErrorLogger } from '../src/config/error-handler';
import { HTTP_ERRORS, SYSTEM_ERRORS } from '../src/constants/messages';
import { ITemplateManager } from '../src/repositories/template-repository.interface';
import { createServer } from '../src/server';

const TEST_AUTH: AuthConfig = {
  jwtSecret: 'test-jwt-secret-key-32-characters-long',
  jwtExpiresInSec: 3600,
  user: 'admin',
  password: 'TestPassword123!',
};

const makeCodedError = (
  message: string,
  code?: string,
  driverError?: Record<string, unknown>,
): Error => {
  const err = new Error(message) as Error & {
    code?: string;
    driverError?: Record<string, unknown>;
  };
  if (code) err.code = code;
  if (driverError) err.driverError = driverError;
  return err;
};

describe('Manejador central de errores de BD (onPreResponse) y timeouts', () => {
  let server: Server;
  let bearerHeader: string;
  let nextError: Error | null = null;
  const loggerMock: jest.MockedFunction<ErrorLogger> = jest.fn();

  const failingRepository: ITemplateManager = {
    async findByProductoAndTipoEndoso() {
      if (nextError) throw nextError;
      return null;
    },
    async findAll() {
      if (nextError) throw nextError;
      return [];
    },
    async createWithDetails() {
      if (nextError) throw nextError;
      throw new Error('not implemented');
    },
  };

  beforeAll(async () => {
    server = await createServer({
      templateRepository: failingRepository,
      port: 0,
      corsOrigin: 'http://localhost:5173',
      authConfig: TEST_AUTH,
      errorLogger: loggerMock,
    });

    const tokenRes = await server.inject({
      method: 'POST',
      url: '/v1/auth/token',
      payload: {
        username: TEST_AUTH.user,
        password: TEST_AUTH.password,
      },
    });
    const { accessToken } = tokenRes.result as { accessToken: string };
    bearerHeader = `Bearer ${accessToken}`;
  });

  afterAll(async () => {
    await server.stop();
  });

  beforeEach(() => {
    nextError = null;
    loggerMock.mockClear();
  });

  const connectionErrorCases: Array<[string, () => Error]> = [
    [
      'ECONNREFUSED',
      () => makeCodedError('connect ECONNREFUSED 10.0.0.5:5432', 'ECONNREFUSED'),
    ],
    [
      'ENOTFOUND',
      () => makeCodedError('getaddrinfo ENOTFOUND db-internal', 'ENOTFOUND'),
    ],
    [
      'EAI_AGAIN',
      () => makeCodedError('getaddrinfo EAI_AGAIN db-internal', 'EAI_AGAIN'),
    ],
    [
      'ETIMEDOUT',
      () => makeCodedError('connect ETIMEDOUT 10.0.0.5:5432', 'ETIMEDOUT'),
    ],
    [
      'timeout en mensaje del driver',
      () => makeCodedError('Connection terminated due to connection timeout'),
    ],
    [
      'código PostgreSQL 08006 (clase 08xxx) en driverError',
      () =>
        makeCodedError('QueryFailedError: connection failure', undefined, {
          code: '08006',
          detail: 'secret internal detail',
        }),
    ],
    [
      'código PostgreSQL 57P01 (admin_shutdown)',
      () =>
        makeCodedError(
          'terminating connection due to administrator command',
          undefined,
          { code: '57P01' },
        ),
    ],
    [
      'código PostgreSQL 57014 (statement_timeout)',
      () =>
        makeCodedError(
          'canceling statement due to statement timeout',
          undefined,
          { code: '57014' },
        ),
    ],
    [
      'AggregateError conteniendo ECONNREFUSED',
      () =>
        new AggregateError(
          [makeCodedError('connect ECONNREFUSED ::1:5432', 'ECONNREFUSED')],
          'Aggregate connection failure',
        ),
    ],
  ];

  test.each(connectionErrorCases)(
    'debe responder 503 genérico y loguear el error real ante %s',
    async (_label, buildError) => {
      nextError = buildError();

      const response = await server.inject({
        method: 'GET',
        url: '/v1/templates',
        headers: { authorization: bearerHeader },
      });

      expect(response.statusCode).toBe(503);
      expect(response.result).toEqual({
        statusCode: 503,
        error: HTTP_ERRORS.SERVICE_UNAVAILABLE,
        message: SYSTEM_ERRORS.DATABASE_UNAVAILABLE,
      });
      expect(JSON.stringify(response.result)).not.toContain('10.0.0.5');
      expect(JSON.stringify(response.result)).not.toContain('db-internal');
      expect(JSON.stringify(response.result)).not.toContain('secret');
      expect(loggerMock).toHaveBeenCalledTimes(1);
    },
  );

  it('debe responder 409 genérico si escapa una violación de unicidad 23505 sin resolver', async () => {
    nextError = makeCodedError(
      'duplicate key value violates unique constraint "uq_endorse_template_producto_tipo"',
      undefined,
      { code: '23505' },
    );

    const response = await server.inject({
      method: 'POST',
      url: '/v1/endorse/translate',
      headers: { authorization: bearerHeader },
      payload: {
        policyNumber: '08200000049',
        producto: 'Rumbo',
        tipoEndoso: 'CambioFrecuencia',
      },
    });

    expect(response.statusCode).toBe(409);
    expect(response.result).toEqual({
      statusCode: 409,
      error: HTTP_ERRORS.CONFLICT,
      message: SYSTEM_ERRORS.UNIQUE_VIOLATION,
    });
    expect(loggerMock).toHaveBeenCalledTimes(1);
  });

  it('debe responder 500 genérico ante errores inesperados sin exponer detalles internos', async () => {
    nextError = new Error('SQL syntax error near secret_table password=123');

    const response = await server.inject({
      method: 'GET',
      url: '/v1/templates',
      headers: { authorization: bearerHeader },
    });

    expect(response.statusCode).toBe(500);
    expect(response.result).toEqual({
      statusCode: 500,
      error: HTTP_ERRORS.INTERNAL_SERVER_ERROR,
      message: SYSTEM_ERRORS.INTERNAL_SERVER_ERROR,
    });
    expect(JSON.stringify(response.result)).not.toContain('secret_table');
    expect(JSON.stringify(response.result)).not.toContain('password=123');
    expect(loggerMock).toHaveBeenCalledTimes(1);
  });

  it('no debe alterar respuestas 404 propias de Hapi para rutas inexistentes', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/ruta-que-no-existe',
      headers: { authorization: bearerHeader },
    });

    expect(response.statusCode).toBe(404);
    expect(loggerMock).not.toHaveBeenCalled();
  });

  it('debe configurar connectTimeoutMS y statement_timeout en el DataSource', () => {
    const ds = createDataSource();
    const options = ds.options as PostgresConnectionOptions;

    expect(options.connectTimeoutMS).toBeGreaterThan(0);
    expect(
      (options.extra as { statement_timeout?: number })?.statement_timeout,
    ).toBeGreaterThan(0);
  });

  it('debe documentar la respuesta 503 en Swagger para todos los endpoints con BD', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/swagger.json',
    });

    expect(response.statusCode).toBe(200);
    const spec = response.result as {
      paths: Record<
        string,
        Record<string, { responses: Record<string, { description?: string }> }>
      >;
    };

    expect(
      spec.paths['/v1/endorse/translate']?.post?.responses['503']?.description,
    ).toBeDefined();
    expect(
      spec.paths['/endorse/translate']?.post?.responses['503']?.description,
    ).toBeDefined();
    expect(
      spec.paths['/v1/templates']?.get?.responses['503']?.description,
    ).toBeDefined();
    expect(
      spec.paths['/v1/templates']?.post?.responses['503']?.description,
    ).toBeDefined();
  });
});
