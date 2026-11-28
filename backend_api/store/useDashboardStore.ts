import { create } from 'zustand';
import type { CommunityWithMembership } from '@/types/community';
import type { Ticket } from '@/types/ticket';

interface DashboardState {
  communities: CommunityWithMembership[];
  tickets: Ticket[];
  activeCommunitySlug: string | null;
  setCommunities: (communities: CommunityWithMembership[]) => void;
  setTickets: (tickets: Ticket[]) => void;
  setActiveCommunity: (slug: string | null) => void;
}

export const useDashboardStore = create<DashboardState>((set) => ({
  communities: [],
  tickets: [],
  activeCommunitySlug: null,
  setCommunities: (communities) => set({ communities }),
  setTickets: (tickets) => set({ tickets }),
  setActiveCommunity: (activeCommunitySlug) => set({ activeCommunitySlug }),
}));
