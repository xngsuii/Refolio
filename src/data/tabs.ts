export type Tab = {
  id: string;
  name: string;
  /** 'scrapbook' tabs show a scrapbook shelf above the feed; 'cards' is the Sites-style card grid */
  view: 'scrapbook' | 'cards';
};

// Starting tabs. Later these come from Firestore and can be added, renamed, reordered and deleted.
export const DEFAULT_TABS: Tab[] = [
  { id: 'web', name: 'Web', view: 'scrapbook' },
  { id: 'product', name: 'Product', view: 'scrapbook' },
  { id: 'editorial', name: 'Editorial', view: 'scrapbook' },
  { id: 'type', name: 'Type', view: 'scrapbook' },
  { id: 'sites', name: 'Sites', view: 'cards' },
];
