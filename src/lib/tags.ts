/** "#Chrome, 1970s  #globe" → ["chrome", "1970s", "globe"] */
export function parseTags(input: string): string[] {
  const out = input
    .split(/[\s,]+/)
    .map((t) => t.replace(/^#+/, '').trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(out)];
}

export const formatTags = (tags: string[]) => tags.map((t) => `#${t}`).join(' ');
