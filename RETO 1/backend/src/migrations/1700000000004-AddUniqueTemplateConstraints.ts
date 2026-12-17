import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUniqueTemplateConstraints1700000000004
  implements MigrationInterface
{
  name = 'AddUniqueTemplateConstraints1700000000004';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_constraint
          WHERE conname = 'uq_template_dynamic_field_etiqueta'
        ) THEN
          ALTER TABLE template_dynamic_field
          ADD CONSTRAINT uq_template_dynamic_field_etiqueta UNIQUE (template_id, etiqueta);
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_endorse_template_producto_tipo_ci
      ON endorse_template (LOWER(TRIM(producto)), LOWER(TRIM(tipo_endoso)));
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_template_dynamic_field_etiqueta_ci
      ON template_dynamic_field (template_id, LOWER(TRIM(etiqueta)));
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS uq_template_dynamic_field_etiqueta_ci;
    `);

    await queryRunner.query(`
      DROP INDEX IF EXISTS uq_endorse_template_producto_tipo_ci;
    `);

    await queryRunner.query(`
      ALTER TABLE template_dynamic_field
      DROP CONSTRAINT IF EXISTS uq_template_dynamic_field_etiqueta;
    `);
  }
}
