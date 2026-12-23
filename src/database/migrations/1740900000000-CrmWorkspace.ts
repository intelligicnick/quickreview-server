import { MigrationInterface, QueryRunner } from 'typeorm';

export class CrmWorkspace1740900000000 implements MigrationInterface {
  name = 'CrmWorkspace1740900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE \`crm_workspaces\` (
        \`businessId\` varchar(36) NOT NULL,
        \`state\` json NOT NULL,
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`businessId\`),
        CONSTRAINT \`FK_crm_workspaces_business\` FOREIGN KEY (\`businessId\`) REFERENCES \`businesses\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE `crm_workspaces`');
  }
}