import 'dotenv/config';
import { getPrismaClient } from '../src/server/prisma.ts';
import { seedIfEmpty } from '../src/server/db.ts';

async function main() {
  const prisma = getPrismaClient();
  try {
    await seedIfEmpty(prisma);
    const totalOpportunities = await prisma.opportunity.count();
    const totalUsers = await prisma.user.count();
    console.log(
      `PostgreSQL seed complete. Users: ${totalUsers}, Opportunities: ${totalOpportunities}`
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Failed to seed PostgreSQL database:', err);
  process.exit(1);
});
