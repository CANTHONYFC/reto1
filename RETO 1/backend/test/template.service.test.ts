import { Template } from '../src/entities/template.domain';
import { CreateTemplateInputDto } from '../src/entities/template.dto';
import { TemplateMapper } from '../src/mappers/template.mapper';
import { ITemplateManager } from '../src/repositories/template-repository.interface';
import {
  DuplicateTemplateError,
  InvalidTemplateError,
  TemplateService,
} from '../src/services/template.service';

const makeTemplate = (
  id: number,
  producto: string,
  tipoEndoso: string,
): Template => ({
  id,
  producto,
  tipoEndoso,
  eventDescription: 'SolicitarEndoso',
  dynamicFields: [
    {
      id: 1,
      orden: 1,
      etiqueta: 'ProductosVida',
      sourceField: 'producto',
      defaultValue: null,
      required: true,
    },
  ],
  events: [{ id: 1, orderEvent: 1, description: 'SolicitarEndoso' }],
});

describe('TemplateService', () => {
  const sampleCreateInput: CreateTemplateInputDto = {
    producto: 'VidaAhorro',
    tipoEndoso: 'CambioBeneficiario',
    eventDescription: 'SolicitarEndoso',
    dynamicFields: [
      {
        orden: 1,
        etiqueta: 'ProductosVida',
        sourceField: 'producto',
        defaultValue: null,
        required: true,
      },
    ],
    events: [{ orderEvent: 1, description: 'SolicitarEndoso' }],
  };

  it('debe listar las plantillas mapeadas con sus campos y eventos ordenados', async () => {
    const t1 = makeTemplate(1, 'Rumbo', 'CambioFrecuencia');
    const managerMock: jest.Mocked<ITemplateManager> = {
      findByProductoAndTipoEndoso: jest.fn(),
      findAll: jest.fn().mockResolvedValue([t1]),
      createWithDetails: jest.fn(),
    };

    const service = new TemplateService(managerMock, new TemplateMapper());
    const result = await service.listTemplates();

    expect(managerMock.findAll).toHaveBeenCalledTimes(1);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      id: 1,
      producto: 'Rumbo',
      tipoEndoso: 'CambioFrecuencia',
      eventDescription: 'SolicitarEndoso',
      dynamicFields: [
        {
          id: 1,
          orden: 1,
          etiqueta: 'ProductosVida',
          sourceField: 'producto',
          defaultValue: null,
          required: true,
        },
      ],
      events: [{ id: 1, orderEvent: 1, description: 'SolicitarEndoso' }],
    });
  });

  it('debe crear una nueva plantilla cuando no existe duplicado', async () => {
    const createdDomain = makeTemplate(5, 'VidaAhorro', 'CambioBeneficiario');
    const managerMock: jest.Mocked<ITemplateManager> = {
      findByProductoAndTipoEndoso: jest.fn().mockResolvedValue(null),
      findAll: jest.fn(),
      createWithDetails: jest.fn().mockResolvedValue(createdDomain),
    };

    const service = new TemplateService(managerMock, new TemplateMapper());
    const result = await service.createTemplate(sampleCreateInput);

    expect(managerMock.findByProductoAndTipoEndoso).toHaveBeenCalledWith(
      'VidaAhorro',
      'CambioBeneficiario',
    );
    expect(managerMock.createWithDetails).toHaveBeenCalledWith(
      sampleCreateInput,
    );
    expect(result.id).toBe(5);
    expect(result.producto).toBe('VidaAhorro');
  });

  it('debe lanzar DuplicateTemplateError (409) si ya existe producto + tipoEndoso', async () => {
    const existing = makeTemplate(1, 'VidaAhorro', 'CambioBeneficiario');
    const managerMock: jest.Mocked<ITemplateManager> = {
      findByProductoAndTipoEndoso: jest.fn().mockResolvedValue(existing),
      findAll: jest.fn(),
      createWithDetails: jest.fn(),
    };

    const service = new TemplateService(managerMock, new TemplateMapper());

    await expect(service.createTemplate(sampleCreateInput)).rejects.toThrow(
      DuplicateTemplateError,
    );
    await expect(
      service.createTemplate(sampleCreateInput),
    ).rejects.toMatchObject({ statusCode: 409 });
    expect(managerMock.createWithDetails).not.toHaveBeenCalled();
  });

  it('debe lanzar InvalidTemplateError (400) si se repite una etiqueta dentro de dynamicFields (incluyendo diferencias de mayúsculas/espacios)', async () => {
    const managerMock: jest.Mocked<ITemplateManager> = {
      findByProductoAndTipoEndoso: jest.fn(),
      findAll: jest.fn(),
      createWithDetails: jest.fn(),
    };

    const service = new TemplateService(managerMock, new TemplateMapper());

    await expect(
      service.createTemplate({
        ...sampleCreateInput,
        dynamicFields: [
          {
            orden: 1,
            etiqueta: 'ProductosVida',
            sourceField: 'producto',
            required: true,
          },
          {
            orden: 2,
            etiqueta: ' productosvida ',
            sourceField: 'policyNumber',
            required: true,
          },
        ],
      }),
    ).rejects.toThrow(InvalidTemplateError);

    expect(managerMock.findByProductoAndTipoEndoso).not.toHaveBeenCalled();
    expect(managerMock.createWithDetails).not.toHaveBeenCalled();
  });

  it('debe lanzar InvalidTemplateError (400) si se repite orden en dynamicFields o orderEvent en events', async () => {
    const managerMock: jest.Mocked<ITemplateManager> = {
      findByProductoAndTipoEndoso: jest.fn(),
      findAll: jest.fn(),
      createWithDetails: jest.fn(),
    };

    const service = new TemplateService(managerMock, new TemplateMapper());

    await expect(
      service.createTemplate({
        ...sampleCreateInput,
        dynamicFields: [
          { orden: 1, etiqueta: 'CampoA', sourceField: 'a', required: true },
          { orden: 1, etiqueta: 'CampoA', sourceField: 'b', required: true },
        ],
        events: [
          { orderEvent: 1, description: 'SolicitarEndoso' },
          { orderEvent: 1, description: 'AprobarEndoso' },
        ],
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      details: expect.arrayContaining([
        expect.stringContaining('orden'),
        expect.stringContaining('etiquetas'),
        expect.stringContaining('orderEvent'),
      ]),
    });

    expect(managerMock.findByProductoAndTipoEndoso).not.toHaveBeenCalled();
    expect(managerMock.createWithDetails).not.toHaveBeenCalled();
  });
});
