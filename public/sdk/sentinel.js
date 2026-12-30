/**
 * Sentinel Web Observability Client SDK v2.0.0
 * Zero-dependency, lightweight (<5KB), privacy-first.
 * Micro-batch buffering + recursive PII redaction + W3C trace propagation.
 */
(function (window, document) {
  'use strict';

  if (window.__SENTINEL_LOADED__) return;

  var currentScript =
    document.currentScript ||
    (function () {
      var scripts = document.getElementsByTagName('script');
      return scripts[scripts.length - 1];
    })();

  var projectId = currentScript ? currentScript.getAttribute('data-project-id') : null;
  var ingestKey = currentScript
    ? currentScript.getAttribute('data-ingest-key') || currentScript.getAttribute('data-key')
    : null;
  if (!projectId || !ingestKey) return;
  window.__SENTINEL_LOADED__ = true;
  var endpoint =
    (currentScript && currentScript.getAttribute('data-api-url')) || window.location.origin;

  var config = {
    projectId: projectId,
    ingestKey: ingestKey,
    endpoint: endpoint.replace(/\/$/, ''),
    environment: 'production',
    captureErrors: true,
    captureNetwork: true,
    captureVitals: true,
    batchIntervalMs: 1500,
    batchSize: 8,
  };

  // --- Deep In-Body PII Masker (Zero-ReDoS Bounded Regex) ---
  var EMAIL_REGEX = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,24}\b/g;
  var CC_REGEX = /\b(?:\d{4}[ -]?){3}\d{4}\b/g;
  var TOKEN_REGEX = /(Bearer\s+|api[_-]?key[:=]\s*)[A-Za-z0-9\-_=]+/gi;
  var PASSWD_REGEX = /("password"\s*:\s*)"[^"]+"/gi;

  function redactPii(value) {
    if (typeof value === 'string') {
      return value
        .replace(EMAIL_REGEX, '[REDACTED_EMAIL]')
        .replace(CC_REGEX, '[REDACTED_CC]')
        .replace(TOKEN_REGEX, '$1[REDACTED_TOKEN]')
        .replace(PASSWD_REGEX, '$1"[REDACTED_PASS]"');
    }
    if (value && typeof value === 'object') {
      if (Array.isArray(value)) {
        return value.map(redactPii);
      }
      var sanitized = {};
      for (var k in value) {
        if (Object.prototype.hasOwnProperty.call(value, k)) {
          var lowerKey = k.toLowerCase();
          if (
            lowerKey.includes('password') ||
            lowerKey.includes('secret') ||
            lowerKey.includes('authorization') ||
            lowerKey.includes('cardnumber') ||
            lowerKey.includes('cvv')
          ) {
            sanitized[k] = '[REDACTED_SENSITIVE]';
          } else {
            sanitized[k] = redactPii(value[k]);
          }
        }
      }
      return sanitized;
    }
    return value;
  }

  // --- Micro-Batch Event Buffer ---
  var buffer = {
    logs: [],
    errors: [],
    vitals: [],
    spans: [],
  };
  var flushTimer = null;

  function scheduleFlush() {
    if (flushTimer) return;
    flushTimer = setTimeout(function () {
      flush();
    }, config.batchIntervalMs);
  }

  function queueItem(type, item) {
    var sanitized = redactPii(item);
    if (buffer[type]) {
      buffer[type].push(sanitized);
    }
    var totalCount =
      buffer.logs.length + buffer.errors.length + buffer.vitals.length + buffer.spans.length;
    if (totalCount >= config.batchSize) {
      flush();
    } else {
      scheduleFlush();
    }
  }

  function flush() {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    var totalCount =
      buffer.logs.length + buffer.errors.length + buffer.vitals.length + buffer.spans.length;
    if (totalCount === 0) return;

    var payload = {
      logs: buffer.logs,
      errors: buffer.errors,
      vitals: buffer.vitals,
      spans: buffer.spans,
    };

    // Reset buffer
    buffer = { logs: [], errors: [], vitals: [], spans: [] };

    sendHttp('/api/v1/ingest/batch', payload);
  }

  function sendHttp(url, data) {
    var fullUrl = config.endpoint + url;
    var jsonPayload = JSON.stringify(data);

    if (window.fetch) {
      try {
        window
          .fetch(fullUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer ' + config.ingestKey,
            },
            body: jsonPayload,
            keepalive: true,
            credentials: 'omit',
            mode: 'cors',
          })
          .catch(function () {});
        return;
      } catch (e) {}
    }

    if (navigator.sendBeacon) {
      try {
        var blob = new Blob([jsonPayload], { type: 'application/json' });
        navigator.sendBeacon(fullUrl, blob);
        return;
      } catch (e) {}
    }
  }

  // Flush buffer on page exit
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') flush();
    });
    window.addEventListener('pagehide', flush);
  }

  // Omit query strings and fragments from automatically captured URLs.
  function cleanUrl(value) {
    return String(value || '').split(/[?#]/, 1)[0];
  }

  // --- 1. Error Tracking ---
  if (config.captureErrors) {
    var oldOnError = window.onerror;
    window.onerror = function (message, source, lineno, colno, error) {
      queueItem('errors', {
        projectId: config.projectId,
        type: (error && error.name) || 'JavascriptRuntimeError',
        message: String(message),
        stack: error && error.stack ? error.stack : '',
        file: cleanUrl(source || window.location.href),
        line: lineno || 1,
        col: colno || 1,
        service: window.location.hostname || 'browser-client',
      });
      flush(); // Flush immediately for critical errors

      if (typeof oldOnError === 'function') {
        return oldOnError.apply(this, arguments);
      }
      return false;
    };

    window.addEventListener('unhandledrejection', function (event) {
      var reason = event.reason;
      queueItem('errors', {
        projectId: config.projectId,
        type: 'UnhandledPromiseRejection',
        message: (reason && reason.message) || String(reason) || 'Promise rejected',
        stack: (reason && reason.stack) || '',
        file: cleanUrl(window.location.href),
        line: 1,
        col: 1,
        service: window.location.hostname || 'browser-client',
      });
      flush();
    });
  }

  // --- 2. Core Web Vitals Tracking ---
  if (config.captureVitals && window.PerformanceObserver) {
    // CLS
    try {
      var clsValue = 0;
      var clsObserver = new PerformanceObserver(function (entryList) {
        var entries = entryList.getEntries();
        for (var i = 0; i < entries.length; i++) {
          if (!entries[i].hadRecentInput) {
            clsValue += entries[i].value;
          }
        }
      });
      clsObserver.observe({ type: 'layout-shift', buffered: true });

      var reportCls = function () {
        if (clsValue > 0) {
          queueItem('vitals', {
            projectId: config.projectId,
            name: 'CLS',
            value: parseFloat(clsValue.toFixed(4)),
            rating: clsValue <= 0.1 ? 'good' : clsValue <= 0.25 ? 'needs-improvement' : 'poor',
            route: window.location.pathname,
          });
        }
      };
      window.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') reportCls();
      });
    } catch (e) {}

    // LCP
    try {
      var lcpObserver = new PerformanceObserver(function (entryList) {
        var entries = entryList.getEntries();
        var lastEntry = entries[entries.length - 1];
        if (lastEntry) {
          var val = Math.round(lastEntry.startTime);
          queueItem('vitals', {
            projectId: config.projectId,
            name: 'LCP',
            value: val,
            rating: val <= 2500 ? 'good' : val <= 4000 ? 'needs-improvement' : 'poor',
            route: window.location.pathname,
          });
        }
      });
      lcpObserver.observe({ type: 'largest-contentful-paint', buffered: true });
    } catch (e) {}

    // FID
    try {
      var fidObserver = new PerformanceObserver(function (entryList) {
        var firstInput = entryList.getEntries()[0];
        if (firstInput) {
          var delay = Math.round(firstInput.processingStart - firstInput.startTime);
          queueItem('vitals', {
            projectId: config.projectId,
            name: 'FID',
            value: delay,
            rating: delay <= 100 ? 'good' : delay <= 300 ? 'needs-improvement' : 'poor',
            route: window.location.pathname,
          });
        }
      });
      fidObserver.observe({ type: 'first-input', buffered: true });
    } catch (e) {}
  }

  // --- 3. Distributed Tracing & W3C Trace Context ---
  if (config.captureNetwork && window.fetch) {
    var originalFetch = window.fetch;
    window.fetch = function (input, init) {
      var rawUrl = typeof input === 'string' ? input : input && (input.url || input.href);
      var target;
      try {
        target = new URL(rawUrl || '', window.location.href);
      } catch (_) {
        return originalFetch.apply(this, arguments);
      }

      // Preserve cross-origin fetch behavior and avoid leaking trace context to other origins.
      if (target.origin !== window.location.origin || target.pathname.includes('/api/v1/ingest')) {
        return originalFetch.apply(this, arguments);
      }

      var method = (init && init.method) || (input && input.method) || 'GET';

      var traceId = Array.from({ length: 32 }, function () {
        return Math.floor(Math.random() * 16).toString(16);
      }).join('');
      var spanId = Array.from({ length: 16 }, function () {
        return Math.floor(Math.random() * 16).toString(16);
      }).join('');
      var traceparent = '00-' + traceId + '-' + spanId + '-01';

      var modifiedInit = init ? Object.assign({}, init) : {};
      var headers = new Headers(modifiedInit.headers || (input && input.headers) || {});
      headers.set('traceparent', traceparent);
      headers.set('X-Trace-Id', traceId);
      headers.set('X-Span-Id', spanId);
      modifiedInit.headers = headers;

      var startTime = performance.now();
      return originalFetch.call(this, input, modifiedInit).then(
        function (response) {
          var duration = Math.round(performance.now() - startTime);
          queueItem('spans', {
            projectId: config.projectId,
            traceId: traceId,
            id: spanId,
            name: method + ' ' + target.pathname,
            service: window.location.hostname || 'browser-client',
            durationMs: duration,
            status: response.status >= 400 ? 'error' : 'ok',
            tags: {
              'http.method': method,
              'http.url': target.origin + target.pathname,
              'http.status_code': String(response.status),
            },
          });
          return response;
        },
        function (error) {
          var duration = Math.round(performance.now() - startTime);
          queueItem('spans', {
            projectId: config.projectId,
            traceId: traceId,
            id: spanId,
            name: method + ' ' + target.pathname,
            service: window.location.hostname || 'browser-client',
            durationMs: duration,
            status: 'error',
            tags: {
              'http.method': method,
              'http.url': target.origin + target.pathname,
              'error.message': (error && error.message) || 'Network Error',
            },
          });
          throw error;
        }
      );
    };
  }

  // --- 4. Automatic Page View Telemetry ---
  queueItem('logs', {
    projectId: config.projectId,
    level: 'INFO',
    service: window.location.hostname || 'browser-client',
    message: 'Page view: ' + (window.location.pathname || '/'),
    attributes: {
      url: cleanUrl(window.location.href),
      referrer: cleanUrl(document.referrer) || 'direct',
      screen: window.innerWidth + 'x' + window.innerHeight,
    },
  });

  // --- Public SDK API ---
  window.Sentinel = {
    version: '2.0.0',
    log: function (level, message, attributes) {
      queueItem('logs', {
        projectId: config.projectId,
        level: level.toUpperCase(),
        service: window.location.hostname || 'browser-client',
        message: message,
        attributes: attributes || {},
      });
    },
    error: function (err, attributes) {
      queueItem('errors', {
        projectId: config.projectId,
        type: (err && err.name) || 'CustomError',
        message: (err && err.message) || String(err),
        stack: (err && err.stack) || '',
        file: cleanUrl(window.location.href),
        line: 1,
        col: 1,
        service: window.location.hostname || 'browser-client',
        attributes: attributes || {},
      });
      flush();
    },
    flush: flush,
  };
})(window, document);
