import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToMany,
  Unique,
} from 'typeorm';
import { TemplateDynamicField } from './TemplateDynamicField';
import { TemplateEvent } from './TemplateEvent';

@Entity({ name: 'endorse_template' })
@Unique('uq_endorse_template_producto_tipo', ['producto', 'tipoEndoso'])
export class EndorseTemplate {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'producto', type: 'varchar', length: 100 })
  producto!: string;

  @Column({ name: 'tipo_endoso', type: 'varchar', length: 100 })
  tipoEndoso!: string;

  @Column({ name: 'event_description', type: 'varchar', length: 100 })
  eventDescription!: string;

  @OneToMany(() => TemplateDynamicField, (field) => field.template)
  dynamicFields!: TemplateDynamicField[];

  @OneToMany(() => TemplateEvent, (event) => event.template)
  events!: TemplateEvent[];
}
