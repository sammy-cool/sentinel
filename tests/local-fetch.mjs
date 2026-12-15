// Tests exercise local HTTP or install explicit fixtures. Do not send telemetry to real services.
const localFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
    return Promise.reject(new Error('External HTTP disabled in tests'));
  }
  return localFetch(input, { redirect: 'error', ...init });
};
