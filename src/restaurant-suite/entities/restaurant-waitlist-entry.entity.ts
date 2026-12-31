import { BeforeInsert, Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';
import { newId } from '../../common/utils/crypto';

@Entity('restaurant_waitlist_entries')
@Index('IDX_restaurant_waitlist_location', ['locationId', 'status'])
export class RestaurantWaitlistEntry {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id!: string;

  @BeforeInsert()
  assignId() {
    if (!this.id) this.id = newId();
  }

  @Column({ type: 'varchar', length: 36 })
  locationId!: string;

  @Column({ type: 'varchar', length: 160 })
  customerName!: string;

  @Column({ type: 'varchar', length: 32 })
  mobile!: string;

  @Column({ type: 'int' })
  guests!: number;

  @Column({ type: 'varchar', length: 36, nullable: true })
  preferredSectionId!: string | null;

  @Column({ type: 'varchar', length: 24, default: 'waiting' })
  status!: string;

  @Column({ type: 'varchar', length: 36, nullable: true })
  tableId!: string | null;

  @CreateDateColumn({ type: 'datetime', precision: 6 })
  createdAt!: Date;
}