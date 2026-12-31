import { BeforeInsert, Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';
import { newId } from '../../common/utils/crypto';

@Entity('restaurant_manager_approvals')
@Index('IDX_restaurant_approvals_location', ['locationId', 'status'])
export class RestaurantManagerApproval {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id!: string;

  @BeforeInsert()
  assignId() {
    if (!this.id) this.id = newId();
  }

  @Column({ type: 'varchar', length: 36 })
  locationId!: string;

  @Column({ type: 'varchar', length: 48 })
  actionType!: string;

  @Column({ type: 'varchar', length: 24, default: 'pending' })
  status!: string;

  @Column({ type: 'varchar', length: 36 })
  requestedByMemberId!: string;

  @Column({ type: 'varchar', length: 36, nullable: true })
  approvedByMemberId!: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  reason!: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  referenceId!: string | null;

  @Column({ type: 'json', nullable: true })
  payload!: Record<string, unknown> | null;

  @CreateDateColumn({ type: 'datetime', precision: 6 })
  createdAt!: Date;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  resolvedAt!: Date | null;
}