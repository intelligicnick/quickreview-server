import {
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PluginPublicationStatus } from '../enums/plugin-publication-status.enum';
import type { PluginFunctionDefinition, PluginListingJson } from '../plugin-listing.types';

export class PluginStoreQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string;
}

export class PluginContribQueryDto {
  @IsString()
  @MaxLength(80)
  surface: string;

  @IsOptional()
  @IsString()
  @MaxLength(36)
  locationId?: string;
}

export class UpdatePluginConfigDto {
  @IsObject()
  config: Record<string, unknown>;
}

export class UninstallPluginDto {
  @IsOptional()
  @IsBoolean()
  purgeData?: boolean;
}

export class CreatePluginRegistryDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  slug: string;

  @IsString()
  @MaxLength(80)
  handlerId: string;

  @IsString()
  @MaxLength(160)
  name: string;

  @IsString()
  @MaxLength(500)
  shortDescription: string;

  @IsOptional()
  @IsString()
  @MaxLength(20000)
  longDescription?: string | null;

  @IsObject()
  listing: PluginListingJson;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(9999)
  sortOrder?: number;

  @IsOptional()
  @IsObject()
  functionDefinition?: PluginFunctionDefinition;
}

export class UpdatePluginRegistryDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  slug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  handlerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  shortDescription?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20000)
  longDescription?: string | null;

  @IsOptional()
  @IsObject()
  listing?: PluginListingJson;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(9999)
  sortOrder?: number;

  @IsOptional()
  @IsIn(Object.values(PluginPublicationStatus))
  publicationStatus?: PluginPublicationStatus;

  @IsOptional()
  @IsBoolean()
  globallyDisabled?: boolean;
}

export class SetGlobalDisableDto {
  @IsBoolean()
  disabled: boolean;
}