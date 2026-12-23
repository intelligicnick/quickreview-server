import { MigrationInterface, QueryRunner } from 'typeorm';

export class LocationMenuCart1741000000000 implements MigrationInterface {
  name = 'LocationMenuCart1741000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasColumn('locations', 'menuCartEnabled')) return;
    await queryRunner.query(
      `ALTER TABLE \`locations\` ADD \`menuCartEnabled\` tinyint NOT NULL DEFAULT 0`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE \`locations\` DROP COLUMN \`menuCartEnabled\``);
  }
}