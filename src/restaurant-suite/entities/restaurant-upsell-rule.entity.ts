import { BeforeInsert, Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { newId } from '../../common/utils/crypto';

@Entity('restaurant_upsell_rules')
export class RestaurantUpsellRule {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id!: string;

  @BeforeInsert()
  assignId() {
    if (!this.id) this.id = newId();
  }

  @Index()
  @Column({ type: 'varchar', length: 36 })
  locationId!: string;

  @Column({ type: 'varchar', length: 36, nullable: true })
  triggerItemId!: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  triggerCategoryId!: string | null;

  @Column({ type: 'json' })
  recommendItemIds!: string[];

  @Column({ type: 'int', nullable: true })
  minCartInr!: number | null;

  @Column({ type: 'boolean', default: true })
  isEnabled!: boolean;
}