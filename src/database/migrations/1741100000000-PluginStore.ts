import { MigrationInterface, QueryRunner } from 'typeorm';

export class PluginStore1741100000000 implements MigrationInterface {
  name = 'PluginStore1741100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE \`plugin_registry\` (
        \`id\` varchar(36) NOT NULL,
        \`slug\` varchar(80) NOT NULL,
        \`handlerId\` varchar(80) NOT NULL,
        \`name\` varchar(160) NOT NULL,
        \`shortDescription\` varchar(500) NOT NULL,
        \`longDescription\` text NULL,
        \`listing\` json NOT NULL,
        \`publicationStatus\` varchar(24) NOT NULL DEFAULT 'draft',
        \`globallyDisabled\` tinyint NOT NULL DEFAULT 0,
        \`sortOrder\` int NOT NULL DEFAULT 0,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`IDX_plugin_registry_slug\` (\`slug\`),
        INDEX \`IDX_plugin_registry_pub\` (\`publicationStatus\`, \`globallyDisabled\`)
      ) ENGINE=InnoDB
    `);
    await queryRunner.query(`
      CREATE TABLE \`business_plugin_installations\` (
        \`businessId\` varchar(36) NOT NULL,
        \`pluginId\` varchar(36) NOT NULL,
        \`status\` varchar(24) NOT NULL DEFAULT 'installed',
        \`config\` json NOT NULL,
        \`installedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`businessId\`, \`pluginId\`),
        CONSTRAINT \`FK_bpi_business\` FOREIGN KEY (\`businessId\`) REFERENCES \`businesses\`(\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`FK_bpi_plugin\` FOREIGN KEY (\`pluginId\`) REFERENCES \`plugin_registry\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE `business_plugin_installations`');
    await queryRunner.query('DROP TABLE `plugin_registry`');
  }
}