/**
 * Sentinel Web Observability Client SDK v1.2.0
 * Zero-dependency, lightweight (<4KB), privacy-first.
 * 
 * Usage:
 * <script 
 *   src="https://your-sentinel-domain.com/sdk/sentinel.js" 
 *   data-project-id="YOUR_PROJECT_ID" 
 *   data-ingest-key="YOUR_INGESTION_KEY">
 * </script>
 */
(function (window, document) {
  'use strict';

  // Prevent multiple initializations
  if (window.__SENTINEL_LOADED__) return;
  window.__SENTINEL_LOADED__ = true;

  // Find configuration from script tag
  var currentScript =
    document.currentScript ||
    (function () {
      var scripts = document.getElementsByTagName('script');
      return scripts[scripts.length - 1];
    })();

  var projectId = currentScript ? currentScript.getAttribute('data-project-id') : null;
  var ingestKey = currentScript ? currentScript.getAttribute('data-ingest-key') : null;
  var endpoint = (currentScript && currentScript.getAttribute('data-api-url')) || window.location.origin;

  var config = {
    projectId: projectId || 'proj-1',
    ingestKey: ingestKey || 'snt_live_ecom_7f8a9b2c3d4e',
    endpoint: endpoint.replace(/\/$/, ''),
    environment: 'production',
    captureErrors: true,
    captureNetwork: true,
    captureVitals: true,
  };

  function sendBeacon(url, data) {
    var fullUrl = config.endpoint + url;
    var payload = JSON.stringify(data);

    // Prefer fetch with credentials: 'omit' to prevent CORS credential lockouts
    if (window.fetch) {
      try {
        fetch(fullUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + config.ingestKey,
          },
          body: payload,
          keepalive: true,
          credentials: 'omit',
          mode: 'cors',
        }).catch(function () {});
        return;
      } catch (e) {}
    }

    if (navigator.sendBeacon) {
      try {
        var blob = new Blob([payload], { type: 'text/plain;charset=UTF-8' });
        navigator.sendBeacon(fullUrl, blob);
        return;
      } catch (e) {}
    }
  }

  // 1. Error Tracking (window.onerror & unhandled rejections)
  if (config.captureErrors) {
    var oldOnError = window.onerror;
    window.onerror = function (message, source, lineno, colno, error) {
      sendBeacon('/api/v1/ingest/errors', {
        projectId: config.projectId,
        type: (error && error.name) || 'JavascriptRuntimeError',
        message: String(message),
        stack: error && error.stack ? error.stack : '',
        file: source || window.location.href,
        line: lineno || 1,
        col: colno || 1,
        service: window.location.hostname || 'browser-client',
      });

      if (typeof oldOnError === 'function') {
        return oldOnError.apply(this, arguments);
      }
      return false;
    };

    window.addEventListener('unhandledrejection', function (event) {
      var reason = event.reason;
      sendBeacon('/api/v1/ingest/errors', {
        projectId: config.projectId,
        type: 'UnhandledPromiseRejection',
        message: (reason && reason.message) || String(reason) || 'Promise rejected',
        stack: (reason && reason.stack) || '',
        file: window.location.href,
        line: 1,
        col: 1,
        service: window.location.hostname || 'browser-client',
      });
    });
  }

  // 2. Core Web Vitals (PerformanceObserver)
  if (config.captureVitals && 'PerformanceObserver' in window) {
    try {
      // Largest Contentful Paint (LCP)
      var lcpObserver = new PerformanceObserver(function (entryList) {
        var entries = entryList.getEntries();
        var lastEntry = entries[entries.length - 1];
        if (lastEntry) {
          sendBeacon('/api/v1/ingest/vitals', {
            projectId: config.projectId,
            name: 'LCP',
            value: parseFloat((lastEntry.startTime / 1000).toFixed(2)),
            service: window.location.hostname,
          });
        }
      });
      lcpObserver.observe({ type: 'largest-contentful-paint', buffered: true });

      // First Contentful Paint (FCP)
      var fcpObserver = new PerformanceObserver(function (entryList) {
        entryList.getEntries().forEach(function (entry) {
          if (entry.name === 'first-contentful-paint') {
            sendBeacon('/api/v1/ingest/vitals', {
              projectId: config.projectId,
              name: 'FCP',
              value: parseFloat((entry.startTime / 1000).toFixed(2)),
              service: window.location.hostname,
            });
          }
        });
      });
      fcpObserver.observe({ type: 'paint', buffered: true });

      // Cumulative Layout Shift (CLS)
      var clsValue = 0;
      var clsObserver = new PerformanceObserver(function (entryList) {
        entryList.getEntries().forEach(function (entry) {
          if (!entry.hadRecentInput) {
            clsValue += entry.value;
          }
        });
      });
      clsObserver.observe({ type: 'layout-shift', buffered: true });

      window.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') {
          sendBeacon('/api/v1/ingest/vitals', {
            projectId: config.projectId,
            name: 'CLS',
            value: parseFloat(clsValue.toFixed(3)),
            service: window.location.hostname,
          });
        }
      });
    } catch (e) {}
  }

  // 3. Network Fetch Latency & Failures with OpenTelemetry Tracing
  if (config.captureNetwork && window.fetch) {
    var nativeFetch = window.fetch;
    window.fetch = function (input, init) {
      var startTime = performance.now();
      var url = typeof input === 'string' ? input : (input && input.url) || 'unknown';

      // Ignore telemetry calls to avoid infinite recursive loops
      if (url.indexOf('/api/v1/ingest') !== -1) {
        return nativeFetch.apply(this, arguments);
      }

      var traceId = 'tr_' + Math.random().toString(36).substring(2, 12);
      var spanId = 'sp_' + Math.random().toString(36).substring(2, 10);
      try {
        if (!init) init = {};
        if (!init.headers) init.headers = {};
        if (init.headers instanceof Headers) {
          init.headers.set('traceparent', '00-' + traceId + '-' + spanId + '-01');
        } else if (typeof init.headers === 'object') {
          init.headers['traceparent'] = '00-' + traceId + '-' + spanId + '-01';
        }
      } catch (e) {}

      return nativeFetch.apply(this, arguments).then(
        function (response) {
          var duration = Math.round(performance.now() - startTime);

          // Emit client trace span
          sendBeacon('/api/v1/ingest/spans', [{
            projectId: config.projectId,
            traceId: traceId,
            id: spanId,
            name: 'fetch ' + url.split('?')[0],
            service: window.location.hostname || 'browser-client',
            durationMs: duration,
            status: response.ok ? 'ok' : 'error',
            tags: {
              'http.url': url,
              'http.status_code': String(response.status),
              'client.origin': window.location.origin,
            },
          }]);

          if (!response.ok) {
            sendBeacon('/api/v1/ingest/events', {
              projectId: config.projectId,
              service: window.location.hostname,
              level: 'WARN',
              message: 'HTTP ' + response.status + ' on ' + url + ' (' + duration + 'ms)',
              attributes: {
                status: response.status,
                durationMs: duration,
                url: url,
                traceId: traceId,
              },
            });
          }
          return response;
        },
        function (err) {
          var duration = Math.round(performance.now() - startTime);
          sendBeacon('/api/v1/ingest/spans', [{
            projectId: config.projectId,
            traceId: traceId,
            id: spanId,
            name: 'fetch ' + url.split('?')[0],
            service: window.location.hostname || 'browser-client',
            durationMs: duration,
            status: 'error',
            tags: {
              'http.url': url,
              'error.message': err.message || 'Network error',
            },
          }]);

          sendBeacon('/api/v1/ingest/events', {
            projectId: config.projectId,
            service: window.location.hostname,
            level: 'ERROR',
            message: 'NetworkFetchFailure: ' + (err.message || 'Network error') + ' on ' + url + ' (' + duration + 'ms)',
            attributes: {
              url: url,
              durationMs: duration,
              traceId: traceId,
            },
          });
          throw err;
        }
      );
    };
  }

  // Expose Global Public API
  window.Sentinel = {
    init: function (options) {
      if (!options) return;
      for (var k in options) {
        if (options.hasOwnProperty(k)) {
          config[k] = options[k];
        }
      }
    },
    trackEvent: function (eventName, attributes) {
      sendBeacon('/api/v1/ingest/events', {
        projectId: config.projectId,
        service: window.location.hostname,
        level: 'INFO',
        message: 'Event: ' + eventName,
        attributes: attributes || {},
      });
    },
    captureException: function (error, attributes) {
      sendBeacon('/api/v1/ingest/errors', {
        projectId: config.projectId,
        type: (error && error.name) || 'CustomCapturedError',
        message: (error && error.message) || String(error),
        stack: error && error.stack ? error.stack : '',
        file: window.location.href,
        line: 1,
        service: window.location.hostname,
        attributes: attributes || {},
      });
    },
  };

  // Emit Initial Pageview / Handshake Beacon
  sendBeacon('/api/v1/ingest/events', {
    projectId: config.projectId,
    service: window.location.hostname || 'browser-client',
    level: 'INFO',
    message: 'Pageview: ' + window.location.pathname,
    attributes: {
      title: document.title,
      referrer: document.referrer || 'direct',
      screen: window.innerWidth + 'x' + window.innerHeight,
    },
  });
})(window, document);
