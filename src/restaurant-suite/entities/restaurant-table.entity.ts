import { BeforeInsert, Column, CreateDateColumn, Entity, Index, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import { newId } from '../../common/utils/crypto';

@Entity('restaurant_tables')
export class RestaurantTable {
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
  sectionId!: string | null;

  @Column({ type: 'varchar', length: 32 })
  label!: string;

  @Column({ type: 'int', default: 4 })
  capacity!: number;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ type: 'datetime', nullable: true })
  archivedAt!: Date | null;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 48 })
  qrToken!: string;

  @Column({ type: 'varchar', length: 36, nullable: true })
  assignedWaiterMemberId!: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  qrCodeId!: string | null;

  @CreateDateColumn({ type: 'datetime', precision: 6 })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'datetime', precision: 6 })
  updatedAt!: Date;
}