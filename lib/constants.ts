// Ownership of tech30.in is unverified.
export const BRAND_DOMAIN = process.env.NEXT_PUBLIC_BRAND_DOMAIN || 'tech30.in';
export const BRAND_HANDLE_PREFIX = `${BRAND_DOMAIN}/v/`;

// Professional summary (the `bio` field). Checked by the form and the API.
export const SUMMARY_MAX = 600;

export const PRODUCTS = [
  {
    id: 'kiit-hub',
    name: 'KIIT Hub Community',
    slug: 'kiit-hub',
    description: 'The central hub for KIIT students: events, resources, and community.',
    url: '#',
  },
  {
    id: 'tech-30',
    name: 'TECH 30',
    slug: 'tech-30',
    description: 'Top 30 tech innovators program: challenges, mentorship, and recognition.',
    url: '#',
  },
  {
    id: 'tech30-games',
    name: 'TECH30 Games',
    slug: 'tech30-games',
    description: 'Gamified community challenges and leaderboard competitions.',
    url: '#',
  },
] as const;

export const BRANCHES = [
  'Computer Science',
  'Information Technology',
  'Electronics',
  'Mechanical',
  'Civil',
  'Electrical',
  'Biotechnology',
  'Other',
] as const;

export const MEMBERSHIP_ID_PREFIX = 'T30';
