/** Scrapbooks open as a modal on top of their tab: /t/{tab}/s/{book} */
export const bookPath = (b: { id: string; tabId: string }) => `/t/${b.tabId}/s/${b.id}`;
