import { promises as dns } from 'node:dns';

const privateIpv4Ranges = [
  /^0\./,
  /^10\./,
  /^127\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^192\.0\.0\./,
  /^192\.0\.2\./,
  /^192\.168\./,
  /^198\.1[89]\./,
  /^198\.51\.100\./,
  /^203\.0\.113\./,
  /^22[4-9]\./,
  /^23\d\./,
  /^24\d\./,
  /^25[0-5]\./,
];

function isPrivateIpv4(address: string): boolean {
  return privateIpv4Ranges.some((range) => range.test(address));
}

function isPrivateIpv6(address: string): boolean {
  const normalized = address.toLowerCase();
  return (
    normalized === '::1' ||
    normalized === '::' ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    normalized.startsWith('fe80:') ||
    normalized.startsWith('::ffff:127.')
  );
}

function isPrivateAddress(address: string, family: number): boolean {
  return family === 4 ? isPrivateIpv4(address) : isPrivateIpv6(address);
}

function allowsPrivateNetworkTargets(env: Record<string, string | undefined>): boolean {
  return env.SENTINEL_ALLOW_PRIVATE_PROBES === 'true';
}

/**
 * Validates user-controlled destinations before an outbound HTTP request is issued.
 * By default (including production), only public HTTP(S) origins are allowed; private,
 * loopback, or credential-bearing targets are rejected to prevent SSRF. An operator may
 * explicitly opt in with `SENTINEL_ALLOW_PRIVATE_PROBES=true` (intended for self-hosted
 * deployments probing their own local services) — it must never be enabled on a public
 * multi-tenant instance. `env` is injectable for tests; callers default to `process.env`.
 */
export async function validateOutboundHttpUrl(
  rawUrl: string,
  env: Record<string, string | undefined> = process.env
): Promise<URL> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('A valid absolute HTTP(S) URL is required');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only HTTP(S) destinations are supported');
  }
  if (url.username || url.password) {
    throw new Error('Credential-bearing URLs are not supported');
  }

  if (allowsPrivateNetworkTargets(env)) {
    return url;
  }

  const hostname = url.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
    throw new Error('Private network destinations are not allowed');
  }

  let addresses: { address: string; family: number }[];
  try {
    addresses = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error('Destination hostname could not be resolved');
  }

  const resolvesToPrivateAddress = addresses.some(({ address, family }) =>
    isPrivateAddress(address, family)
  );
  if (addresses.length === 0 || resolvesToPrivateAddress) {
    throw new Error('Private network destinations are not allowed');
  }

  return url;
}
