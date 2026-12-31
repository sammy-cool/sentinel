import { MAX_INGEST_RECORDS } from './ingestionLimits';

// Sentinel currently accepts selected OTLP JSON fields for traces and logs.
export function otlpCollectorConfig(origin: string, projectId: string): string {
  return `# otel-collector-config.yaml
# Set SENTINEL_INGESTION_KEY in the Collector process environment.
# This config accepts OTLP on loopback and exports uncompressed JSON.
receivers:
  otlp:
    protocols:
      http:
        endpoint: 127.0.0.1:4318

exporters:
  otlp_http/sentinel:
    endpoint: ${JSON.stringify(origin)}
    encoding: json
    compression: none
    sending_queue:
      batch:
        sizer: items
        min_size: ${MAX_INGEST_RECORDS}
        max_size: ${MAX_INGEST_RECORDS}
        flush_timeout: 200ms
    headers:
      x-sentinel-project-id: ${JSON.stringify(projectId)}
      authorization: "Bearer \${env:SENTINEL_INGESTION_KEY}"

service:
  pipelines:
    traces:
      receivers: [otlp]
      exporters: [otlp_http/sentinel]
    logs:
      receivers: [otlp]
      exporters: [otlp_http/sentinel]`;
}
