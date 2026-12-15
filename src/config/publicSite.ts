export const repositoryUrl = 'https://github.com/sammy-cool/sentinel';

export function publicOrigin(): string {
  const configured =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    process.env.SENTINEL_DASHBOARD_URL;
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === 'https:' || url.protocol === 'http:') return url.origin;
    } catch {
      // Keep malformed deployment settings from crashing every page.
    }
  }
  return 'https://sentinel-supernova.onrender.com';
}
