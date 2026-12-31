import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ERROR_CODES } from '../common/constants';
import { hashPassword, verifyPassword } from '../common/utils/crypto';
import { MemberStatus } from './member-status.enum';
import { MemberRole, RESTAURANT_FLOOR_ROLES } from './member-role.enum';
import { BusinessMember } from './business-member.entity';
import { UsersService } from '../users/users.service';

@Injectable()
export class StaffPinService {
  constructor(
    @InjectRepository(BusinessMember) private readonly members: Repository<BusinessMember>,
    private readonly users: UsersService,
  ) {}

  async setPin(userId: string, businessId: string, pin: string) {
    const member = await this.members.findOne({ where: { userId, businessId } });
    if (!member) {
      throw new BadRequestException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Membership not found',
      });
    }
    if (!/^\d{4,6}$/.test(pin)) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'PIN must be 4–6 digits',
      });
    }
    member.pinHash = await hashPassword(pin);
    await this.members.save(member);
    return { ok: true };
  }

  async verifyStaffPin(businessId: string, email: string, pin: string) {
    const user = await this.users.findByEmail(email.toLowerCase().trim());
    if (!user?.isActive) {
      throw new UnauthorizedException({
        code: ERROR_CODES.INVALID_CREDENTIALS,
        message: 'Invalid credentials',
      });
    }
    const member = await this.members.findOne({ where: { businessId, userId: user.id } });
    if (!member || member.status !== MemberStatus.ACTIVE || !member.pinHash) {
      throw new UnauthorizedException({
        code: ERROR_CODES.INVALID_CREDENTIALS,
        message: 'Invalid credentials',
      });
    }
    const pinRoles: MemberRole[] = [...RESTAURANT_FLOOR_ROLES, MemberRole.STAFF];
    if (!pinRoles.includes(member.role)) {
      throw new UnauthorizedException({
        code: ERROR_CODES.FORBIDDEN,
        message: 'Staff PIN login is not enabled for this role',
      });
    }
    const ok = await verifyPassword(pin, member.pinHash);
    if (!ok) {
      throw new UnauthorizedException({
        code: ERROR_CODES.INVALID_CREDENTIALS,
        message: 'Invalid credentials',
      });
    }
    return { user, member };
  }
}