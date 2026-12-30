import { promises as dns } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import type { LookupFunction } from 'node:net';
import {
  allowsPrivateNetworkTargets,
  checkedOutboundAddresses,
  parseOutboundHttpUrl,
} from './outboundUrlPolicy';

export class OutboundDestinationError extends Error {}

// The socket consumes these exact checked answers, rather than resolving the name again.
export const checkedLookup: LookupFunction = (hostname, options, callback) => {
  dns
    .lookup(hostname, { all: true, verbatim: true })
    .then((answers) => {
      const checked = checkedOutboundAddresses(answers);
      if (options.all) callback(null, checked);
      else callback(null, checked[0].address, checked[0].family);
    })
    .catch(() =>
      callback(new OutboundDestinationError('Destination cannot be resolved safely'), '', 0)
    );
};

type StatusResponse = Pick<Response, 'ok' | 'status' | 'headers'>;
type StatusOptions = {
  method?: 'GET' | 'POST';
  body?: string;
  headers?: Record<string, string>;
  signal: AbortSignal;
};

export async function requestOutboundHttpStatus(
  rawUrl: string | URL,
  options: StatusOptions
): Promise<StatusResponse> {
  const url = parseOutboundHttpUrl(String(rawUrl));
  if (allowsPrivateNetworkTargets(process.env)) {
    // Explicit local-operator mode keeps compatibility with private services.
    const response = await fetch(url, { ...options, redirect: 'error' });
    void response.body?.cancel().catch(() => {});
    return response;
  }
  const transport = url.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const req = transport.request(
      url,
      {
        method: options.method,
        signal: options.signal,
        agent: false,
        lookup: checkedLookup,
        // Preserve the URL hostname for HTTP Host and TLS SNI/certificate validation.
        headers: {
          ...options.headers,
          ...(options.body === undefined
            ? {}
            : { 'Content-Length': Buffer.byteLength(options.body) }),
        },
      },
      (response) => {
        const status = response.statusCode ?? 0;
        const headers = new Headers();
        for (const [name, value] of Object.entries(response.headers)) {
          if (value !== undefined)
            headers.set(name, Array.isArray(value) ? value.join(', ') : value);
        }
        response.destroy();
        if ([301, 302, 303, 307, 308].includes(status) && headers.has('location')) {
          reject(new Error('Outbound redirect refused'));
        } else {
          resolve({ status, ok: status >= 200 && status < 300, headers });
        }
      }
    );
    req.once('error', reject);
    req.end(options.body);
  });
}
