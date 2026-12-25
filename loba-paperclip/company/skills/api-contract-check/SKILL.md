---
name: api-contract-check
description: Verify changes stay synchronized with contracts/openapi/loba-v1.yaml and respect the Go single-gateway boundary.
---

When modifying API endpoints, request/response schemas, or client API calls:

1. Inspect `/workspace/loba/contracts/openapi/loba-v1.yaml` first.
2. Confirm Go (`services/backend/`) remains the single public API entry point for mobile; Python prediction endpoints are private to the backend network.
3. Update `contracts/openapi/loba-v1.yaml`, Go handlers/models, and mobile API clients together so field names, nullability, and freshness/time-basis fields stay consistent.
4. Verify sensitive fields (secrets, credentials, raw passenger location data) are never exposed in responses, query logs, or error bodies.
5. Run the relevant backend and mobile unit tests covering the changed contract.
