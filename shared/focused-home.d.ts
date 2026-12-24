import type { HomeFeed, HomeShelf } from '../src/lib/homeFeed';
export function focusedHomeShelves(feed: HomeFeed | null | undefined, day?: number): { meal: HomeShelf | null; feature: HomeShelf | null };
