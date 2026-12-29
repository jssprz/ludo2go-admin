import { prisma } from '@jssprz/ludo2go-database';
import { backfillPoints } from '../../lib/loyalty-backfill';

// Dry run: pass --dry-run to report the awards without writing. The same logic runs every 2 days in the points-awards cron.
const dryRun = process.argv.includes('--dry-run');

async function main() {
  const result = await backfillPoints({ dryRun });
  console.log(JSON.stringify(result, null, 2));
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
