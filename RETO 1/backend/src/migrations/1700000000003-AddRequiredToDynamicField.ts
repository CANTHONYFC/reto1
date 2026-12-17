import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRequiredToDynamicField1700000000003
  implements MigrationInterface
{
  name = 'AddRequiredToDynamicField1700000000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE template_dynamic_field
      ADD COLUMN IF NOT EXISTS required BOOLEAN NOT NULL DEFAULT FALSE;
    `);

    await queryRunner.query(`
      UPDATE template_dynamic_field
      SET required = (source_field IS NOT NULL AND default_value IS NULL);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE template_dynamic_field
      DROP COLUMN IF EXISTS required;
    `);
  }
}
