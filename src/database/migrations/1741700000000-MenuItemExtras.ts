import { MigrationInterface, QueryRunner } from 'typeorm';

export class MenuItemExtras1741700000000 implements MigrationInterface {
  name = 'MenuItemExtras1741700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('menu_item_extras')) return;
    await queryRunner.query(`
      CREATE TABLE \`menu_item_extras\` (
        \`id\` varchar(36) NOT NULL,
        \`itemId\` varchar(36) NOT NULL,
        \`name\` varchar(80) NOT NULL,
        \`sortOrder\` int NOT NULL DEFAULT 0,
        \`priceInr\` double NOT NULL DEFAULT 0,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_menu_item_extras_itemId\` (\`itemId\`),
        CONSTRAINT \`FK_menu_item_extras_item\` FOREIGN KEY (\`itemId\`) REFERENCES \`menu_items\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS `menu_item_extras`');
  }
}