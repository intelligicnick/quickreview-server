import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessMember } from './business-member.entity';
import { MembersService } from './members.service';
import { StaffPinService } from './staff-pin.service';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [TypeOrmModule.forFeature([BusinessMember]), UsersModule],
  providers: [MembersService, StaffPinService],
  exports: [MembersService, StaffPinService, TypeOrmModule],
})
export class MembersModule {}
