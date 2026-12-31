import { MigrationInterface, QueryRunner } from 'typeorm';

export class RestaurantSuite1741600000000 implements MigrationInterface {
  name = 'RestaurantSuite1741600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `business_members` ADD `pinHash` varchar(128) NULL',
    );
    await queryRunner.query(
      `ALTER TABLE \`menu_orders\` ADD \`restaurantTableId\` varchar(36) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`menu_orders\` ADD \`tableSessionId\` varchar(36) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`menu_orders\` ADD \`orderSource\` varchar(24) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`menu_orders\` ADD \`assignedWaiterMemberId\` varchar(36) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`menu_orders\` ADD \`createdByMemberId\` varchar(36) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`menu_orders\` ADD \`guestSessionKeyHash\` varchar(64) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`menu_orders\` ADD \`approvalStatus\` varchar(24) NOT NULL DEFAULT 'none'`,
    );
    await queryRunner.query(
      `ALTER TABLE \`menu_orders\` ADD \`idempotencyKey\` varchar(64) NULL`,
    );
    await queryRunner.query(
      'CREATE UNIQUE INDEX `IDX_menu_orders_idempotency` ON `menu_orders` (`idempotencyKey`)',
    );
    await queryRunner.query(
      'CREATE INDEX `IDX_menu_orders_restaurant_table` ON `menu_orders` (`restaurantTableId`)',
    );
    await queryRunner.query(
      'CREATE INDEX `IDX_menu_orders_table_session` ON `menu_orders` (`tableSessionId`)',
    );
    await queryRunner.query(
      `ALTER TABLE \`qr_codes\` ADD \`restaurantTableId\` varchar(36) NULL`,
    );
    await queryRunner.query(
      'CREATE INDEX `IDX_qr_codes_restaurant_table` ON `qr_codes` (`restaurantTableId`)',
    );

    await queryRunner.query(`
      CREATE TABLE \`restaurant_sections\` (
        \`id\` varchar(36) NOT NULL,
        \`locationId\` varchar(36) NOT NULL,
        \`name\` varchar(120) NOT NULL,
        \`sortOrder\` int NOT NULL DEFAULT 0,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_restaurant_sections_location\` (\`locationId\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`restaurant_tables\` (
        \`id\` varchar(36) NOT NULL,
        \`locationId\` varchar(36) NOT NULL,
        \`sectionId\` varchar(36) NULL,
        \`label\` varchar(32) NOT NULL,
        \`capacity\` int NOT NULL DEFAULT 4,
        \`isActive\` tinyint NOT NULL DEFAULT 1,
        \`archivedAt\` datetime NULL,
        \`qrToken\` varchar(48) NOT NULL,
        \`assignedWaiterMemberId\` varchar(36) NULL,
        \`qrCodeId\` varchar(36) NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`IDX_restaurant_tables_token\` (\`qrToken\`),
        INDEX \`IDX_restaurant_tables_location\` (\`locationId\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`restaurant_table_sessions\` (
        \`id\` varchar(36) NOT NULL,
        \`locationId\` varchar(36) NOT NULL,
        \`tableId\` varchar(36) NOT NULL,
        \`status\` varchar(24) NOT NULL DEFAULT 'open',
        \`guestCount\` int NULL,
        \`waiterMemberId\` varchar(36) NULL,
        \`openedAt\` datetime(6) NOT NULL,
        \`closedAt\` datetime(6) NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_restaurant_sessions_location_table\` (\`locationId\`, \`tableId\`, \`status\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`restaurant_service_requests\` (
        \`id\` varchar(36) NOT NULL,
        \`locationId\` varchar(36) NOT NULL,
        \`tableSessionId\` varchar(36) NOT NULL,
        \`tableId\` varchar(36) NOT NULL,
        \`requestType\` varchar(48) NOT NULL,
        \`customText\` varchar(500) NULL,
        \`status\` varchar(24) NOT NULL DEFAULT 'pending',
        \`acknowledgedAt\` datetime(6) NULL,
        \`completedAt\` datetime(6) NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_restaurant_requests_location_status\` (\`locationId\`, \`status\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`restaurant_kot_events\` (
        \`id\` varchar(36) NOT NULL,
        \`locationId\` varchar(36) NOT NULL,
        \`orderId\` varchar(36) NOT NULL,
        \`revision\` int NOT NULL DEFAULT 1,
        \`kotRef\` varchar(32) NOT NULL,
        \`payload\` json NOT NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`IDX_restaurant_kot_order_rev\` (\`orderId\`, \`revision\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`restaurant_session_bills\` (
        \`id\` varchar(36) NOT NULL,
        \`locationId\` varchar(36) NOT NULL,
        \`tableSessionId\` varchar(36) NOT NULL,
        \`orderIds\` json NOT NULL,
        \`totalInr\` int NOT NULL,
        \`status\` varchar(24) NOT NULL DEFAULT 'open',
        \`tipInr\` int NOT NULL DEFAULT 0,
        \`settledAt\` datetime(6) NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`IDX_restaurant_session_bill_session\` (\`tableSessionId\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`restaurant_item_kitchen_sections\` (
        \`id\` varchar(36) NOT NULL,
        \`locationId\` varchar(36) NOT NULL,
        \`menuItemId\` varchar(36) NULL,
        \`menuCategoryId\` varchar(36) NULL,
        \`sectionName\` varchar(80) NOT NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_restaurant_kitchen_location\` (\`locationId\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`restaurant_menu_schedules\` (
        \`id\` varchar(36) NOT NULL,
        \`locationId\` varchar(36) NOT NULL,
        \`name\` varchar(120) NOT NULL,
        \`daysOfWeek\` json NOT NULL,
        \`startMinutes\` int NOT NULL,
        \`endMinutes\` int NOT NULL,
        \`itemIds\` json NULL,
        \`categoryIds\` json NULL,
        \`isEnabled\` tinyint NOT NULL DEFAULT 1,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_restaurant_schedules_location\` (\`locationId\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`restaurant_upsell_rules\` (
        \`id\` varchar(36) NOT NULL,
        \`locationId\` varchar(36) NOT NULL,
        \`triggerItemId\` varchar(36) NULL,
        \`triggerCategoryId\` varchar(36) NULL,
        \`recommendItemIds\` json NOT NULL,
        \`minCartInr\` int NULL,
        \`isEnabled\` tinyint NOT NULL DEFAULT 1,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_restaurant_upsell_location\` (\`locationId\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`restaurant_reservations\` (
        \`id\` varchar(36) NOT NULL,
        \`locationId\` varchar(36) NOT NULL,
        \`customerName\` varchar(160) NOT NULL,
        \`mobile\` varchar(32) NOT NULL,
        \`guests\` int NOT NULL,
        \`startsAt\` datetime(6) NOT NULL,
        \`durationMinutes\` int NOT NULL DEFAULT 90,
        \`sectionId\` varchar(36) NULL,
        \`tableId\` varchar(36) NULL,
        \`status\` varchar(24) NOT NULL DEFAULT 'pending',
        \`note\` text NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_restaurant_reservations_location_starts\` (\`locationId\`, \`startsAt\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`restaurant_waitlist_entries\` (
        \`id\` varchar(36) NOT NULL,
        \`locationId\` varchar(36) NOT NULL,
        \`customerName\` varchar(160) NOT NULL,
        \`mobile\` varchar(32) NOT NULL,
        \`guests\` int NOT NULL,
        \`preferredSectionId\` varchar(36) NULL,
        \`status\` varchar(24) NOT NULL DEFAULT 'waiting',
        \`tableId\` varchar(36) NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_restaurant_waitlist_location\` (\`locationId\`, \`status\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`restaurant_manager_approvals\` (
        \`id\` varchar(36) NOT NULL,
        \`locationId\` varchar(36) NOT NULL,
        \`actionType\` varchar(48) NOT NULL,
        \`status\` varchar(24) NOT NULL DEFAULT 'pending',
        \`requestedByMemberId\` varchar(36) NOT NULL,
        \`approvedByMemberId\` varchar(36) NULL,
        \`reason\` varchar(500) NULL,
        \`referenceId\` varchar(36) NULL,
        \`payload\` json NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`resolvedAt\` datetime(6) NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_restaurant_approvals_location\` (\`locationId\`, \`status\`)
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE `restaurant_manager_approvals`');
    await queryRunner.query('DROP TABLE `restaurant_waitlist_entries`');
    await queryRunner.query('DROP TABLE `restaurant_reservations`');
    await queryRunner.query('DROP TABLE `restaurant_upsell_rules`');
    await queryRunner.query('DROP TABLE `restaurant_menu_schedules`');
    await queryRunner.query('DROP TABLE `restaurant_item_kitchen_sections`');
    await queryRunner.query('DROP TABLE `restaurant_session_bills`');
    await queryRunner.query('DROP TABLE `restaurant_kot_events`');
    await queryRunner.query('DROP TABLE `restaurant_service_requests`');
    await queryRunner.query('DROP TABLE `restaurant_table_sessions`');
    await queryRunner.query('DROP TABLE `restaurant_tables`');
    await queryRunner.query('DROP TABLE `restaurant_sections`');
    await queryRunner.query('DROP INDEX `IDX_qr_codes_restaurant_table` ON `qr_codes`');
    await queryRunner.query('ALTER TABLE `qr_codes` DROP COLUMN `restaurantTableId`');
    await queryRunner.query('DROP INDEX `IDX_menu_orders_table_session` ON `menu_orders`');
    await queryRunner.query('DROP INDEX `IDX_menu_orders_restaurant_table` ON `menu_orders`');
    await queryRunner.query('DROP INDEX `IDX_menu_orders_idempotency` ON `menu_orders`');
    await queryRunner.query('ALTER TABLE `menu_orders` DROP COLUMN `idempotencyKey`');
    await queryRunner.query('ALTER TABLE `menu_orders` DROP COLUMN `approvalStatus`');
    await queryRunner.query('ALTER TABLE `menu_orders` DROP COLUMN `guestSessionKeyHash`');
    await queryRunner.query('ALTER TABLE `menu_orders` DROP COLUMN `createdByMemberId`');
    await queryRunner.query('ALTER TABLE `menu_orders` DROP COLUMN `assignedWaiterMemberId`');
    await queryRunner.query('ALTER TABLE `menu_orders` DROP COLUMN `orderSource`');
    await queryRunner.query('ALTER TABLE `menu_orders` DROP COLUMN `tableSessionId`');
    await queryRunner.query('ALTER TABLE `menu_orders` DROP COLUMN `restaurantTableId`');
    await queryRunner.query('ALTER TABLE `business_members` DROP COLUMN `pinHash`');
  }
}