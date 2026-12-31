import { BeforeInsert, Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';
import { newId } from '../../common/utils/crypto';

@Entity('restaurant_session_bills')
@Index('IDX_restaurant_session_bill_session', ['tableSessionId'], { unique: true })
export class RestaurantSessionBill {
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

  @Column({ type: 'json' })
  orderIds!: string[];

  @Column({ type: 'int' })
  totalInr!: number;

  @Column({ type: 'varchar', length: 24, default: 'open' })
  status!: string;

  @Column({ type: 'int', default: 0 })
  tipInr!: number;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  settledAt!: Date | null;

  @CreateDateColumn({ type: 'datetime', precision: 6 })
  createdAt!: Date;
}