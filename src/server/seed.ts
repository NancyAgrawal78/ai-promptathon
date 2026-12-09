import 'dotenv/config';
import { getPrismaClient } from './prisma.ts';
import { seedIfEmpty } from './db.ts';

async function main() {
  const prisma = getPrismaClient();
  try {
    await seedIfEmpty(prisma);
    const count = await prisma.opportunity.count();
    console.log(`PostgreSQL database seeded cleanly. Total opportunities: ${count}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Seed error:', err);
  process.exit(1);
});
