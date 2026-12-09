import { PrismaClient } from '@prisma/client';

declare global {
  var __volunteerConnectPrisma: PrismaClient | undefined;
}

export function createPrismaClient(databaseUrl?: string): PrismaClient {
  if (databaseUrl) {
    return new PrismaClient({
      datasources: {
        db: { url: databaseUrl },
      },
    });
  }
  return new PrismaClient();
}

export function getPrismaClient(): PrismaClient {
  if (!globalThis.__volunteerConnectPrisma) {
    globalThis.__volunteerConnectPrisma = createPrismaClient();
  }
  return globalThis.__volunteerConnectPrisma;
}
