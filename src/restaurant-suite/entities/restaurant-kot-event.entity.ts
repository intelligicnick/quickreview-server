import { BeforeInsert, Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';
import { newId } from '../../common/utils/crypto';

@Entity('restaurant_kot_events')
@Index('IDX_restaurant_kot_order_rev', ['orderId', 'revision'], { unique: true })
export class RestaurantKotEvent {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id!: string;

  @BeforeInsert()
  assignId() {
    if (!this.id) this.id = newId();
  }

  @Column({ type: 'varchar', length: 36 })
  locationId!: string;

  @Column({ type: 'varchar', length: 36 })
  orderId!: string;

  @Column({ type: 'int', default: 1 })
  revision!: number;

  @Column({ type: 'varchar', length: 32 })
  kotRef!: string;

  @Column({ type: 'json' })
  payload!: Record<string, unknown>;

  @CreateDateColumn({ type: 'datetime', precision: 6 })
  createdAt!: Date;
}