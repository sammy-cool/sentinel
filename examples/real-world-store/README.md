# Synthetic local storefront

This example emits real HTTP request telemetry for **sample** interactions to a private, local Sentinel test project. It does not process payments, store orders or use customer data. It binds to the loopback interface and does not generate background sample traffic.

1. [Start Sentinel locally](../../README.md#run-locally). Create a disposable development project and copy its project ID and ingestion key (not the operator password).
2. In a separate terminal at the Sentinel repository root, supply the local project credentials. Do not commit the key. Use the same Node version as your Sentinel workspace. The example imports the bundled CommonJS SDK directly, so no additional package install is needed.

**Bash**

```bash
read -rp 'Test project ID: ' SENTINEL_PROJECT_ID
read -rsp 'Test project ingestion key: ' SENTINEL_INGESTION_KEY
echo
export SENTINEL_PROJECT_ID SENTINEL_INGESTION_KEY
export SENTINEL_ENDPOINT=http://127.0.0.1:3000
node examples/real-world-store/server.js
unset SENTINEL_PROJECT_ID SENTINEL_INGESTION_KEY SENTINEL_ENDPOINT
```

**PowerShell 7.2+**

```powershell
$env:SENTINEL_PROJECT_ID = Read-Host 'Test project ID'
$env:SENTINEL_INGESTION_KEY = Read-Host 'Test project ingestion key' -MaskInput
$env:SENTINEL_ENDPOINT = 'http://127.0.0.1:3000'
try {
    node examples/real-world-store/server.js
} finally {
    Remove-Item Env:SENTINEL_PROJECT_ID,Env:SENTINEL_INGESTION_KEY,Env:SENTINEL_ENDPOINT
}
```

3. Visit [the synthetic storefront](http://127.0.0.1:4200/) in your browser. Choose a sample checkout, send a slow request (about 450 ms), then send the synthetic HTTP 500. The local server remains running.
4. In [the local Sentinel workspace](http://127.0.0.1:3000/dashboard), select the test project and inspect these views:
   - **Logs:** filter by `sample-storefront`; look for `POST /api/checkout` and `GET /api/trigger-crash`, including their HTTP status codes.
   - **Distributed Tracing:** choose `HTTP GET /api/slow-operation` and inspect the recorded span duration.
   - **Errors:** select the synthetic storefront error.

   A successful request to the example is not itself confirmation of delivery. Wait for the workspace to refresh and verify these actual project-scoped records.

5. Stop the example with Ctrl+C and clear the credentials from your terminal using the cleanup commands above.

Optional browser instrumentation: create a **separate** disposable browser project. Set `SENTINEL_BROWSER_PROJECT_ID` and `SENTINEL_BROWSER_INGESTION_KEY` before starting the example, and configure Sentinel's `CORS_ALLOWED_ORIGINS` to include `http://127.0.0.1:4200`. That browser key is intentionally public in the page; the server project's key is never inserted into the HTML. Restart Sentinel after changing its configuration. Adjust `SENTINEL_EXAMPLE_PORT` if the local example port is occupied and update the allowed origin accordingly.

Only use the example with local test data. No SDK package publication, production account, or external service is necessary.
