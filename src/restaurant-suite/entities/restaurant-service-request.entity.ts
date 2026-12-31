import { BeforeInsert, Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';
import { newId } from '../../common/utils/crypto';

export enum RestaurantServiceRequestStatus {
  PENDING = 'pending',
  ACKNOWLEDGED = 'acknowledged',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

@Entity('restaurant_service_requests')
@Index('IDX_restaurant_requests_location_status', ['locationId', 'status'])
export class RestaurantServiceRequest {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id!: string;

  @BeforeInsert()
  assignId() {
    if (!this.id) this.id = newId();
  }

  @Column({ type: 'varchar', length: 36 })
  locationId!: string;

  @Column({ type: 'varchar', length: 36 })
  tableSessionId!: string;

  @Column({ type: 'varchar', length: 36 })
  tableId!: string;

  @Column({ type: 'varchar', length: 48 })
  requestType!: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  customText!: string | null;

  @Column({ type: 'varchar', length: 24, default: RestaurantServiceRequestStatus.PENDING })
  status!: RestaurantServiceRequestStatus;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  acknowledgedAt!: Date | null;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  completedAt!: Date | null;

  @CreateDateColumn({ type: 'datetime', precision: 6 })
  createdAt!: Date;
}