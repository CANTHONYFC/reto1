import { EndorseTranslateInputDto } from '../src/entities/endorse.dto';
import { Template } from '../src/entities/template.domain';
import { EndorseMapper } from '../src/mappers/endorse.mapper';

const buildRumboTemplate = (): Template => ({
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
});

describe('EndorseMapper', () => {
  const mapper = new EndorseMapper();

  it('debe traducir la entrada de ejemplo a la salida esperada exacta', () => {
    const input: EndorseTranslateInputDto = {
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

    const expected = {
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

    const result = mapper.toCoreEndorse(input, buildRumboTemplate());

    expect(result).toEqual(expected);
    expect(JSON.stringify(result)).toBe(JSON.stringify(expected));
  });

  it('debe rellenar con cadena vacía los campos opcionales ausentes y aplicar fallback input -> default -> ""', () => {
    const template = buildRumboTemplate();
    template.dynamicFields.push({
      id: 99,
      orden: 13,
      etiqueta: 'CampoConFallback',
      sourceField: 'campoExtra',
      defaultValue: 'ValorPorDefecto',
      required: false,
    });

    const input: EndorseTranslateInputDto = {
      policyNumber: '000123',
      producto: 'Rumbo',
      tipoEndoso: 'CambioFrecuencia',
    };

    const result = mapper.toCoreEndorse(input, template);

    expect(result.policyNumber).toBe('000123');
    expect(result.idEnvio).toBe('');
    expect(result.financialPlansEntity).toEqual({ description: '' });
    expect(result.currency).toEqual({ description: '' });
    expect(result.riskUnitEntities[0].plansEntity).toEqual({ description: '' });
    expect(result.eventEntity.dynamicData).toContainEqual({
      etiqueta: 'NombreUsuario',
      value: '',
    });
    expect(result.eventEntity.dynamicData).toContainEqual({
      etiqueta: 'CampoConFallback',
      value: 'ValorPorDefecto',
    });
  });

  it('debe ordenar dynamicFields por orden y events por orderEvent aunque lleguen desordenados', () => {
    const template = buildRumboTemplate();
    template.dynamicFields.reverse();
    template.events.reverse();

    const result = mapper.toCoreEndorse(
      {
        policyNumber: '08200000049',
        producto: 'Rumbo',
        tipoEndoso: 'CambioFrecuencia',
      },
      template,
    );

    expect(result.eventEntity.dynamicData[0].etiqueta).toBe('ProductosVida');
    expect(result.eventEntity.dynamicData[11].etiqueta).toBe('FechaEfectiva');
    expect(result.eventAppliedEntities).toEqual([
      { description: 'SolicitarEndoso', orderEvent: 1 },
      { description: 'AprobarEndoso', orderEvent: 2 },
    ]);
  });
});
