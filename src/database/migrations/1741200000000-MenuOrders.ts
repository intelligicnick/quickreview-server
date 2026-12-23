import { MigrationInterface, QueryRunner } from 'typeorm';

export class MenuOrders1741200000000 implements MigrationInterface {
  name = 'MenuOrders1741200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE \`menu_orders\` (
        \`id\` varchar(36) NOT NULL,
        \`locationId\` varchar(36) NOT NULL,
        \`status\` enum('new','accepted','ready','completed','cancelled') NOT NULL DEFAULT 'new',
        \`guestMobile\` varchar(32) NULL,
        \`note\` text NULL,
        \`totalInr\` int NOT NULL,
        \`lines\` json NOT NULL,
        \`crmQuotationId\` varchar(36) NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_menu_orders_location_created\` (\`locationId\`, \`createdAt\`),
        CONSTRAINT \`FK_menu_orders_location\` FOREIGN KEY (\`locationId\`) REFERENCES \`locations\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE `menu_orders`');
  }
}