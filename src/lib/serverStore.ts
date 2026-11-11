import { LogEntry, ErrorEvent, WebVitalMetric, Project } from '@/types';
import { INITIAL_PROJECTS, INITIAL_LOGS, INITIAL_ERRORS, INITIAL_WEB_VITALS } from './mockData';

// Persistent in-memory + session storage singleton for Sentinel Server
class TelemetryStore {
  private static instance: TelemetryStore;

  public projects: Project[] = [...INITIAL_PROJECTS];
  public logs: LogEntry[] = [...INITIAL_LOGS];
  public errors: ErrorEvent[] = [...INITIAL_ERRORS];
  public webVitals: WebVitalMetric[] = [...INITIAL_WEB_VITALS];
  public recentEventCount: number = 1482900;

  private constructor() {}

  public static getInstance(): TelemetryStore {
    if (!TelemetryStore.instance) {
      TelemetryStore.instance = new TelemetryStore();
    }
    return TelemetryStore.instance;
  }

  // Validate Project Ingestion Key
  public validateKey(projectId: string, key?: string | null): boolean {
    if (!key) return false;
    const proj = this.projects.find((p) => p.id === projectId);
    if (!proj) return false;
    // Strip "Bearer " if present
    const cleanKey = key.replace(/^Bearer\s+/i, '').trim();
    return proj.ingestionKey === cleanKey;
  }

  // Add Log / Event with PII sanitization
  public addLog(log: Omit<LogEntry, 'id' | 'timestamp'> & { timestamp?: string }): LogEntry {
    const sanitizedMsg = this.sanitizePii(log.message);
    const newEntry: LogEntry = {
      id: `log-live-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: log.timestamp || new Date().toISOString().substring(11, 23),
      level: log.level,
      service: log.service,
      message: sanitizedMsg,
      traceId: log.traceId || `tr_${Math.random().toString(36).substring(2, 12)}`,
      spanId: log.spanId,
      attributes: log.attributes || {},
    };

    this.logs.unshift(newEntry);
    if (this.logs.length > 200) {
      this.logs.pop();
    }
    this.recentEventCount += 1;
    return newEntry;
  }

  // Add Error Event with deduplication / fingerprint grouping
  public addError(err: {
    type: string;
    message: string;
    stack?: string;
    file?: string;
    line?: number;
    col?: number;
    service: string;
    environment?: 'production' | 'staging' | 'development';
  }): ErrorEvent {
    const existing = this.errors.find(
      (e) => e.type === err.type && e.service === err.service
    );

    if (existing) {
      existing.occurrences += 1;
      existing.affectedUsers += 1;
      existing.lastSeen = 'Just now';
      existing.status = 'open';
      return existing;
    }

    const newError: ErrorEvent = {
      id: `err-${Date.now()}`,
      type: err.type,
      message: this.sanitizePii(err.message),
      stackTrace: err.stack || `Error: ${err.message}\n    at ${err.file || 'script.js'}:${err.line || 1}`,
      file: err.file || 'unknown.js',
      line: err.line || 1,
      col: err.col || 1,
      service: err.service,
      occurrences: 1,
      affectedUsers: 1,
      firstSeen: 'Just now',
      lastSeen: 'Just now',
      status: 'open',
      environment: err.environment || 'production',
    };

    this.errors.unshift(newError);
    return newError;
  }

  // Record Web Vital
  public updateWebVital(name: WebVitalMetric['name'], value: number) {
    const vital = this.webVitals.find((v) => v.name === name);
    if (vital) {
      vital.value = Number(value.toFixed(2));
      // Calibrate status
      if (name === 'LCP') vital.status = value <= 2.5 ? 'good' : value <= 4.0 ? 'needs-improvement' : 'poor';
      if (name === 'INP') vital.status = value <= 200 ? 'good' : value <= 500 ? 'needs-improvement' : 'poor';
      if (name === 'CLS') vital.status = value <= 0.1 ? 'good' : value <= 0.25 ? 'needs-improvement' : 'poor';
    }
  }

  // Basic PII Sanitization
  private sanitizePii(text: string): string {
    if (!text) return '';
    return text
      // Redact emails
      .replace(/[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+/g, '[REDACTED_EMAIL]')
      // Redact credit card numbers
      .replace(/\b(?:\d{4}[ -]?){3}\d{4}\b/g, '[REDACTED_CC]')
      // Redact bearer tokens
      .replace(/Bearer\s+[A-Za-z0-9-_=]+/gi, 'Bearer [REDACTED_TOKEN]');
  }
}

export const serverStore = TelemetryStore.getInstance();
