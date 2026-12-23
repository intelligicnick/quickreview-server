import { config } from 'dotenv';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { ENTITIES } from './database.module';
import { resolveDatabaseUrlFromEnv } from './resolve-database-url';

config({ path: join(__dirname, '../../.env') });
config({ path: join(__dirname, '../../../.env') });

const url = resolveDatabaseUrlFromEnv(process.env);

export default new DataSource({
  type: 'mysql',
  url,
  charset: 'utf8mb4',
  entities: ENTITIES,
  migrations: [join(__dirname, 'migrations/*.{ts,js}')],
  synchronize: false,
});
