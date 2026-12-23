/**
 * Hostinger and other panels often set DB_HOST / DB_USER / DB_NAME without DATABASE_URL.
 */
function composeMysqlUrl(env: Pick<NodeJS.ProcessEnv, string>): string | null {
  const host =
    firstEnv(env, ['DB_HOST', 'MYSQL_HOST', 'DATABASE_HOST']) ?? 'localhost';
  const port =
    firstEnv(env, ['DB_PORT', 'MYSQL_PORT', 'DATABASE_PORT']) ?? '3306';
  const user = firstEnv(env, [
    'DB_USER',
    'DB_USERNAME',
    'MYSQL_USER',
    'DATABASE_USER',
  ]);
  const password =
    firstEnv(env, [
      'DB_PASSWORD',
      'DB_PASS',
      'MYSQL_PASSWORD',
      'DATABASE_PASSWORD',
    ]) ?? '';
  const database = firstEnv(env, [
    'DB_NAME',
    'MYSQL_DATABASE',
    'DATABASE_NAME',
  ]);

  if (user && database) {
    return preferIpv4Localhost(
      `mysql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${database}`,
    );
  }
  return null;
}

/** Hostinger MariaDB grants are often for 127.0.0.1; Node may connect via ::1 for "localhost". */
function preferIpv4Localhost(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.hostname === 'localhost') {
      parsed.hostname = '127.0.0.1';
      return parsed.toString();
    }
  } catch {
    return url.replace(/@localhost(?=[:/])/i, '@127.0.0.1');
  }
  return url;
}

export function resolveDatabaseUrlFromEnv(
  env: Pick<NodeJS.ProcessEnv, string>,
): string {
  let url = trimEnvValue(env.DATABASE_URL ?? '');
  if (url.startsWith('mariadb://')) {
    url = `mysql://${url.slice('mariadb://'.length)}`;
  }
  if (/^mysql:\/\//i.test(url)) {
    return preferIpv4Localhost(url);
  }

  const composed = composeMysqlUrl(env);
  if (composed) {
    return composed;
  }

  if (url && /^postgres(ql)?:\/\//i.test(url)) {
    throw new Error(
      'DATABASE_URL points at Postgres; production uses Hostinger MySQL — set DATABASE_URL=mysql://... or DB_HOST, DB_USER, DB_PASSWORD, DB_NAME',
    );
  }

  throw new Error(
    'Database config missing: set DATABASE_URL=mysql://USER:PASS@localhost:3306/DB or DB_HOST, DB_USER, DB_PASSWORD, DB_NAME',
  );
}

function trimEnvValue(raw: string): string {
  let s = raw.trim();
  if (
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

function firstEnv(
  env: Pick<NodeJS.ProcessEnv, string>,
  keys: string[],
): string | undefined {
  for (const key of keys) {
    const v = env[key];
    if (v !== undefined && v !== '') {
      return trimEnvValue(v);
    }
  }
  return undefined;
}

if (process.argv[1]?.endsWith('resolve-database-url.ts')) {
  try {
    const u = resolveDatabaseUrlFromEnv(process.env);
    console.log(/^mysql:\/\//i.test(u) ? 'ok' : 'bad', u.replace(/:[^:@/]+@/, ':***@'));
  } catch (e) {
    console.error(String(e));
    process.exit(1);
  }
}