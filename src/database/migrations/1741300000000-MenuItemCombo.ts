import { MigrationInterface, QueryRunner } from 'typeorm';

export class MenuItemCombo1741300000000 implements MigrationInterface {
  name = 'MenuItemCombo1741300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasColumn('menu_items', 'isCombo')) return;
    await queryRunner.query(
      `ALTER TABLE \`menu_items\` ADD \`isCombo\` tinyint NOT NULL DEFAULT 0`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE \`menu_items\` DROP COLUMN \`isCombo\``);
  }
}