import { promises as dns } from 'node:dns';
import { BlockList, isIP } from 'node:net';

const privateIpv4Ranges = [
  /^0\./,
  /^10\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
  /^127\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^192\.0\.0\./,
  /^192\.0\.2\./,
  /^192\.88\.99\./,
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

// These are IANA network prefixes, not hardcoded service endpoints.
function ipv6Networks(cidrs: string[]): BlockList {
  const list = new BlockList();
  for (const cidr of cidrs) {
    const [network, prefix] = cidr.split('/');
    list.addSubnet(network, Number(prefix), 'ipv6');
  }
  return list;
}

// Static IANA CIDRs are necessary security policy data, not configurable endpoints.
// eslint-disable-next-line sonarjs/no-hardcoded-ip
const publicIpv6 = ipv6Networks(['2000::/3']);
// eslint-disable-next-line sonarjs/no-hardcoded-ip
const specialIpv6 = ipv6Networks(['2001::/23', '2001:db8::/32', '2002::/16', '3fff::/20']);

function isPrivateAddress(address: string, family: number): boolean {
  if (isIP(address) !== family || ![4, 6].includes(family)) return true;
  if (family === 4) return isPrivateIpv4(address);
  // Exclude non-global IPv6, mapped IPv4, and special-use global prefixes.
  return !publicIpv6.check(address, 'ipv6') || specialIpv6.check(address, 'ipv6');
}

export function checkedOutboundAddresses(addresses: { address: string; family: number }[]) {
  if (
    addresses.length === 0 ||
    addresses.some(({ address, family }) => isPrivateAddress(address, family))
  ) {
    throw new Error('Private network destinations are not allowed');
  }
  return addresses;
}

export function allowsPrivateNetworkTargets(env: Record<string, string | undefined>): boolean {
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
export function parseOutboundHttpUrl(
  rawUrl: string,
  env: Record<string, string | undefined> = process.env
): URL {
  const url = parseUrl(rawUrl);
  if (!allowsPrivateNetworkTargets(env)) {
    const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (hostname === 'localhost' || hostname.endsWith('.localhost'))
      throw new Error('Private network destinations are not allowed');
    const family = isIP(hostname);
    if (family) checkedOutboundAddresses([{ address: hostname, family }]);
  }
  return url;
}

function parseUrl(rawUrl: string): URL {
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

  return url;
}

export async function validateOutboundHttpUrl(
  rawUrl: string,
  env: Record<string, string | undefined> = process.env
): Promise<URL> {
  const url = parseOutboundHttpUrl(rawUrl, env);
  if (allowsPrivateNetworkTargets(env)) return url;
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(hostname)) return url;
  let addresses: { address: string; family: number }[];
  try {
    addresses = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error('Destination hostname could not be resolved');
  }

  checkedOutboundAddresses(addresses);
  return url;
}
