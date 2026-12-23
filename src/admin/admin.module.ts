import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Business } from '../businesses/business.entity';
import { Location } from '../locations/location.entity';
import { BusinessMember } from '../members/business-member.entity';
import { MembersModule } from '../members/members.module';
import { User } from '../users/user.entity';
import { UsersModule } from '../users/users.module';
import { AdminBootstrap } from './admin.bootstrap';
import { AdminController } from './admin.controller';
import { PlatformModule } from '../platform/platform.module';
import { ReviewEvent } from '../review/review-event.entity';
import { RevisitVisit } from '../revisit/revisit-visit.entity';
import { ScannedContact } from '../scan/scanned-contact.entity';
import { QrCode } from '../platform/entities/qr-code.entity';
import { AdminEvent } from './admin-event.entity';
import { AdminPlatformService } from './admin-platform.service';
import { AdminService } from './admin.service';
import { SuperAdminGuard } from './guards/super-admin.guard';
import { CounterSaleModule } from '../counter-sale/counter-sale.module';

@Module({
  imports: [
    UsersModule,
    MembersModule,
    AuthModule,
    PlatformModule,
    forwardRef(() => CounterSaleModule),
    TypeOrmModule.forFeature([
      User,
      Business,
      Location,
      BusinessMember,
      AdminEvent,
      ReviewEvent,
      RevisitVisit,
      ScannedContact,
      QrCode,
    ]),
  ],
  controllers: [AdminController],
  providers: [AdminService, AdminPlatformService, AdminBootstrap, SuperAdminGuard],
  exports: [AdminPlatformService],
})
export class AdminModule {}
