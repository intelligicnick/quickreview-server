import { MigrationInterface, QueryRunner } from 'typeorm';

export class MenuCombos1741400000000 implements MigrationInterface {
  name = 'MenuCombos1741400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE \`menu_combos\` (
        \`id\` varchar(36) NOT NULL,
        \`locationId\` varchar(36) NOT NULL,
        \`name\` varchar(160) NOT NULL,
        \`description\` text NULL,
        \`lines\` json NOT NULL,
        \`discountType\` varchar(10) NOT NULL,
        \`discountValue\` double NOT NULL,
        \`isAvailable\` tinyint NOT NULL DEFAULT 1,
        \`sortOrder\` int NOT NULL DEFAULT 0,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_menu_combos_location\` (\`locationId\`),
        CONSTRAINT \`FK_menu_combos_location\` FOREIGN KEY (\`locationId\`) REFERENCES \`locations\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE `menu_combos`');
  }
}