import { BeforeInsert, Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { newId } from '../../common/utils/crypto';

@Entity('restaurant_menu_schedules')
export class RestaurantMenuSchedule {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id!: string;

  @BeforeInsert()
  assignId() {
    if (!this.id) this.id = newId();
  }

  @Index()
  @Column({ type: 'varchar', length: 36 })
  locationId!: string;

  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @Column({ type: 'json' })
  daysOfWeek!: number[];

  @Column({ type: 'int' })
  startMinutes!: number;

  @Column({ type: 'int' })
  endMinutes!: number;

  @Column({ type: 'json', nullable: true })
  itemIds!: string[] | null;

  @Column({ type: 'json', nullable: true })
  categoryIds!: string[] | null;

  @Column({ type: 'boolean', default: true })
  isEnabled!: boolean;
}