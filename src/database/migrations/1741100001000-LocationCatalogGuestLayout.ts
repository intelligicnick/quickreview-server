import { MigrationInterface, QueryRunner } from 'typeorm';

export class LocationCatalogGuestLayout1741100001000 implements MigrationInterface {
  name = 'LocationCatalogGuestLayout1741100001000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasColumn('locations', 'catalogGuestLayout')) return;
    await queryRunner.query(
      `ALTER TABLE \`locations\` ADD \`catalogGuestLayout\` varchar(8) NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE \`locations\` DROP COLUMN \`catalogGuestLayout\``);
  }
}