import { Server } from '@hapi/hapi';
import { AuthConfig } from '../src/config/env';
import { TemplateResponseDto } from '../src/entities/template.dto';
import { createServer } from '../src/server';
import { InMemoryTemplateRepository } from './in-memory-template.repository';

const TEST_AUTH: AuthConfig = {
  jwtSecret: 'test-jwt-secret-key-32-characters-long',
  jwtExpiresInSec: 3600,
  user: 'admin',
  password: 'TestPassword123!',
};

describe('GET /v1/templates y POST /v1/templates (integración con InMemoryTemplateRepository y JWT)', () => {
  let server: Server;
  let bearerHeader: string;
  let repository: InMemoryTemplateRepository;

  beforeAll(async () => {
    repository = new InMemoryTemplateRepository();
    await repository.createWithDetails({
      producto: 'Rumbo',
      tipoEndoso: 'CambioMoneda',
      eventDescription: 'SolicitarEndoso',
      dynamicFields: [
        { orden: 5, etiqueta: 'FechaEfectiva', sourceField: 'fechaEfectiva', required: true },
        { orden: 1, etiqueta: 'ProductosVida', sourceField: 'producto', required: true },
        { orden: 4, etiqueta: 'ResponsableAtencion', defaultValue: 'SAC', required: false },
        { orden: 2, etiqueta: 'NumeroPolizaEndoso', sourceField: 'policyNumber', required: true },
        { orden: 3, etiqueta: 'MonedaNueva', sourceField: 'moneda', required: true },
      ],
      events: [
        { orderEvent: 2, description: 'AprobarEndoso' },
        { orderEvent: 1, description: 'SolicitarEndoso' },
      ],
    });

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

  it('InMemoryTemplateRepository debe devolver null cuando la plantilla no existe y respetar el orden (LSP)', async () => {
    const notFound = await repository.findByProductoAndTipoEndoso(
      'NoExiste',
      'Tampoco',
    );
    expect(notFound).toBeNull();

    const found = await repository.findByProductoAndTipoEndoso(
      'Rumbo',
      'CambioMoneda',
    );
    expect(found).not.toBeNull();
    expect(found!.dynamicFields.map((f) => f.orden)).toEqual([1, 2, 3, 4, 5]);
    expect(found!.events.map((e) => e.orderEvent)).toEqual([1, 2]);
  });

  it('debe responder 401 sin token en GET /v1/templates y POST /v1/templates', async () => {
    const getRes = await server.inject({ method: 'GET', url: '/v1/templates' });
    expect(getRes.statusCode).toBe(401);

    const postRes = await server.inject({
      method: 'POST',
      url: '/v1/templates',
      payload: {},
    });
    expect(postRes.statusCode).toBe(401);
  });

  it('GET /v1/templates debe responder 200 con las plantillas, bandera required, campos y eventos ordenados', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/v1/templates',
      headers: { authorization: bearerHeader },
    });

    expect(response.statusCode).toBe(200);
    const body = response.result as TemplateResponseDto[];
    expect(body).toHaveLength(1);
    expect(body[0].producto).toBe('Rumbo');
    expect(body[0].dynamicFields.map((f) => f.orden)).toEqual([1, 2, 3, 4, 5]);
    expect(body[0].dynamicFields.map((f) => f.required)).toEqual([
      true,
      true,
      true,
      false,
      true,
    ]);
  });

  it('POST /v1/templates debe crear una plantilla completa (201) con required y validar 422/200 al traducir', async () => {
    const createResponse = await server.inject({
      method: 'POST',
      url: '/v1/templates',
      headers: { authorization: bearerHeader },
      payload: {
        producto: 'VidaAhorro',
        tipoEndoso: 'CambioBeneficiario',
        eventDescription: 'SolicitarEndoso',
        dynamicFields: [
          {
            orden: 2,
            etiqueta: 'ResponsableAtencion',
            sourceField: null,
            defaultValue: 'SAC',
            required: false,
          },
          {
            orden: 1,
            etiqueta: 'BeneficiarioNuevo',
            sourceField: 'beneficiarioNuevo',
            defaultValue: null,
            required: true,
          },
        ],
        events: [
          { orderEvent: 2, description: 'AprobarEndoso' },
          { orderEvent: 1, description: 'SolicitarEndoso' },
        ],
      },
    });

    expect(createResponse.statusCode).toBe(201);
    const created = createResponse.result as TemplateResponseDto;
    expect(created.dynamicFields.map((f) => f.orden)).toEqual([1, 2]);
    expect(created.dynamicFields[0].required).toBe(true);
    expect(created.dynamicFields[1].required).toBe(false);

    const missingRes = await server.inject({
      method: 'POST',
      url: '/v1/endorse/translate',
      headers: { authorization: bearerHeader },
      payload: {
        policyNumber: '00991234',
        producto: 'VidaAhorro',
        tipoEndoso: 'CambioBeneficiario',
      },
    });
    expect(missingRes.statusCode).toBe(422);
    expect(
      (missingRes.result as { missingFields: string[] }).missingFields,
    ).toEqual(['beneficiarioNuevo']);

    const okRes = await server.inject({
      method: 'POST',
      url: '/v1/endorse/translate',
      headers: { authorization: bearerHeader },
      payload: {
        policyNumber: '00991234',
        producto: 'VidaAhorro',
        tipoEndoso: 'CambioBeneficiario',
        beneficiarioNuevo: 'Ana Perez',
      },
    });
    expect(okRes.statusCode).toBe(200);
  });

  it('POST /v1/templates debe responder 409 cuando producto + tipoEndoso ya existen (exacto o variando mayúsculas/espacios)', async () => {
    const exactRes = await server.inject({
      method: 'POST',
      url: '/v1/templates',
      headers: { authorization: bearerHeader },
      payload: {
        producto: 'Rumbo',
        tipoEndoso: 'CambioMoneda',
        eventDescription: 'SolicitarEndoso',
        dynamicFields: [
          {
            orden: 1,
            etiqueta: 'ProductosVida',
            sourceField: 'producto',
            required: true,
          },
        ],
        events: [{ orderEvent: 1, description: 'SolicitarEndoso' }],
      },
    });
    expect(exactRes.statusCode).toBe(409);

    const caseInsensitiveRes = await server.inject({
      method: 'POST',
      url: '/v1/templates',
      headers: { authorization: bearerHeader },
      payload: {
        producto: ' rumbo ',
        tipoEndoso: 'cambiomoneda',
        eventDescription: 'SolicitarEndoso',
        dynamicFields: [
          {
            orden: 1,
            etiqueta: 'ProductosVida',
            sourceField: 'producto',
            required: true,
          },
        ],
        events: [{ orderEvent: 1, description: 'SolicitarEndoso' }],
      },
    });
    expect(caseInsensitiveRes.statusCode).toBe(409);
  });

  it('POST /v1/templates debe responder 400 cuando orden, etiqueta u orderEvent se repiten dentro de una plantilla', async () => {
    const rOrden = await server.inject({
      method: 'POST',
      url: '/v1/templates',
      headers: { authorization: bearerHeader },
      payload: {
        producto: 'NuevoProd',
        tipoEndoso: 'OrdenDuplicado',
        eventDescription: 'SolicitarEndoso',
        dynamicFields: [
          { orden: 1, etiqueta: 'CampoA', sourceField: 'a' },
          { orden: 1, etiqueta: 'CampoB', sourceField: 'b' },
        ],
        events: [{ orderEvent: 1, description: 'SolicitarEndoso' }],
      },
    });
    expect(rOrden.statusCode).toBe(400);
    expect((rOrden.result as { message: string }).message).toContain('orden');

    const rEtiquetaExacta = await server.inject({
      method: 'POST',
      url: '/v1/templates',
      headers: { authorization: bearerHeader },
      payload: {
        producto: 'NuevoProd',
        tipoEndoso: 'EtiquetaDuplicada',
        eventDescription: 'SolicitarEndoso',
        dynamicFields: [
          { orden: 1, etiqueta: 'ProductosVida', sourceField: 'a' },
          { orden: 2, etiqueta: 'ProductosVida', sourceField: 'b' },
        ],
        events: [{ orderEvent: 1, description: 'SolicitarEndoso' }],
      },
    });
    expect(rEtiquetaExacta.statusCode).toBe(400);
    expect((rEtiquetaExacta.result as { message: string }).message).toContain(
      'etiqueta',
    );

    const rEtiquetaCase = await server.inject({
      method: 'POST',
      url: '/v1/templates',
      headers: { authorization: bearerHeader },
      payload: {
        producto: 'NuevoProd',
        tipoEndoso: 'EtiquetaCaseDuplicada',
        eventDescription: 'SolicitarEndoso',
        dynamicFields: [
          { orden: 1, etiqueta: 'ProductosVida', sourceField: 'a' },
          { orden: 2, etiqueta: ' productosvida ', sourceField: 'b' },
        ],
        events: [{ orderEvent: 1, description: 'SolicitarEndoso' }],
      },
    });
    expect(rEtiquetaCase.statusCode).toBe(400);
    expect((rEtiquetaCase.result as { message: string }).message).toContain(
      'etiqueta',
    );

    const rAmbos = await server.inject({
      method: 'POST',
      url: '/v1/templates',
      headers: { authorization: bearerHeader },
      payload: {
        producto: 'NuevoProd',
        tipoEndoso: 'OrdenYEtiquetaDuplicados',
        eventDescription: 'SolicitarEndoso',
        dynamicFields: [
          { orden: 1, etiqueta: 'CampoRepetido', sourceField: 'a' },
          { orden: 1, etiqueta: 'CampoRepetido', sourceField: 'b' },
        ],
        events: [{ orderEvent: 1, description: 'SolicitarEndoso' }],
      },
    });
    expect(rAmbos.statusCode).toBe(400);
    const ambosMsg = (rAmbos.result as { message: string }).message;
    expect(ambosMsg).toContain('orden');
    expect(ambosMsg).toContain('etiqueta');

    const rEvent = await server.inject({
      method: 'POST',
      url: '/v1/templates',
      headers: { authorization: bearerHeader },
      payload: {
        producto: 'NuevoProd',
        tipoEndoso: 'EventoDuplicado',
        eventDescription: 'SolicitarEndoso',
        dynamicFields: [{ orden: 1, etiqueta: 'CampoA', sourceField: 'a' }],
        events: [
          { orderEvent: 1, description: 'SolicitarEndoso' },
          { orderEvent: 1, description: 'AprobarEndoso' },
        ],
      },
    });
    expect(rEvent.statusCode).toBe(400);
    expect((rEvent.result as { message: string }).message).toContain(
      'orderEvent',
    );
  });

  it('POST /v1/templates debe permitir reutilizar mismas etiquetas y orden en una plantilla distinta', async () => {
    const response = await server.inject({
      method: 'POST',
      url: '/v1/templates',
      headers: { authorization: bearerHeader },
      payload: {
        producto: 'Rumbo',
        tipoEndoso: 'CambioTitular',
        eventDescription: 'SolicitarEndoso',
        dynamicFields: [
          {
            orden: 1,
            etiqueta: 'ProductosVida',
            sourceField: 'producto',
            required: true,
          },
          {
            orden: 2,
            etiqueta: 'NumeroPolizaEndoso',
            sourceField: 'policyNumber',
            required: true,
          },
        ],
        events: [{ orderEvent: 1, description: 'SolicitarEndoso' }],
      },
    });
    expect(response.statusCode).toBe(201);
  });

  it('InMemoryTemplateRepository debe aplicar restricciones únicas (23505) de etiqueta, orden y orderEvent (LSP)', async () => {
    await expect(
      repository.createWithDetails({
        producto: 'RepoCheck',
        tipoEndoso: 'DupEtiqueta',
        eventDescription: 'SolicitarEndoso',
        dynamicFields: [
          { orden: 1, etiqueta: 'Misma', sourceField: 'a' },
          { orden: 2, etiqueta: 'misma', sourceField: 'b' },
        ],
        events: [{ orderEvent: 1, description: 'SolicitarEndoso' }],
      }),
    ).rejects.toMatchObject({
      code: '23505',
      constraint: 'uq_template_dynamic_field_etiqueta',
    });

    await expect(
      repository.createWithDetails({
        producto: 'RepoCheck',
        tipoEndoso: 'DupOrden',
        eventDescription: 'SolicitarEndoso',
        dynamicFields: [
          { orden: 1, etiqueta: 'A', sourceField: 'a' },
          { orden: 1, etiqueta: 'B', sourceField: 'b' },
        ],
        events: [{ orderEvent: 1, description: 'SolicitarEndoso' }],
      }),
    ).rejects.toMatchObject({
      code: '23505',
      constraint: 'uq_template_dynamic_field_orden',
    });

    await expect(
      repository.createWithDetails({
        producto: 'RepoCheck',
        tipoEndoso: 'DupEvent',
        eventDescription: 'SolicitarEndoso',
        dynamicFields: [{ orden: 1, etiqueta: 'A', sourceField: 'a' }],
        events: [
          { orderEvent: 1, description: 'SolicitarEndoso' },
          { orderEvent: 1, description: 'AprobarEndoso' },
        ],
      }),
    ).rejects.toMatchObject({
      code: '23505',
      constraint: 'uq_template_event_order',
    });
  });

  it('GET /swagger.json debe documentar GET/POST /v1/templates con required y ejemplos', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/swagger.json',
    });

    expect(response.statusCode).toBe(200);
    const spec = response.result as {
      paths: Record<string, { get?: unknown; post?: unknown }>;
      definitions: Record<
        string,
        {
          properties: Record<string, { description?: string; example?: unknown }>;
        }
      >;
    };

    expect(spec.paths['/v1/templates']?.get).toBeDefined();
    expect(spec.paths['/v1/templates']?.post).toBeDefined();
    expect(
      spec.definitions.CreateTemplateDynamicField?.properties.required.example,
    ).toBe(true);
  });
});
