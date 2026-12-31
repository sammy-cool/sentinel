# Sentinel Node SDK (pre-release)

A dependency-free CommonJS SDK for the Sentinel project. Requires Node.js 24+; this repository does not publish the package to npm.

From a fresh application, install a local checkout or tarball created with `npm pack` inside this directory. Configure the project ingestion key as a server-side secret. Use HTTPS for remote endpoints; plain HTTP is permitted only for loopback development.

```js
const sentinel = require('@sentinel-observability/node');
sentinel.initMonitoring({
  projectId: process.env.SENTINEL_PROJECT_ID,
  ingestionKey: process.env.SENTINEL_INGESTION_KEY,
  endpoint: process.env.SENTINEL_URL,
  serviceName: 'checkout',
  onDelivery: ({ accepted, reason, status }) => {
    // Optional diagnostic hook; do not block or throw here.
    if (!accepted) console.warn('Sentinel delivery:', reason, status);
  },
});
```

`sentinel.middleware()` supports Express/Connect-style middleware. Express route templates (`req.route.path`) are used when available; otherwise the label is `[route unavailable]`. Never copy an actual request URL into route labels. Provide `getRouteLabel(req)` only to return trusted static route templates for other frameworks. Automatic HTTP telemetry does not send raw URLs, query strings, request IP addresses, user agent, headers or bodies. A valid W3C traceparent or bounded legacy trace ID is preserved for correlation; never put secrets into trace IDs. The process heartbeat uses an opaque node identifier, not a hostname; IDs change after process restarts.

`await sentinel.log(level, message, attributes)` and `await sentinel.captureException(error, attributes)` return `{ accepted, reason, status? }`. Accepted means Sentinel explicitly acknowledged the request. Network errors, timeouts, non-success status, or malformed/unexpected acknowledgement are not accepted. In particular an HTTP 200 alone is insufficient. Diagnostic results contain no response body, supplied payload, endpoint or credentials. `getDeliveryStats()` returns accepted/failed/in-flight counts. In-flight requests are bounded to 32, payloads to 1 MiB, acknowledgement bodies to 16 KiB, requests to 10 seconds. No automatic retries or durable queue; a failed delivery may nevertheless have partially persisted, so do not blindly resend. Manual messages/exception details are caller-provided; PII scrubbing is best-effort, not a privacy guarantee. Avoid passing secrets or personal data at all.

The SDK observes fatal process events via Node's [uncaughtExceptionMonitor](https://nodejs.org/download/release/v24.24.0/docs/api/process.html#event-uncaughtexceptionmonitor), without installing an `uncaughtException` or `unhandledRejection` listener. The application's exit and rejection policy stays unchanged. Fatal events record a generic message by default; set `captureFatalErrorDetails: true` only if appropriate for your data policy. Delivery on fatal process exit is best effort and is not guaranteed. Use an external supervisor for restarts. `stopMonitoring()` removes the observer and heartbeat timer; existing in-flight requests may complete within their deadlines.
