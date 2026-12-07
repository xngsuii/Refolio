import type { Tab } from '../lib/types';

export type { Tab };

// Starting tabs, written to Firestore the first time the site loads.
export const DEFAULT_TABS: Tab[] = [
  { id: 'web', name: 'Web', view: 'scrapbook', subs: [] },
  { id: 'product', name: 'Product', view: 'scrapbook', subs: [] },
  { id: 'editorial', name: 'Editorial', view: 'scrapbook', subs: [] },
  { id: 'type', name: 'Type', view: 'scrapbook', subs: [] },
  { id: 'sites', name: 'Sites', view: 'cards', subs: [] },
];
