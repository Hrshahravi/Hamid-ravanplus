import { INITIAL_APP_STATE } from './seedData';
import type { MindverseAppState } from './types';

const STORAGE_KEY = 'mindverse_client_state_v2';

export function loadMindverseState(): MindverseAppState {
  if (typeof window === 'undefined') return INITIAL_APP_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_APP_STATE;
    const parsed = JSON.parse(raw) as Partial<MindverseAppState>;

    // Ensure seeded club visual metadata & rooms remain intact when hydrating
    const seededClubsById = new Map(INITIAL_APP_STATE.clubs.map((c) => [c.id, c]));
    const hydratedClubs = (parsed.clubs ?? INITIAL_APP_STATE.clubs).map((c) => {
      const seeded = seededClubsById.get(c.id);
      if (!seeded) return c;
      return {
        ...seeded,
        ...c,
        category: c.category ?? seeded.category,
        coverImageUrl: c.coverImageUrl ?? seeded.coverImageUrl,
        accentColor: c.accentColor ?? seeded.accentColor,
        feedPosts: c.feedPosts ?? seeded.feedPosts,
      };
    });

    return {
      ...INITIAL_APP_STATE,
      ...parsed,
      clubs: hydratedClubs,
      incomingFriendRequestIds:
        parsed.incomingFriendRequestIds ?? INITIAL_APP_STATE.incomingFriendRequestIds,
      clubInvites: parsed.clubInvites ?? INITIAL_APP_STATE.clubInvites,
      notifications: parsed.notifications ?? INITIAL_APP_STATE.notifications,
      // Validated as it is read: anything in storage that is not an article id
      // is dropped, and the known articles are looked up by the academy itself.
      bookmarkedArticleIds: Array.isArray(parsed.bookmarkedArticleIds)
        ? parsed.bookmarkedArticleIds.filter(
            (id): id is string => typeof id === 'string' && id.length <= 80,
          )
        : INITIAL_APP_STATE.bookmarkedArticleIds,
      wellness: {
        ...INITIAL_APP_STATE.wellness,
        ...(parsed.wellness ?? {}),
      },
      featureFlags: {
        ...INITIAL_APP_STATE.featureFlags,
        ...(parsed.featureFlags ?? {}),
      },
    };
  } catch {
    return INITIAL_APP_STATE;
  }
}

export function saveMindverseState(state: MindverseAppState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function resetMindverseState(): MindverseAppState {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(STORAGE_KEY);
  }
  return INITIAL_APP_STATE;
}
