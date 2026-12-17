import {
  EndorseTranslateInputDto,
  EndorseTranslateOutputDto,
} from '../src/entities/endorse.dto';
import { Template } from '../src/entities/template.domain';
import { EndorseMapper } from '../src/mappers/endorse.mapper';
import { ITemplateFinder } from '../src/repositories/template-repository.interface';
import {
  EndorseService,
  TemplateNotFoundError,
  UnprocessableTemplateError,
} from '../src/services/endorse.service';

const makeValidTemplate = (): Template => ({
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
    {
      id: 2,
      orden: 2,
      etiqueta: 'NombreUsuario',
      sourceField: 'usuario',
      defaultValue: null,
      required: true,
    },
    {
      id: 3,
      orden: 3,
      etiqueta: 'FechaEfectiva',
      sourceField: 'fechaEfectiva',
      defaultValue: null,
      required: true,
    },
    {
      id: 4,
      orden: 4,
      etiqueta: 'ResponsableAtencion',
      sourceField: null,
      defaultValue: 'SAC',
      required: false,
    },
  ],
  events: [{ id: 1, orderEvent: 1, description: 'SolicitarEndoso' }],
});

describe('EndorseService', () => {
  const sampleInput: EndorseTranslateInputDto = {
    policyNumber: '08200000049',
    idEnvio: 5984,
    producto: 'Rumbo',
    tipoEndoso: 'CambioFrecuencia',
    frecuencia: 'Semestral',
    usuario: 'interface.servicios',
    fechaEfectiva: '2025-09-01',
  };

  it('debe buscar la plantilla por producto y tipoEndoso (ITemplateFinder) y devolver el resultado del mapper', async () => {
    const fakeTemplate = makeValidTemplate();

    const expectedOutput: EndorseTranslateOutputDto = {
      policyNumber: '08200000049',
      idEnvio: 5984,
      financialPlansEntity: { description: 'Semestral' },
      currency: { description: '' },
      productEntity: { description: 'Rumbo' },
      eventEntity: { description: 'SolicitarEndoso', dynamicData: [] },
      eventAppliedEntities: [{ description: 'SolicitarEndoso', orderEvent: 1 }],
      riskUnitEntities: [
        {
          insuranceObjectEntities: [
            {
              insuranceObjectNumber: '1',
              coverageEntities: [],
              participationEntities: [],
            },
          ],
          plansEntity: { description: '' },
          riskUnitNumber: '1',
        },
      ],
      participationEntities: [],
    };

    const finderMock: jest.Mocked<ITemplateFinder> = {
      findByProductoAndTipoEndoso: jest.fn().mockResolvedValue(fakeTemplate),
    };

    const mapper = new EndorseMapper();
    const mapperSpy = jest
      .spyOn(mapper, 'toCoreEndorse')
      .mockReturnValue(expectedOutput);

    const service = new EndorseService(finderMock, mapper);
    const result = await service.translate(sampleInput);

    expect(finderMock.findByProductoAndTipoEndoso).toHaveBeenCalledWith(
      'Rumbo',
      'CambioFrecuencia',
    );
    expect(mapperSpy).toHaveBeenCalledWith(sampleInput, fakeTemplate);
    expect(result).toEqual(expectedOutput);
  });

  it('debe lanzar TemplateNotFoundError (404) cuando no existe la plantilla', async () => {
    const finderMock: jest.Mocked<ITemplateFinder> = {
      findByProductoAndTipoEndoso: jest.fn().mockResolvedValue(null),
    };

    const service = new EndorseService(finderMock, new EndorseMapper());

    await expect(service.translate(sampleInput)).rejects.toThrow(
      TemplateNotFoundError,
    );
    await expect(service.translate(sampleInput)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it('debe lanzar UnprocessableTemplateError (422) con todos los campos faltantes cuando faltan campos required sin defaultValue', async () => {
    const finderMock: jest.Mocked<ITemplateFinder> = {
      findByProductoAndTipoEndoso: jest
        .fn()
        .mockResolvedValue(makeValidTemplate()),
    };

    const service = new EndorseService(finderMock, new EndorseMapper());

    await expect(
      service.translate({
        policyNumber: '08200000049',
        producto: 'Rumbo',
        tipoEndoso: 'CambioFrecuencia',
      }),
    ).rejects.toMatchObject({
      statusCode: 422,
      missingFields: ['usuario', 'fechaEfectiva'],
    });
  });

  it('no debe fallar con 422 si un campo required tiene defaultValue configurado', async () => {
    const template = makeValidTemplate();
    template.dynamicFields[1].defaultValue = 'sistema.default';
    template.dynamicFields[2].defaultValue = '2025-09-01';

    const finderMock: jest.Mocked<ITemplateFinder> = {
      findByProductoAndTipoEndoso: jest.fn().mockResolvedValue(template),
    };

    const service = new EndorseService(finderMock, new EndorseMapper());
    const result = await service.translate({
      policyNumber: '08200000049',
      producto: 'Rumbo',
      tipoEndoso: 'CambioFrecuencia',
    });

    expect(result.eventEntity.dynamicData).toContainEqual({
      etiqueta: 'NombreUsuario',
      value: 'sistema.default',
    });
  });

  it('debe lanzar UnprocessableTemplateError (422) cuando la plantilla no tiene campos dinámicos', async () => {
    const template = makeValidTemplate();
    template.dynamicFields = [];

    const finderMock: jest.Mocked<ITemplateFinder> = {
      findByProductoAndTipoEndoso: jest.fn().mockResolvedValue(template),
    };

    const service = new EndorseService(finderMock, new EndorseMapper());

    await expect(service.translate(sampleInput)).rejects.toThrow(
      UnprocessableTemplateError,
    );
    await expect(service.translate(sampleInput)).rejects.toMatchObject({
      statusCode: 422,
    });
  });

  it('debe lanzar UnprocessableTemplateError (422) cuando la plantilla no tiene eventos', async () => {
    const template = makeValidTemplate();
    template.events = [];

    const finderMock: jest.Mocked<ITemplateFinder> = {
      findByProductoAndTipoEndoso: jest.fn().mockResolvedValue(template),
    };

    const service = new EndorseService(finderMock, new EndorseMapper());

    await expect(service.translate(sampleInput)).rejects.toThrow(
      UnprocessableTemplateError,
    );
    await expect(service.translate(sampleInput)).rejects.toMatchObject({
      statusCode: 422,
    });
  });
});
