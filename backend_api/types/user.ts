import type { Community } from './community';

export interface Profile {
  id: string;
  name: string | null;
  email: string;
  branch: string | null;
  year: number | null;
  interests: string[];
  avatar_url: string | null;
  membership_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProfileWithCommunities extends Profile {
  communities: Community[];
}
