import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchemaAndRumboSeed1700000000001
  implements MigrationInterface
{
  name = 'InitialSchemaAndRumboSeed1700000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS endorse_template (
        id SERIAL PRIMARY KEY,
        producto VARCHAR(100) NOT NULL,
        tipo_endoso VARCHAR(100) NOT NULL,
        event_description VARCHAR(100) NOT NULL,
        CONSTRAINT uq_endorse_template_producto_tipo UNIQUE (producto, tipo_endoso)
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS template_dynamic_field (
        id SERIAL PRIMARY KEY,
        template_id INTEGER NOT NULL REFERENCES endorse_template(id) ON DELETE CASCADE,
        orden INTEGER NOT NULL,
        etiqueta VARCHAR(100) NOT NULL,
        source_field VARCHAR(100) NULL,
        default_value VARCHAR(255) NULL,
        CONSTRAINT uq_template_dynamic_field_orden UNIQUE (template_id, orden)
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS template_event (
        id SERIAL PRIMARY KEY,
        template_id INTEGER NOT NULL REFERENCES endorse_template(id) ON DELETE CASCADE,
        order_event INTEGER NOT NULL,
        description VARCHAR(100) NOT NULL,
        CONSTRAINT uq_template_event_order UNIQUE (template_id, order_event)
      );
    `);

    await queryRunner.query(`
      INSERT INTO endorse_template (producto, tipo_endoso, event_description)
      VALUES ('Rumbo', 'CambioFrecuencia', 'SolicitarEndoso')
      ON CONFLICT (producto, tipo_endoso) DO NOTHING;
    `);

    await queryRunner.query(`
      INSERT INTO template_dynamic_field (template_id, orden, etiqueta, source_field, default_value)
      SELECT t.id, v.orden, v.etiqueta, v.source_field, v.default_value
      FROM endorse_template t
      CROSS JOIN (
        VALUES
          (1,  'ProductosVida',          'producto',       NULL),
          (2,  'NombreUsuario',          'usuario',        NULL),
          (3,  'NumeroPolizaEndoso',     'policyNumber',   NULL),
          (4,  'TipoEndosoPol',          NULL,             'Endoso Simple'),
          (5,  'ResponsableAtencion',    NULL,             'SAC'),
          (6,  'EndosoModifPrima',       NULL,             'Si'),
          (7,  'InicioVigenciaEndoso',   NULL,             'Default'),
          (8,  'TipoVigenciaEndoso',     NULL,             ''),
          (9,  'EndososSimplesSACRumbo', NULL,             'TES008'),
          (10, 'FechaSolicitud',         'fechaSolicitud', NULL),
          (11, 'FechaCliente',           'fechaCliente',   NULL),
          (12, 'FechaEfectiva',          'fechaEfectiva',  NULL)
      ) AS v(orden, etiqueta, source_field, default_value)
      WHERE t.producto = 'Rumbo' AND t.tipo_endoso = 'CambioFrecuencia'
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
      WHERE t.producto = 'Rumbo' AND t.tipo_endoso = 'CambioFrecuencia'
      ON CONFLICT (template_id, order_event) DO NOTHING;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS template_event;`);
    await queryRunner.query(`DROP TABLE IF EXISTS template_dynamic_field;`);
    await queryRunner.query(`DROP TABLE IF EXISTS endorse_template;`);
  }
}
