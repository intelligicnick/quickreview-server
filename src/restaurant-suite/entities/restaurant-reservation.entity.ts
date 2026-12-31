import { BeforeInsert, Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';
import { newId } from '../../common/utils/crypto';

@Entity('restaurant_reservations')
@Index('IDX_restaurant_reservations_location_starts', ['locationId', 'startsAt'])
export class RestaurantReservation {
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

  @Column({ type: 'datetime', precision: 6 })
  startsAt!: Date;

  @Column({ type: 'int', default: 90 })
  durationMinutes!: number;

  @Column({ type: 'varchar', length: 36, nullable: true })
  sectionId!: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  tableId!: string | null;

  @Column({ type: 'varchar', length: 24, default: 'pending' })
  status!: string;

  @Column({ type: 'text', nullable: true })
  note!: string | null;

  @CreateDateColumn({ type: 'datetime', precision: 6 })
  createdAt!: Date;
}