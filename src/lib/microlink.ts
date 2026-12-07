/**
 * Site auto-fill via Microlink (free plan, no key: about 50 requests a day).
 * Given a URL it returns the page title, description and a screenshot as an image File,
 * which then goes through the normal upload pipeline (compressed, stored in Firestore),
 * so the card keeps working even if the site changes later.
 */
export type SiteInfo = {
  url: string;
  title: string;
  description: string;
  screenshot: File | null;
};

type MicrolinkResponse = {
  status: 'success' | 'fail' | 'error';
  message?: string;
  data?: {
    url?: string;
    title?: string | null;
    description?: string | null;
    publisher?: string | null;
    screenshot?: { url?: string } | null;
    image?: { url?: string } | null;
  };
};

export function normalizeUrl(raw: string) {
  const s = raw.trim();
  if (!s) return '';
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}

async function toFile(src: string, name: string): Promise<File | null> {
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) return null;
    return new File([blob], name, { type: blob.type });
  } catch {
    return null; // e.g. the image host does not allow cross-origin reads
  }
}

export async function fetchSiteInfo(rawUrl: string): Promise<SiteInfo> {
  const url = normalizeUrl(rawUrl);
  const api = new URL('https://api.microlink.io/');
  api.searchParams.set('url', url);
  api.searchParams.set('screenshot', 'true');
  api.searchParams.set('meta', 'true');
  api.searchParams.set('viewport.width', '1440');
  api.searchParams.set('viewport.height', '900');

  const res = await fetch(api);
  const body = (await res.json().catch(() => ({}))) as MicrolinkResponse;
  if (res.status === 429) throw new Error('Microlink daily limit reached. Try again tomorrow, or paste your own screenshot.');
  if (!res.ok || body.status !== 'success' || !body.data) {
    throw new Error(body.message || `Couldn't read that site (HTTP ${res.status}).`);
  }

  const d = body.data;
  const host = new URL(d.url || url).hostname.replace(/^www\./, '');
  const shot =
    (d.screenshot?.url && (await toFile(d.screenshot.url, `${host}.png`))) ||
    (d.image?.url && (await toFile(d.image.url, `${host}-og`))) ||
    null;

  return {
    url: d.url || url,
    title: (d.title || d.publisher || host).trim(),
    description: (d.description || '').trim(),
    screenshot: shot,
  };
}
