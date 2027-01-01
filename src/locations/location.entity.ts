import {
  BeforeInsert,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { newId } from '../common/utils/crypto';
import { jsonStringArrayTransformer } from '../common/utils/json-string-array';
import { Business } from '../businesses/business.entity';
import { BusinessCategory } from '../catalog/business-category.enum';
import { CatalogType } from '../catalog/catalog-type.enum';
import { LocationMenuMode } from './location-menu-mode.enum';
import { LocationStatus } from './location-status.enum';

@Entity('locations')
export class Location {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id: string;

  @Index()
  @Column({ type: 'varchar', length: 36 })
  businessId: string;

  @ManyToOne(() => Business, (business) => business.locations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'businessId' })
  business: Business;

  @Column({ type: 'varchar', length: 160 })
  name: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  address: string | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  phone: string | null;

  /** Daily opening time (HH:MM, IST). Null = hours hidden, treated as always open. */
  @Column({ type: 'varchar', length: 5, nullable: true })
  opensAt: string | null;

  @Column({ type: 'varchar', length: 5, nullable: true })
  closesAt: string | null;

  @Column({ type: 'varchar', length: 254, nullable: true })
  email: string | null;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  googleReviewUrl: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  googlePlaceId: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  gbpLocationName: string | null;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 12, nullable: true })
  reviewCode: string | null;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 80, nullable: true })
  slug: string | null;

  @Column({ type: 'varchar', length: 16, default: LocationMenuMode.FOOD })
  menuMode: LocationMenuMode;

  @Column({ type: 'varchar', length: 32, nullable: true })
  businessCategory: BusinessCategory | null;

  @Column({ type: 'text', transformer: jsonStringArrayTransformer })
  businessSubcategories: string[];

  @Column({ type: 'varchar', length: 16, nullable: true })
  catalogType: CatalogType | null;

  @Column({ type: 'datetime', nullable: true })
  quickCommerceSetupAt: Date | null;

  /** `local:banner` for uploaded storefront image, or https URL. */
  @Column({ type: 'varchar', length: 1000, nullable: true })
  catalogBannerUrl: string | null;

  /** Guest catalogue: add-to-cart and place order (e.g. WhatsApp). */
  @Column({ type: 'boolean', default: false })
  menuCartEnabled: boolean;

  /** Merchant override for guest menu layout; null uses category default. */
  @Column({ type: 'varchar', length: 8, nullable: true })
  catalogGuestLayout: 'list' | 'tile' | null;

  @Column({ type: 'int', default: 0 })
  scanCount: number;

  @Column({ type: 'datetime', nullable: true })
  metricsRefreshedAt: Date | null;

  @Column({ type: 'varchar', length: 16, default: LocationStatus.ACTIVE })
  status: LocationStatus;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @DeleteDateColumn()
  deletedAt: Date | null;

  @BeforeInsert()
  assignId(): void {
    if (!this.id) this.id = newId();
    if (this.businessSubcategories == null) this.businessSubcategories = [];
  }
}
