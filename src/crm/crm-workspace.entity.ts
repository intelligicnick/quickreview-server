import {
  Column,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Business } from '../businesses/business.entity';

@Entity('crm_workspaces')
export class CrmWorkspace {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  businessId: string;

  @OneToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'businessId' })
  business!: Business;

  @Column({ type: 'json' })
  state: Record<string, unknown>;

  @UpdateDateColumn({ type: 'datetime', precision: 6 })
  updatedAt: Date;
}