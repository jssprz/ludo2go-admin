import { prisma } from '@jssprz/ludo2go-database';
import { evaluateCustomerMemberships } from '../../lib/loyalty-membership';

async function main() {
  const result = await evaluateCustomerMemberships(new Date());
  console.log(JSON.stringify(result, null, 2));
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
