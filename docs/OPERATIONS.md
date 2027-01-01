# Operations

Start with local development and staging. Record production topology and actual commands after infrastructure is selected. Keep credentials environment-scoped and out of the repository.

| Signal | Initial response |
| --- | --- |
| Schedule import fails validation | Keep the previous validated schedule, inspect fixture and calendar changes, retry after correction |
| Real-time observation age rises | Check upstream status and ingestion lag, expire stale predictions, verify schedule fallback |
| Route error or latency rises | Correlate by release and data version, isolate the failing boundary, roll back if warranted |
| Privacy control or deletion fails | Contain the affected operation, preserve appropriate evidence, and escalate through the legal owner |

Before a production release, rehearse rollback and restore, verify monitoring and feed fallback, confirm environment-specific configuration, and attach the release evidence for founder approval. Track incidents with timeline, impact, mitigation, and follow-up.

## OpenTelemetry logs and Grafana Cloud

[Loba's Grafana Cloud stack](https://miniyarrow586.grafana.net) receives logs over OTLP/HTTP. The [Compose overlay](../compose.observability.yaml) configures rotated JSON logs and runs an OpenTelemetry Collector on a separate egress network, with no published ports or Docker socket. The Collector reads the Linux Docker containers directory read-only and persists file offsets and a bounded send queue in the `otel_logs_state` volume. Set `LOBA_DOCKER_CONTAINERS_DIR` if Docker uses a nondefault data root.

In the stack's OpenTelemetry connection settings, get the OTLP base endpoint ending in `/otlp` and the OTLP instance ID. Create a stack-scoped access policy token with `logs:write`. Store only the raw token bytes, without a trailing newline, at `/etc/loba/secrets/grafana-cloud-logs-token` on the deployment host. The file is owned by `root:root` with mode `0600`, and the parent directory has mode `0700`. Docker mounts the file read-only into the Collector, and the Collector reads it directly. The Collector appends `/v1/logs`. [Grafana Cloud OTLP setup](https://grafana.com/docs/grafana-cloud/send-data/otlp/send-data-otlp/)

To enter the token on the host without putting it in shell history or command-line arguments, run the following and paste it at the hidden prompt. This creates the file only if it does not already exist.

```sh
sudo install -d -m 0700 /etc/loba/secrets
sudo bash -c 'umask 077; set -o noclobber; read -rs -p "Grafana logs token: " token; printf "\n" >&2; if [[ -n "$token" ]]; then printf "%s" "$token" > /etc/loba/secrets/grafana-cloud-logs-token; else exit 1; fi'
```

| Host environment variable | Purpose |
| --- | --- |
| `GRAFANA_CLOUD_OTLP_ENDPOINT` | HTTPS OTLP base endpoint |
| `GRAFANA_CLOUD_INSTANCE_ID` | Numeric OTLP instance ID |
| `LOBA_GRAFANA_LOGS_TOKEN_FILE` | Optional override for the host secret file path. This variable contains the path only. |
| `LOBA_OTEL_ENVIRONMENT` | Dashboard environment label. Set explicitly for staging and production. |

On the Linux deployment host, append `-f compose.observability.yaml` after the normal Compose files. Apply first in staging. Docker must recreate containers to apply logging driver options. Include the approved production Compose overlay to collect Caddy. Validate with `docker compose … config --quiet` to avoid printing interpolated credentials.

### Local Windows setup

For Docker Desktop in Linux-container mode, use the existing [development Compose configuration](../compose.dev.yaml). Run [the PowerShell credential setup](../scripts/set-grafana-logs-credentials.ps1) from a local PowerShell window. It prompts for the stack's OTLP base endpoint, numeric OTLP instance ID, and hidden token. It stores the token in `%LOCALAPPDATA%\Loba\telemetry\grafana-cloud-logs-token`, restricted to the current user and Windows SYSTEM. Its separate `grafana.env` file contains the endpoint, instance ID, and token file path only.

```powershell
docker compose --env-file .env --env-file "$env:LOCALAPPDATA\Loba\telemetry\grafana.env" -f compose.yaml -f compose.dev.yaml -f compose.observability.yaml up -d --build
```

Use the API liveness endpoint at `http://127.0.0.1:8080/api/v1/health` to generate a request. In Grafana Explore, query `{service_namespace="loba", deployment_environment_name="development", service_name="loba-api"} |= "http_request"` and look for the request timestamp, route template, and HTTP status.

For subsequent local rebuilds, run `.\scripts\rebuild-backend.ps1`. It detects the saved Grafana settings and uses the observability overlay throughout the rebuild, including the Compose logging labels.

Import [Loba | OpenTelemetry Logs](../infra/monitoring/loba-otel-logs.dashboard.json) and select the stack's Loki datasource. In Explore, set the time range to the last 15 minutes and run `{service_namespace="loba"}`. Confirm API, ingestion, worker and infrastructure records by `service_name` and `deployment_environment_name`. The dashboard includes API 5xx events, request latency, and a view for static refreshes and real-time poll outcomes.

The [Collector pipeline](../infra/monitoring/otel-logs.yaml) sends structured application event names and selected operational fields. Raw bodies, request paths, headers, URLs, and free-text errors are excluded. Untagged and unrelated containers are excluded. Caddy and other infrastructure retain limited operational events and severity. Mobile/device telemetry is outside this server log setup. Review exported fields and Cloud retention before authorizing production collection.

Run `python infra/monitoring/test_otel_logs.py /path/to/otelcol-contrib` with Collector Contrib 0.131.0 to test real OTLP export and redaction with synthetic records and a loopback receiver. For missing logs, check Collector errors, confirm the tokens and endpoint belong to the same stack, and verify that containers were recreated with the overlay. Disable the overlay and stop the Collector to roll back, retaining the state volume for a later restart.
