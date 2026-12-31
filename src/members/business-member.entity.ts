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
import { Business } from '../businesses/business.entity';
import { User } from '../users/user.entity';
import { MemberRole } from './member-role.enum';
import { MemberStatus } from './member-status.enum';

@Entity('business_members')
@Index(['businessId', 'userId'], { unique: true })
export class BusinessMember {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id: string;

  @Index()
  @Column({ type: 'varchar', length: 36 })
  businessId: string;

  @ManyToOne(() => Business, (business) => business.members, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'businessId' })
  business: Business;

  @Index()
  @Column({ type: 'varchar', length: 36 })
  userId: string;

  @ManyToOne(() => User, (user) => user.memberships, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column({ type: 'varchar', length: 32 })
  role: MemberRole;

  @Column({ type: 'varchar', length: 16, default: MemberStatus.ACTIVE })
  status: MemberStatus;

  /** Optional 4–6 digit floor PIN for quick waiter/kitchen login. */
  @Column({ type: 'varchar', length: 128, nullable: true })
  pinHash: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @BeforeInsert()
  assignId(): void {
    if (!this.id) this.id = newId();
  }
}
