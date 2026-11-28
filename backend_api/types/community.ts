export type CommunitySlug = 'kiit-hub' | 'tech-30' | 'socializ-games';

export interface Community {
  id: string;
  name: string;
  slug: CommunitySlug;
  description: string | null;
  icon_url: string | null;
  product_url: string | null;
  is_active: boolean;
}

export interface CommunityMember {
  id: string;
  user_id: string;
  community_id: string;
  joined_at: string;
  role: 'member' | 'moderator' | 'admin';
  community?: Community;
}

export interface CommunityWithMembership extends Community {
  is_member: boolean;
  member_count?: number;
}
