const SOCIAL_DOMAINS = [
  "instagram.com",
  "www.instagram.com",
  "facebook.com",
  "www.facebook.com",
  "fb.com",
  "linkedin.com",
  "www.linkedin.com",
  "linktr.ee",
  "beacons.ai",
  "twitter.com",
  "www.twitter.com",
  "x.com",
  "youtube.com",
  "www.youtube.com",
  "tiktok.com",
  "www.tiktok.com",
  "wa.me",
  "api.whatsapp.com",
];

function normalizarUrl(site: string): string {
  let url = site.trim();
  if (!/^https?:\/\//i.test(url)) {
    url = "https://" + url;
  }
  return url;
}

export function extrairDominio(site: string): string | null {
  try {
    const url = normalizarUrl(site);
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function checkDominioProprio(site: string): boolean {
  const dominio = extrairDominio(site);
  if (!dominio) return false;
  return !SOCIAL_DOMAINS.includes(dominio);
}

export async function checkSSL(site: string): Promise<boolean | null> {
  try {
    const url = normalizarUrl(site);
    const parsed = new URL(url);
    parsed.protocol = "https:";

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    const res = await fetch(parsed.toString(), {
      method: "HEAD",
      signal: controller.signal,
      redirect: "follow",
    });
    clearTimeout(timeout);

    return res.status < 400;
  } catch {
    return null;
  }
}
