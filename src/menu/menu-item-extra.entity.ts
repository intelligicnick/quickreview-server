import {
  BeforeInsert,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { newId } from '../common/utils/crypto';
import { MenuItem } from './menu-item.entity';

/** Paid or free add-on for a menu item (e.g. Add ghee, Without curry patta). */
@Entity('menu_item_extras')
export class MenuItemExtra {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id: string;

  @Index()
  @Column({ type: 'varchar', length: 36 })
  itemId: string;

  @ManyToOne(() => MenuItem, (item) => item.extras, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'itemId' })
  item: MenuItem;

  @Column({ type: 'varchar', length: 80 })
  name: string;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  @Column({ type: 'double', default: 0 })
  priceInr: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @BeforeInsert()
  assignId(): void {
    if (!this.id) this.id = newId();
  }
}