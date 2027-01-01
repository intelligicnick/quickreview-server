import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { MenuOrderStatus } from '../menu-order.entity';

export class MenuOrderLineDto {
  @IsUUID('4')
  itemId!: string;

  @IsOptional()
  @IsUUID('4')
  variantId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  variantLabel?: string | null;

  @IsString()
  @MaxLength(200)
  name!: string;

  @IsInt()
  @Min(0)
  priceInr!: number;

  @IsInt()
  @Min(1)
  qty!: number;

  @IsOptional()
  @IsUUID('4')
  comboId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  comboDetail?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  prepInstructions?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('4', { each: true })
  extraIds?: string[];
}

export class CreatePublicMenuOrderDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => MenuOrderLineDto)
  lines!: MenuOrderLineDto[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  guestMobile?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  guestName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(48)
  tableToken?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  guestSessionKey?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  idempotencyKey?: string;
}

export class UpdateMenuOrderStatusDto {
  @IsEnum(MenuOrderStatus)
  status!: MenuOrderStatus;
}