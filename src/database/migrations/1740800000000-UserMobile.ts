import { MigrationInterface, QueryRunner } from 'typeorm';

export class UserMobile1740800000000 implements MigrationInterface {
  name = 'UserMobile1740800000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn('users', 'mobile'))) {
      await queryRunner.query(`ALTER TABLE \`users\` ADD \`mobile\` varchar(16) NULL`);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasColumn('users', 'mobile')) {
      await queryRunner.query(`ALTER TABLE \`users\` DROP COLUMN \`mobile\``);
    }
  }
}