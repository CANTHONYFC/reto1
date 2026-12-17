import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { EndorseTemplate } from './EndorseTemplate';

@Entity({ name: 'template_event' })
@Unique('uq_template_event_order', ['templateId', 'orderEvent'])
export class TemplateEvent {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'template_id', type: 'int' })
  templateId!: number;

  @Column({ name: 'order_event', type: 'int' })
  orderEvent!: number;

  @Column({ name: 'description', type: 'varchar', length: 100 })
  description!: string;

  @ManyToOne(() => EndorseTemplate, (template) => template.events, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'template_id' })
  template!: EndorseTemplate;
}
