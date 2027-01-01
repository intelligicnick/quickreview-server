import { MigrationInterface, QueryRunner } from 'typeorm';

export class MenuOrderGuestName1741800000000 implements MigrationInterface {
  name = 'MenuOrderGuestName1741800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('menu_orders');
    if (table?.findColumnByName('guestName')) return;
    await queryRunner.query(
      'ALTER TABLE `menu_orders` ADD `guestName` varchar(120) NULL',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE `menu_orders` DROP COLUMN `guestName`');
  }
}