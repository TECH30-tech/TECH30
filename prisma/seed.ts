import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const COMMUNITIES = [
  {
    name: 'KIIT Hub Community',
    slug: 'kiit-hub',
    description: 'The central hub for KIIT students: events, resources, and community.',
    productUrl: 'https://kiithub.example.com',
  },
  {
    name: 'TECH 30',
    slug: 'tech-30',
    description: 'Top 30 tech innovators program: challenges, mentorship, and recognition.',
    productUrl: 'https://tech30.example.com',
  },
  {
    name: 'Socializ Games',
    slug: 'socializ-games',
    description: 'Gamified community challenges and leaderboard competitions.',
    productUrl: 'https://games.socializ.example.com',
  },
];

async function main() {
  for (const c of COMMUNITIES) {
    await prisma.community.upsert({
      where: { slug: c.slug },
      update: {},
      create: c,
    });
  }
  console.log(`Seeded ${COMMUNITIES.length} communities`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
