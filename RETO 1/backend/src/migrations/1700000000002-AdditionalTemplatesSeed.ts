import { MigrationInterface, QueryRunner } from 'typeorm';

export class AdditionalTemplatesSeed1700000000002
  implements MigrationInterface
{
  name = 'AdditionalTemplatesSeed1700000000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // a) Rumbo + CambioMoneda
    await queryRunner.query(`
      INSERT INTO endorse_template (producto, tipo_endoso, event_description)
      VALUES ('Rumbo', 'CambioMoneda', 'SolicitarEndoso')
      ON CONFLICT (producto, tipo_endoso) DO NOTHING;
    `);

    await queryRunner.query(`
      INSERT INTO template_dynamic_field (template_id, orden, etiqueta, source_field, default_value)
      SELECT t.id, v.orden, v.etiqueta, v.source_field, v.default_value
      FROM endorse_template t
      CROSS JOIN (
        VALUES
          (1, 'ProductosVida',       'producto',      NULL),
          (2, 'NumeroPolizaEndoso',  'policyNumber',  NULL),
          (3, 'MonedaNueva',         'moneda',        NULL),
          (4, 'ResponsableAtencion', NULL,            'SAC'),
          (5, 'FechaEfectiva',       'fechaEfectiva', NULL)
      ) AS v(orden, etiqueta, source_field, default_value)
      WHERE t.producto = 'Rumbo' AND t.tipo_endoso = 'CambioMoneda'
      ON CONFLICT (template_id, orden) DO NOTHING;
    `);

    await queryRunner.query(`
      INSERT INTO template_event (template_id, order_event, description)
      SELECT t.id, v.order_event, v.description
      FROM endorse_template t
      CROSS JOIN (
        VALUES
          (1, 'SolicitarEndoso'),
          (2, 'AprobarEndoso')
      ) AS v(order_event, description)
      WHERE t.producto = 'Rumbo' AND t.tipo_endoso = 'CambioMoneda'
      ON CONFLICT (template_id, order_event) DO NOTHING;
    `);

    // b) Rumbo + CambioPlan
    await queryRunner.query(`
      INSERT INTO endorse_template (producto, tipo_endoso, event_description)
      VALUES ('Rumbo', 'CambioPlan', 'SolicitarEndoso')
      ON CONFLICT (producto, tipo_endoso) DO NOTHING;
    `);

    await queryRunner.query(`
      INSERT INTO template_dynamic_field (template_id, orden, etiqueta, source_field, default_value)
      SELECT t.id, v.orden, v.etiqueta, v.source_field, v.default_value
      FROM endorse_template t
      CROSS JOIN (
        VALUES
          (1, 'ProductosVida',      'producto',      NULL),
          (2, 'NumeroPolizaEndoso', 'policyNumber',  NULL),
          (3, 'PlanNuevo',          'planNuevo',     NULL),
          (4, 'EndosoModifPrima',   NULL,            'Si'),
          (5, 'FechaEfectiva',      'fechaEfectiva', NULL)
      ) AS v(orden, etiqueta, source_field, default_value)
      WHERE t.producto = 'Rumbo' AND t.tipo_endoso = 'CambioPlan'
      ON CONFLICT (template_id, orden) DO NOTHING;
    `);

    await queryRunner.query(`
      INSERT INTO template_event (template_id, order_event, description)
      SELECT t.id, v.order_event, v.description
      FROM endorse_template t
      CROSS JOIN (
        VALUES
          (1, 'SolicitarEndoso'),
          (2, 'AprobarEndoso')
      ) AS v(order_event, description)
      WHERE t.producto = 'Rumbo' AND t.tipo_endoso = 'CambioPlan'
      ON CONFLICT (template_id, order_event) DO NOTHING;
    `);

    // c) VidaFlex + CambioFrecuencia
    await queryRunner.query(`
      INSERT INTO endorse_template (producto, tipo_endoso, event_description)
      VALUES ('VidaFlex', 'CambioFrecuencia', 'SolicitarEndoso')
      ON CONFLICT (producto, tipo_endoso) DO NOTHING;
    `);

    await queryRunner.query(`
      INSERT INTO template_dynamic_field (template_id, orden, etiqueta, source_field, default_value)
      SELECT t.id, v.orden, v.etiqueta, v.source_field, v.default_value
      FROM endorse_template t
      CROSS JOIN (
        VALUES
          (1, 'NumeroPolizaEndoso',  'policyNumber',   NULL),
          (2, 'ProductosVida',       'producto',       NULL),
          (3, 'FrecuenciaNueva',     'frecuencia',     NULL),
          (4, 'ResponsableAtencion', NULL,             'Operaciones'),
          (5, 'FechaSolicitud',      'fechaSolicitud', NULL)
      ) AS v(orden, etiqueta, source_field, default_value)
      WHERE t.producto = 'VidaFlex' AND t.tipo_endoso = 'CambioFrecuencia'
      ON CONFLICT (template_id, orden) DO NOTHING;
    `);

    await queryRunner.query(`
      INSERT INTO template_event (template_id, order_event, description)
      SELECT t.id, v.order_event, v.description
      FROM endorse_template t
      CROSS JOIN (
        VALUES
          (1, 'SolicitarEndoso'),
          (2, 'EvaluarEndoso'),
          (3, 'AprobarEndoso')
      ) AS v(order_event, description)
      WHERE t.producto = 'VidaFlex' AND t.tipo_endoso = 'CambioFrecuencia'
      ON CONFLICT (template_id, order_event) DO NOTHING;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM endorse_template
      WHERE (producto = 'Rumbo' AND tipo_endoso = 'CambioMoneda')
         OR (producto = 'Rumbo' AND tipo_endoso = 'CambioPlan')
         OR (producto = 'VidaFlex' AND tipo_endoso = 'CambioFrecuencia');
    `);
  }
}
