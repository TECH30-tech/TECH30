// One-off check for profile links that are not HTTPS.
// Run with: dotenv -e .env.local -- tsx prisma/manual/check_non_https_links.ts
// If the script finds javascript:/data: links, remove them manually.
// Plain http:// links are reported but safe to leave as mixed content.

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const profiles = await prisma.profile.findMany({
    where: { links: { isEmpty: false } },
    select: { memberId: true, links: true },
    orderBy: { memberId: 'asc' },
  });

  const suspicious: Array<{ memberId: string; link: string }> = [];

  for (const profile of profiles) {
    const memberId = profile.memberId ?? 'unknown';
    for (const link of profile.links as string[]) {
      if (!/^https?:\/\//i.test(link)) {
        suspicious.push({ memberId, link });
      }
    }
  }

  if (suspicious.length === 0) {
    console.log('No non-https links found.');
    return;
  }

  console.log(`Found ${suspicious.length} link(s) not starting with https://`);
  for (const { memberId, link } of suspicious) {
    console.log(`- ${memberId}: ${link}`);
  }
  console.log('\nRemove javascript:/data: links. Plain http:// links are reported only.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
