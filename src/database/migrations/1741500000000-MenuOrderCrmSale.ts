import { MigrationInterface, QueryRunner } from 'typeorm';

export class MenuOrderCrmSale1741500000000 implements MigrationInterface {
  name = 'MenuOrderCrmSale1741500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `menu_orders` ADD `crmSaleId` varchar(36) NULL',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE `menu_orders` DROP COLUMN `crmSaleId`');
  }
}