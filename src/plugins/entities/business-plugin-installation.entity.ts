import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Business } from '../../businesses/business.entity';
import { PluginInstallationStatus } from '../enums/plugin-installation-status.enum';
import type { BusinessPluginConfig } from '../plugin-listing.types';
import { PluginRegistry } from './plugin-registry.entity';

@Entity('business_plugin_installations')
export class BusinessPluginInstallation {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  businessId: string;

  @PrimaryColumn({ type: 'varchar', length: 36 })
  pluginId: string;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'businessId' })
  business!: Business;

  @ManyToOne(() => PluginRegistry, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'pluginId' })
  plugin!: PluginRegistry;

  @Column({ type: 'varchar', length: 24, default: PluginInstallationStatus.INSTALLED })
  status: PluginInstallationStatus;

  @Column({ type: 'json' })
  config: BusinessPluginConfig;

  @CreateDateColumn()
  installedAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}