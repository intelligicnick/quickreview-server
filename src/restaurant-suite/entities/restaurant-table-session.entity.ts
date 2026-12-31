import { BeforeInsert, Column, CreateDateColumn, Entity, Index, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import { newId } from '../../common/utils/crypto';

export enum RestaurantTableSessionStatus {
  OPEN = 'open',
  CLOSED = 'closed',
}

@Entity('restaurant_table_sessions')
@Index('IDX_restaurant_sessions_location_table', ['locationId', 'tableId', 'status'])
export class RestaurantTableSession {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id!: string;

  @BeforeInsert()
  assignId() {
    if (!this.id) this.id = newId();
  }

  @Column({ type: 'varchar', length: 36 })
  locationId!: string;

  @Column({ type: 'varchar', length: 36 })
  tableId!: string;

  @Column({ type: 'varchar', length: 24, default: RestaurantTableSessionStatus.OPEN })
  status!: RestaurantTableSessionStatus;

  @Column({ type: 'int', nullable: true })
  guestCount!: number | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  waiterMemberId!: string | null;

  @Column({ type: 'datetime', precision: 6 })
  openedAt!: Date;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  closedAt!: Date | null;

  @CreateDateColumn({ type: 'datetime', precision: 6 })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'datetime', precision: 6 })
  updatedAt!: Date;
}