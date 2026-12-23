import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class MenuComboLineInputDto {
  @IsUUID('4')
  itemId!: string;

  @IsOptional()
  @IsUUID('4')
  variantId?: string | null;
}

export class CreateMenuComboDto {
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => MenuComboLineInputDto)
  lines!: MenuComboLineInputDto[];

  @IsIn(['percent', 'inr'])
  discountType!: 'percent' | 'inr';

  @IsNumber()
  @Min(0)
  discountValue!: number;

  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;
}

export class UpdateMenuComboDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => MenuComboLineInputDto)
  lines?: MenuComboLineInputDto[];

  @IsOptional()
  @IsIn(['percent', 'inr'])
  discountType?: 'percent' | 'inr';

  @IsOptional()
  @IsNumber()
  @Min(0)
  discountValue?: number;

  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;
}