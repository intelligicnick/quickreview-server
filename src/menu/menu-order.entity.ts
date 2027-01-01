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
import { Location } from '../locations/location.entity';

export enum MenuOrderStatus {
  NEW = 'new',
  ACCEPTED = 'accepted',
  READY = 'ready',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export enum MenuOrderSource {
  GUEST_QR = 'guest_qr',
  WAITER = 'waiter',
  MERCHANT = 'merchant',
}

export enum MenuOrderApprovalStatus {
  NONE = 'none',
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

export type MenuOrderLineExtraRecord = {
  id: string;
  name: string;
  priceInr: number;
};

export type MenuOrderLineRecord = {
  itemId: string;
  variantId: string | null;
  variantLabel: string | null;
  name: string;
  priceInr: number;
  qty: number;
  comboId?: string | null;
  comboDetail?: string | null;
  prepInstructions?: string | null;
  kitchenSection?: string | null;
  extras?: MenuOrderLineExtraRecord[];
};

@Entity('menu_orders')
@Index('IDX_menu_orders_location_created', ['locationId', 'createdAt'])
export class MenuOrder {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id: string;

  @BeforeInsert()
  assignId() {
    if (!this.id) this.id = newId();
  }

  @Column({ type: 'uuid' })
  locationId: string;

  @Column({ type: 'varchar', length: 20, default: MenuOrderStatus.NEW })
  status: MenuOrderStatus;

  @Column({ type: 'varchar', length: 32, nullable: true })
  guestMobile: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  guestName: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'int' })
  totalInr: number;

  @Column({ type: 'json' })
  lines: MenuOrderLineRecord[];

  @Column({ type: 'varchar', length: 36, nullable: true })
  crmQuotationId: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  crmSaleId: string | null;

  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  restaurantTableId: string | null;

  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  tableSessionId: string | null;

  @Column({ type: 'varchar', length: 24, nullable: true })
  orderSource: MenuOrderSource | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  assignedWaiterMemberId: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  createdByMemberId: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  guestSessionKeyHash: string | null;

  @Column({ type: 'varchar', length: 24, default: MenuOrderApprovalStatus.NONE })
  approvalStatus: MenuOrderApprovalStatus;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 64, nullable: true })
  idempotencyKey: string | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  fulfillmentType: string | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  tableLabel: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  deliveryAddress: string | null;

  @Column({ type: 'int', nullable: true })
  orderNumber: number | null;

  @CreateDateColumn({ type: 'datetime', precision: 6 })
  createdAt: Date;

  @UpdateDateColumn({ type: 'datetime', precision: 6 })
  updatedAt: Date;

  @ManyToOne(() => Location, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'locationId' })
  location?: Location;
}