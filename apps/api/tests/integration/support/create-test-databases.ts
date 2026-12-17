import { Client } from "pg";

// Databases required by the integration suite. They are separate because the
// suite runs in parallel and the migration tests drop the schema. They are
// dropped and recreated on every run so a failed run never leaks state (rows,
// leftover schema, drifted constraints) into the next one.
const DEFAULT_URLS = {
  TEST_DATABASE_URL:
    "postgresql://dcs723_test:dcs723_test@localhost:5432/dcs723_test",
  MIGRATE_TEST_DATABASE_URL:
    "postgresql://dcs723_test:dcs723_test@localhost:5432/dcs723_migrate_test",
  PERF_TEST_DATABASE_URL:
    "postgresql://dcs723_test:dcs723_test@localhost:5432/dcs723_perf_test",
} as const;

// template1 always exists, so it works as maintenance database even when the
// configured database has not been created yet.
const MAINTENANCE_DATABASE = "template1";
const RETRY_INTERVAL_MS = 1000;
const MAX_ATTEMPTS = Number(process.env.TEST_DATABASE_WAIT_ATTEMPTS ?? 60);
const databaseNamePattern = /^[A-Za-z_][A-Za-z0-9_]*$/;

interface DatabaseTarget {
  variable: string;
  url: URL;
  database: string;
}

interface EndpointGroup {
  url: URL;
  databases: Set<string>;
  variables: string[];
}

const sleep = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });

const parseTargets = (): DatabaseTarget[] =>
  Object.entries(DEFAULT_URLS).map(([variable, fallback]) => {
    const value = process.env[variable] ?? fallback;
    const url = new URL(value);
    const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
    if (!databaseNamePattern.test(database)) {
      throw new Error(
        `${variable} must point to a valid database name, got "${database}"`,
      );
    }
    return { variable, url, database };
  });

// A single endpoint (host, port, user) can host all three databases, which is
// the usual case in CI with one PostgreSQL service container.
const groupByEndpoint = (targets: DatabaseTarget[]): EndpointGroup[] => {
  const groups = new Map<string, EndpointGroup>();
  for (const target of targets) {
    const key = `${target.url.protocol}//${target.url.username}@${target.url.host}`;
    const group = groups.get(key) ?? {
      url: target.url,
      databases: new Set<string>(),
      variables: [],
    };
    group.databases.add(target.database);
    group.variables.push(target.variable);
    groups.set(key, group);
  }
  return [...groups.values()];
};

const connectToMaintenanceDatabase = async (url: URL): Promise<Client> => {
  const maintenanceUrl = new URL(url.toString());
  maintenanceUrl.pathname = `/${MAINTENANCE_DATABASE}`;
  const client = new Client({ connectionString: maintenanceUrl.toString() });
  await client.connect();
  return client;
};

const connectWithRetry = async (url: URL, endpoint: string): Promise<Client> => {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      return await connectToMaintenanceDatabase(url);
    } catch (error) {
      if (attempt === MAX_ATTEMPTS) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(
          `PostgreSQL did not answer on ${endpoint} after ${MAX_ATTEMPTS} attempts: ${reason}`,
        );
      }
      await sleep(RETRY_INTERVAL_MS);
    }
  }
  throw new Error("unreachable");
};

const PROTECTED_DATABASES = new Set(["postgres", "template0", "template1"]);

const recreateDatabase = async (
  client: Client,
  database: string,
): Promise<void> => {
  const identifier = client.escapeIdentifier(database);
  if (PROTECTED_DATABASES.has(database)) {
    throw new Error(`refusing to drop system database "${database}"`);
  }
  // FORCE (PostgreSQL 13+) closes connections left open by a previous run; the
  // job runs before the suite, so nothing legitimate is connected at this point.
  await client.query(`DROP DATABASE IF EXISTS ${identifier} WITH (FORCE)`);
  await client.query(`CREATE DATABASE ${identifier}`);
  console.log(`database "${database}" recreated from scratch`);
};

const run = async (): Promise<void> => {
  const targets = parseTargets();
  for (const group of groupByEndpoint(targets)) {
    const endpoint = group.url.host;
    const client = await connectWithRetry(group.url, endpoint);
    try {
      for (const database of group.databases) {
        await recreateDatabase(client, database);
      }
    } finally {
      await client.end();
    }
    console.log(`${group.variables.join(", ")} -> ${endpoint} ready`);
  }
};

run().catch((error: unknown) => {
  const reason = error instanceof Error ? error.message : String(error);
  console.error(`Could not prepare the test databases: ${reason}`);
  process.exitCode = 1;
});
