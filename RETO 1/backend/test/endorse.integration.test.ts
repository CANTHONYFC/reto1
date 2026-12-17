import { Server } from '@hapi/hapi';
import { AuthConfig } from '../src/config/env';
import { Template } from '../src/entities/template.domain';
import { createServer } from '../src/server';
import { InMemoryTemplateRepository } from './in-memory-template.repository';

const TEST_AUTH: AuthConfig = {
  jwtSecret: 'test-jwt-secret-key-32-characters-long',
  jwtExpiresInSec: 3600,
  user: 'admin',
  password: 'TestPassword123!',
};

const seededRumboTemplate: Template = {
  id: 1,
  producto: 'Rumbo',
  tipoEndoso: 'CambioFrecuencia',
  eventDescription: 'SolicitarEndoso',
  dynamicFields: [
    { id: 1, orden: 1, etiqueta: 'ProductosVida', sourceField: 'producto', defaultValue: null, required: true },
    { id: 2, orden: 2, etiqueta: 'NombreUsuario', sourceField: 'usuario', defaultValue: null, required: true },
    { id: 3, orden: 3, etiqueta: 'NumeroPolizaEndoso', sourceField: 'policyNumber', defaultValue: null, required: true },
    { id: 4, orden: 4, etiqueta: 'TipoEndosoPol', sourceField: null, defaultValue: 'Endoso Simple', required: false },
    { id: 5, orden: 5, etiqueta: 'ResponsableAtencion', sourceField: null, defaultValue: 'SAC', required: false },
    { id: 6, orden: 6, etiqueta: 'EndosoModifPrima', sourceField: null, defaultValue: 'Si', required: false },
    { id: 7, orden: 7, etiqueta: 'InicioVigenciaEndoso', sourceField: null, defaultValue: 'Default', required: false },
    { id: 8, orden: 8, etiqueta: 'TipoVigenciaEndoso', sourceField: null, defaultValue: '', required: false },
    { id: 9, orden: 9, etiqueta: 'EndososSimplesSACRumbo', sourceField: null, defaultValue: 'TES008', required: false },
    { id: 10, orden: 10, etiqueta: 'FechaSolicitud', sourceField: 'fechaSolicitud', defaultValue: null, required: true },
    { id: 11, orden: 11, etiqueta: 'FechaCliente', sourceField: 'fechaCliente', defaultValue: null, required: true },
    { id: 12, orden: 12, etiqueta: 'FechaEfectiva', sourceField: 'fechaEfectiva', defaultValue: null, required: true },
  ],
  events: [
    { id: 1, orderEvent: 1, description: 'SolicitarEndoso' },
    { id: 2, orderEvent: 2, description: 'AprobarEndoso' },
  ],
};

const incompleteTemplate: Template = {
  id: 99,
  producto: 'Incompleta',
  tipoEndoso: 'SinEventos',
  eventDescription: 'SolicitarEndoso',
  dynamicFields: [],
  events: [],
};

