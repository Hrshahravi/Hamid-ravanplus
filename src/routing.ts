import type { ScreenId } from './types/mindsync';

/**
 * Where the visitor is, read from the address bar.
 *
 * The site is served as static files from GitHub Pages, so the route lives in
 * the hash: a chat is `#/chat` or `#/chat/<roomId>`, a screen is `#/rooms` and
 * so on. A refresh or the browser's back button therefore lands on the same
 * place instead of the home screen, and no server rewrite is needed.
 */
export type AppScreen = Exclude<ScreenId, 'storyboard' | 'companion'>;

export interface AppRoute {
  /** The screen under the chat, or the screen shown when no chat is open. */
  screen: AppScreen;
  chatOpen: boolean;
  /** The clinic room of the open chat, or null for the general companion. */
  chatRoom: string | null;
}

const SCREENS: AppScreen[] = ['today', 'pathways', 'community', 'rooms', 'consult', 'trust', 'clinic'];

/** The route a hash names; anything unknown falls back to the home screen. */
export function parseHash(hash: string, roomIds: readonly string[]): AppRoute {
  const path = hash.replace(/^#\/?/, '').replace(/\/+$/, '');
  const [first, second] = path.split('/');
  if (first === 'chat') {
    const room = second && roomIds.includes(second) ? second : null;
    // The chat opens from the rooms screen, so that stays the screen under it.
    return { screen: 'rooms', chatOpen: true, chatRoom: room };
  }
  const screen = SCREENS.find((id) => id === first) ?? 'today';
  return { screen, chatOpen: false, chatRoom: null };
}

/** The hash for a screen. */
export function hashFor(screen: AppScreen): string {
  return `#/${screen}`;
}

/**
 * The hash for the chat, general or in one room.
 *
 * Only one of the clinic's rooms can be opened: an unknown id opens the general
 * companion rather than a room the API would refuse.
 */
export function chatHash(room: string | null, roomIds: readonly string[]): string {
  return room && roomIds.includes(room) ? `#/chat/${room}` : '#/chat';
}
