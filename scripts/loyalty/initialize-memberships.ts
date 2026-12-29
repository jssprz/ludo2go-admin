import { prisma } from '@jssprz/ludo2go-database';
import { initializeMemberships } from '../../lib/loyalty-membership';

async function main() {
  const result = await initializeMemberships(new Date());
  console.log(JSON.stringify(result, null, 2));
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
