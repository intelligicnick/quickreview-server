import { IsObject, IsOptional } from 'class-validator';

export class ReplaceCrmStateDto {
  @IsObject()
  state!: Record<string, unknown>;
}

export class ImportCrmStateDto {
  @IsObject()
  state!: Record<string, unknown>;

  /** When true, overwrite existing server data. */
  @IsOptional()
  force?: boolean;
}