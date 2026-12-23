import { resolveDatabaseUrlFromEnv } from './resolve-database-url';

describe('resolveDatabaseUrlFromEnv', () => {
  it('uses DATABASE_URL when mysql', () => {
    expect(
      resolveDatabaseUrlFromEnv({
        DATABASE_URL: 'mysql://a:b@localhost:3306/db',
      }),
    ).toBe('mysql://a:b@localhost:3306/db');
  });

  it('uses 127.0.0.1 instead of localhost', () => {
    expect(
      resolveDatabaseUrlFromEnv({
        DATABASE_URL: 'mysql://a:b@localhost:3306/db',
      }),
    ).toBe('mysql://a:b@127.0.0.1:3306/db');
  });

  it('composes from DB_* when DATABASE_URL is postgres', () => {
    expect(
      resolveDatabaseUrlFromEnv({
        DATABASE_URL: 'postgres://old',
        DB_USER: 'u',
        DB_PASSWORD: 'p',
        DB_NAME: 'd',
      }),
    ).toBe('mysql://u:p@127.0.0.1:3306/d');
  });
});