import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { EndorseTemplate } from './EndorseTemplate';

@Entity({ name: 'template_dynamic_field' })
@Unique('uq_template_dynamic_field_orden', ['templateId', 'orden'])
@Unique('uq_template_dynamic_field_etiqueta', ['templateId', 'etiqueta'])
export class TemplateDynamicField {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'template_id', type: 'int' })
  templateId!: number;

  @Column({ name: 'orden', type: 'int' })
  orden!: number;

  @Column({ name: 'etiqueta', type: 'varchar', length: 100 })
  etiqueta!: string;

  @Column({ name: 'source_field', type: 'varchar', length: 100, nullable: true })
  sourceField!: string | null;

  @Column({ name: 'default_value', type: 'varchar', length: 255, nullable: true })
  defaultValue!: string | null;

  @Column({ name: 'required', type: 'boolean', default: false })
  required!: boolean;

  @ManyToOne(() => EndorseTemplate, (template) => template.dynamicFields, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'template_id' })
  template!: EndorseTemplate;
}
