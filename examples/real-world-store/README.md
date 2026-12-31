# Synthetic local storefront

This example emits real HTTP request telemetry for **sample** interactions to a private, local Sentinel test project. It does not process payments, store orders or use customer data. It binds to the loopback interface and does not generate background sample traffic.

1. [Start Sentinel locally](../../README.md#run-locally). Create a disposable development project and copy its project ID and ingestion key (not the operator password).
2. In a separate Bash shell at the repository root, supply the local project credentials. Do not commit the key.

```bash
read -rp 'Test project ID: ' SENTINEL_PROJECT_ID
read -rsp 'Test project ingestion key: ' SENTINEL_INGESTION_KEY
echo
export SENTINEL_PROJECT_ID SENTINEL_INGESTION_KEY
export SENTINEL_ENDPOINT=http://127.0.0.1:3000
node examples/real-world-store/server.js
```

3. Visit [the synthetic storefront](http://127.0.0.1:4200/) and try the sample checkout, slow request and failure buttons. In Sentinel, select the test project and inspect Logs, Traces and Errors. A successful request to the example is not itself confirmation of delivery; verify the actual records.
4. Stop the example with Ctrl+C. Unset the project variables.

Optional browser instrumentation: create a **separate** disposable browser project. Set `SENTINEL_BROWSER_PROJECT_ID` and `SENTINEL_BROWSER_INGESTION_KEY` before starting the example, and configure Sentinel's `CORS_ALLOWED_ORIGINS` to include `http://127.0.0.1:4200`. That browser key is intentionally public in the page; the server project's key is never inserted into the HTML. Restart Sentinel after changing its configuration. Adjust `SENTINEL_EXAMPLE_PORT` if the local example port is occupied and update the allowed origin accordingly.

Only use the example with local test data. No SDK package publication, production account, or external service is necessary.
