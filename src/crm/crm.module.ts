import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Location } from '../locations/location.entity';
import { MembersModule } from '../members/members.module';
import { PlatformModule } from '../platform/platform.module';
import { CrmController } from './crm.controller';
import { CrmService } from './crm.service';
import { CrmWorkspace } from './crm-workspace.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([CrmWorkspace, Location]),
    MembersModule,
    PlatformModule,
  ],
  controllers: [CrmController],
  providers: [CrmService],
  exports: [CrmService],
})
export class CrmModule {}