import { IsArray, IsBoolean, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, MaxLength, Min } from 'class-validator';
import { CreatePublicMenuOrderDto } from '../menu/dto/menu-order.dto';
import { RestaurantServiceRequestStatus } from './entities/restaurant-service-request.entity';
import { ALL_RESTAURANT_MODULE_IDS, type RestaurantModuleId } from './restaurant-module-ids';

export class ModuleParams {
  @IsUUID('4') locationId!: string;
  @IsIn(ALL_RESTAURANT_MODULE_IDS) moduleId!: RestaurantModuleId;
}

export class ModuleToggle {
  @IsBoolean() enabled!: boolean;
}

export class CreateSection {
  @Matches(/\S/) @MaxLength(120) name!: string;
}

export class CreateTable {
  @Matches(/\S/) @MaxLength(32) label!: string;
  @IsOptional() @IsInt() @Min(1) capacity?: number;
  @IsOptional() @IsUUID('4') sectionId?: string | null;
}

export class OpenSession {
  @IsUUID('4') tableId!: string;
  @IsOptional() @IsInt() @Min(1) guestCount?: number;
}

export class GuestAssistance {
  @Matches(/\S/) @MaxLength(48) tableToken!: string;
  @Matches(/\S/) @MaxLength(48) requestType!: string;
  @IsOptional() @IsString() @MaxLength(500) customText?: string;
}

export class UpdateAssistance {
  @IsEnum(RestaurantServiceRequestStatus) status!: RestaurantServiceRequestStatus;
}

export class ReviewedOrders {
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) reviewedOrderIds?: string[];
}

export class SessionBill extends ReviewedOrders {
  @IsOptional() @IsInt() @Min(0) tipInr?: number;
}

export class WaiterOrder extends CreatePublicMenuOrderDto {
  @IsUUID('4') tableId!: string;
}
