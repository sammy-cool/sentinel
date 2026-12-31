export const repositoryUrl = 'https://github.com/sammy-cool/sentinel';
export const publicTitle = 'Sentinel | Open-source application monitoring';
export const publicDescription =
  'Self-host Sentinel to investigate slow requests with traces, logs, errors and browser performance measurements. Pre-release, single-operator software.';
export const socialImageAlt =
  'Sentinel — find slow requests with self-hosted traces, logs and browser telemetry. Open-source, pre-release.';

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
