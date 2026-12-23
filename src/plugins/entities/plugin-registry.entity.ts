import {
  BeforeInsert,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { newId } from '../../common/utils/crypto';
import { PluginPublicationStatus } from '../enums/plugin-publication-status.enum';
import type { PluginListingJson } from '../plugin-listing.types';

@Entity('plugin_registry')
@Index(['slug'], { unique: true })
@Index(['publicationStatus', 'globallyDisabled'])
export class PluginRegistry {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id: string;

  @Column({ type: 'varchar', length: 80 })
  slug: string;

  @Column({ type: 'varchar', length: 80 })
  handlerId: string;

  @Column({ type: 'varchar', length: 160 })
  name: string;

  @Column({ type: 'varchar', length: 500 })
  shortDescription: string;

  @Column({ type: 'text', nullable: true })
  longDescription: string | null;

  @Column({ type: 'json' })
  listing: PluginListingJson;

  @Column({ type: 'varchar', length: 24, default: PluginPublicationStatus.DRAFT })
  publicationStatus: PluginPublicationStatus;

  @Column({ type: 'boolean', default: false })
  globallyDisabled: boolean;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @BeforeInsert()
  assignId(): void {
    if (!this.id) this.id = newId();
  }
}