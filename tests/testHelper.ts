import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import type { PrismaClient } from '@prisma/client';
import { createPrismaClient } from '../src/server/prisma.ts';
import { resetDatabaseToSample } from '../src/server/db.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATIONS_DIR = path.resolve(__dirname, '..', 'prisma', 'migrations');

function getMigrationSql(): string {
  const dirs = fs
    .readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  const chunks: string[] = [];
  for (const dir of dirs) {
    const sqlPath = path.join(MIGRATIONS_DIR, dir, 'migration.sql');
    if (fs.existsSync(sqlPath)) {
      chunks.push(fs.readFileSync(sqlPath, 'utf-8'));
    }
  }
  return chunks.join('\n\n');
}

function buildSchemaDatabaseUrl(baseUrl: string, schemaName: string): string {
  const parsed = new URL(baseUrl);
  parsed.searchParams.set('schema', schemaName);
  return parsed.toString();
}

export interface TestDbContext {
  prisma: PrismaClient;
  schemaName: string;
  reset: () => Promise<void>;
  cleanup: () => Promise<void>;
}

export async function createIsolatedTestDb(schemaPrefix: string): Promise<TestDbContext> {
  const baseUrl =
    process.env.TEST_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim();
  if (!baseUrl) {
    throw new Error('DATABASE_URL or TEST_DATABASE_URL must be configured to run PostgreSQL tests.');
  }

  const sanitizedPrefix = schemaPrefix.replace(/[^a-z0-9_]/gi, '_').toLowerCase();
  const schemaName = `${sanitizedPrefix}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const adminUrl = buildSchemaDatabaseUrl(baseUrl, 'public');
  const testUrl = buildSchemaDatabaseUrl(baseUrl, schemaName);

  const client = new pg.Client({ connectionString: adminUrl });
  await client.connect();
  try {
    await client.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    await client.query(`CREATE SCHEMA "${schemaName}"`);
    await client.query(`SET search_path TO "${schemaName}"`);
    await client.query(getMigrationSql());
  } finally {
    await client.end();
  }

  const prisma = createPrismaClient(testUrl);
  await resetDatabaseToSample(prisma);

  return {
    prisma,
    schemaName,
    reset: async () => {
      await resetDatabaseToSample(prisma);
    },
    cleanup: async () => {
      await prisma.$disconnect();
      const dropClient = new pg.Client({ connectionString: adminUrl });
      await dropClient.connect();
      try {
        await dropClient.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
      } finally {
        await dropClient.end();
      }
    },
  };
}
