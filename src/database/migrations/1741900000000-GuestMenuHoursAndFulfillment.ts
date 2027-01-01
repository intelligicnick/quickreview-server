import { MigrationInterface, QueryRunner } from 'typeorm';

export class GuestMenuHoursAndFulfillment1741900000000 implements MigrationInterface {
  name = 'GuestMenuHoursAndFulfillment1741900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn('locations', 'opensAt'))) {
      await queryRunner.query(`ALTER TABLE \`locations\` ADD \`opensAt\` varchar(5) NULL`);
    }
    if (!(await queryRunner.hasColumn('locations', 'closesAt'))) {
      await queryRunner.query(`ALTER TABLE \`locations\` ADD \`closesAt\` varchar(5) NULL`);
    }
    if (!(await queryRunner.hasColumn('menu_orders', 'fulfillmentType'))) {
      await queryRunner.query(`ALTER TABLE \`menu_orders\` ADD \`fulfillmentType\` varchar(16) NULL`);
    }
    if (!(await queryRunner.hasColumn('menu_orders', 'tableLabel'))) {
      await queryRunner.query(`ALTER TABLE \`menu_orders\` ADD \`tableLabel\` varchar(32) NULL`);
    }
    if (!(await queryRunner.hasColumn('menu_orders', 'deliveryAddress'))) {
      await queryRunner.query(`ALTER TABLE \`menu_orders\` ADD \`deliveryAddress\` varchar(500) NULL`);
    }
    if (!(await queryRunner.hasColumn('menu_orders', 'orderNumber'))) {
      await queryRunner.query(`ALTER TABLE \`menu_orders\` ADD \`orderNumber\` int NULL`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasColumn('menu_orders', 'orderNumber')) {
      await queryRunner.query(`ALTER TABLE \`menu_orders\` DROP COLUMN \`orderNumber\``);
    }
    if (await queryRunner.hasColumn('menu_orders', 'deliveryAddress')) {
      await queryRunner.query(`ALTER TABLE \`menu_orders\` DROP COLUMN \`deliveryAddress\``);
    }
    if (await queryRunner.hasColumn('menu_orders', 'tableLabel')) {
      await queryRunner.query(`ALTER TABLE \`menu_orders\` DROP COLUMN \`tableLabel\``);
    }
    if (await queryRunner.hasColumn('menu_orders', 'fulfillmentType')) {
      await queryRunner.query(`ALTER TABLE \`menu_orders\` DROP COLUMN \`fulfillmentType\``);
    }
    if (await queryRunner.hasColumn('locations', 'closesAt')) {
      await queryRunner.query(`ALTER TABLE \`locations\` DROP COLUMN \`closesAt\``);
    }
    if (await queryRunner.hasColumn('locations', 'opensAt')) {
      await queryRunner.query(`ALTER TABLE \`locations\` DROP COLUMN \`opensAt\``);
    }
  }
}