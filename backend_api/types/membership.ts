export interface MembershipCard {
  membership_id: string;
  name: string;
  branch: string | null;
  year: number | null;
  communities: string[];
  interests: string[];
  avatar_url: string | null;
  issued_at: string;
}
