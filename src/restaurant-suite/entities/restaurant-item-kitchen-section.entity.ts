import { BeforeInsert, Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { newId } from '../../common/utils/crypto';

@Entity('restaurant_item_kitchen_sections')
export class RestaurantItemKitchenSection {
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
  menuItemId!: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  menuCategoryId!: string | null;

  @Column({ type: 'varchar', length: 80 })
  sectionName!: string;
}