describe('Endorse translate (/v1 y alias), autenticación JWT, 422 y Swagger', () => {
  let server: Server;
  let bearerHeader: string;

  const originalPayload = {
    policyNumber: '08200000049',
    idEnvio: 5984,
    frecuencia: 'Semestral',
    tipoEndoso: 'CambioFrecuencia',
    producto: 'Rumbo',
    plan: 'PlanRumbo',
    moneda: 'Nuevo Sol',
    usuario: 'interface.servicios',
    fechaSolicitud: '2025-08-27',
    fechaCliente: '2025-08-27',
    fechaEfectiva: '2025-09-01',
  };

  const expectedOriginalOutput = {
    policyNumber: '08200000049',
    idEnvio: 5984,
    financialPlansEntity: { description: 'Semestral' },
    currency: { description: 'Nuevo Sol' },
    productEntity: { description: 'Rumbo' },
    eventEntity: {
      description: 'SolicitarEndoso',
      dynamicData: [
        { etiqueta: 'ProductosVida', value: 'Rumbo' },
        { etiqueta: 'NombreUsuario', value: 'interface.servicios' },
        { etiqueta: 'NumeroPolizaEndoso', value: '08200000049' },
        { etiqueta: 'TipoEndosoPol', value: 'Endoso Simple' },
        { etiqueta: 'ResponsableAtencion', value: 'SAC' },
        { etiqueta: 'EndosoModifPrima', value: 'Si' },
        { etiqueta: 'InicioVigenciaEndoso', value: 'Default' },
        { etiqueta: 'TipoVigenciaEndoso', value: '' },
        { etiqueta: 'EndososSimplesSACRumbo', value: 'TES008' },
        { etiqueta: 'FechaSolicitud', value: '2025-08-27' },
        { etiqueta: 'FechaCliente', value: '2025-08-27' },
        { etiqueta: 'FechaEfectiva', value: '2025-09-01' },
      ],
    },
    eventAppliedEntities: [
      { description: 'SolicitarEndoso', orderEvent: 1 },
      { description: 'AprobarEndoso', orderEvent: 2 },
    ],
    riskUnitEntities: [
      {
        insuranceObjectEntities: [
          {
            insuranceObjectNumber: '1',
            coverageEntities: [],
            participationEntities: [],
          },
        ],
        plansEntity: { description: 'PlanRumbo' },
        riskUnitNumber: '1',
      },
    ],
    participationEntities: [],
  };

  beforeAll(async () => {
    const repository = new InMemoryTemplateRepository([
      seededRumboTemplate,
      incompleteTemplate,
    ]);

    server = await createServer({
      templateRepository: repository,
      port: 0,
      corsOrigin: 'http://localhost:5173',
      authConfig: TEST_AUTH,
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

  it('GET /health debe ser público y responder 200 sin token', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/health',
    });

    expect(response.statusCode).toBe(200);
    expect(response.result).toEqual({ status: 'ok' });
  });

  it('debe responder 401 sin token en /v1/endorse/translate y en el alias /endorse/translate', async () => {
    const v1Res = await server.inject({
      method: 'POST',
      url: '/v1/endorse/translate',
      payload: originalPayload,
    });
    expect(v1Res.statusCode).toBe(401);

    const aliasRes = await server.inject({
      method: 'POST',
      url: '/endorse/translate',
      payload: originalPayload,
    });
    expect(aliasRes.statusCode).toBe(401);
  });

  it('POST /v1/auth/token debe responder 401 con credenciales inválidas', async () => {
    const response = await server.inject({
      method: 'POST',
      url: '/v1/auth/token',
      payload: { username: 'admin', password: 'incorrecta' },
    });

    expect(response.statusCode).toBe(401);
  });

  it('POST /v1/endorse/translate y el alias POST /endorse/translate deben devolver exactamente la salida esperada del ejemplo original', async () => {
    for (const url of ['/v1/endorse/translate', '/endorse/translate']) {
      const response = await server.inject({
        method: 'POST',
        url,
        headers: {
          origin: 'http://localhost:5173',
          authorization: bearerHeader,
        },
        payload: originalPayload,
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['access-control-allow-origin']).toBe(
        'http://localhost:5173',
      );
      expect(response.result).toEqual(expectedOriginalOutput);
      expect(JSON.stringify(response.result)).toBe(
        JSON.stringify(expectedOriginalOutput),
      );
    }
  });

  it('debe responder 422 con todos los campos faltantes cuando se envía el payload mínimo', async () => {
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

    expect(response.statusCode).toBe(422);
    const body = response.result as {
      statusCode: number;
      error: string;
      message: string;
      missingFields: string[];
    };
    expect(body.statusCode).toBe(422);
    expect(body.missingFields).toEqual([
      'usuario',
      'fechaSolicitud',
      'fechaCliente',
      'fechaEfectiva',
    ]);
  });

  it('debe responder 422 cuando la plantilla tiene configuración incompleta (sin campos o sin eventos)', async () => {
    const response = await server.inject({
      method: 'POST',
      url: '/v1/endorse/translate',
      headers: { authorization: bearerHeader },
      payload: {
        policyNumber: '08200000049',
        producto: 'Incompleta',
        tipoEndoso: 'SinEventos',
      },
    });

    expect(response.statusCode).toBe(422);
    const body = response.result as { statusCode: number; message: string };
    expect(body.statusCode).toBe(422);
    expect(body.message).toContain('configuración incompleta');
  });

  it('debe permitir campos adicionales y completar con "" los campos opcionales fijos ausentes', async () => {
    const response = await server.inject({
      method: 'POST',
      url: '/v1/endorse/translate',
      headers: { authorization: bearerHeader },
      payload: {
        policyNumber: '000999',
        producto: 'Rumbo',
        tipoEndoso: 'CambioFrecuencia',
        usuario: 'demo.user',
        fechaSolicitud: '2025-08-27',
        fechaCliente: '2025-08-27',
        fechaEfectiva: '2025-09-01',
        campoAdicionalCliente: 'valor-extra',
      },
    });

    expect(response.statusCode).toBe(200);
    const body = response.result as Record<string, unknown>;
    expect(body.policyNumber).toBe('000999');
    expect(body.idEnvio).toBe('');
    expect(body.financialPlansEntity).toEqual({ description: '' });
    expect(body.currency).toEqual({ description: '' });
  });

  it('debe responder 400 cuando faltan campos obligatorios de esquema', async () => {
    const response = await server.inject({
      method: 'POST',
      url: '/v1/endorse/translate',
      headers: { authorization: bearerHeader },
      payload: { producto: 'Rumbo' },
    });

    expect(response.statusCode).toBe(400);
    const body = response.result as { statusCode: number; message: string };
    expect(body.message).toContain('policyNumber');
    expect(body.message).toContain('tipoEndoso');
  });

  it('debe responder 400 cuando policyNumber no es string o idEnvio no es número', async () => {
    const response = await server.inject({
      method: 'POST',
      url: '/v1/endorse/translate',
      headers: { authorization: bearerHeader },
      payload: {
        policyNumber: 8200000049,
        idEnvio: '5984',
        producto: 'Rumbo',
        tipoEndoso: 'CambioFrecuencia',
      },
    });

    expect(response.statusCode).toBe(400);
  });

  it('debe responder 400 con mensaje de formato AAAA-MM-DD cuando una fecha es inválida', async () => {
    const response = await server.inject({
      method: 'POST',
      url: '/v1/endorse/translate',
      headers: { authorization: bearerHeader },
      payload: {
        policyNumber: '08200000049',
        producto: 'Rumbo',
        tipoEndoso: 'CambioFrecuencia',
        fechaSolicitud: '27/08/2025',
        fechaEfectiva: '   ',
      },
    });

    expect(response.statusCode).toBe(400);
    const body = response.result as { message: string };
    expect(body.message).toContain('AAAA-MM-DD');
    expect(body.message).toContain('fechaSolicitud');
    expect(body.message).toContain('fechaEfectiva');
    expect(body.message).not.toContain('solo espacios');
  });

  it('debe responder 404 cuando no existe plantilla para producto y tipoEndoso', async () => {
    const response = await server.inject({
      method: 'POST',
      url: '/v1/endorse/translate',
      headers: { authorization: bearerHeader },
      payload: {
        policyNumber: '08200000049',
        producto: 'VidaInexistente',
        tipoEndoso: 'CambioMoneda',
      },
    });

    expect(response.statusCode).toBe(404);
    const body = response.result as { message: string };
    expect(body.message).toContain('VidaInexistente');
  });

  it('GET /swagger.json debe ser público y documentar /v1, el alias, seguridad JWT y respuesta 422', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/swagger.json',
    });

    expect(response.statusCode).toBe(200);
    const spec = response.result as {
      securityDefinitions: Record<string, unknown>;
      paths: Record<
        string,
        { post?: { description: string; responses: Record<string, unknown> } }
      >;
      definitions: Record<
        string,
        {
          required: string[];
          properties: Record<string, { description?: string; example?: unknown }>;
        }
      >;
    };

    expect(spec.securityDefinitions.jwt).toBeDefined();
    expect(spec.paths['/v1/auth/token']?.post).toBeDefined();
    expect(spec.paths['/v1/endorse/translate']?.post).toBeDefined();
    expect(spec.paths['/endorse/translate']?.post).toBeDefined();
    expect(
      spec.paths['/v1/endorse/translate']?.post?.responses['422'],
    ).toBeDefined();
    expect(
      spec.paths['/v1/endorse/translate']?.post?.responses['401'],
    ).toBeDefined();
    expect(
      spec.definitions.EndorseTranslateRequest?.properties.policyNumber.example,
    ).toBe('08200000049');
  });
});
