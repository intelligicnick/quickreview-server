import { IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class StaffPinLoginDto {
  @IsUUID('4')
  businessId!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(6)
  pin!: string;
}