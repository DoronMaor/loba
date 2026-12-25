---
name: Baseline Repo Audit
assignee: cto
project: pilot-readiness
---

Inspect the local Loba repository at `/workspace/loba` and summarize current health across all three components without making code changes:

- `apps/mobile`: verify dependencies/config, recent map/station-marker changes, and RTL/test status.
- `services/backend`: verify Go module layout, OpenAPI contract alignment (`contracts/openapi/loba-v1.yaml`), and `go test ./...` status.
- `services/prediction`: verify `uv` project setup and test status.

Note any missing tools, failing tests, or spec/contract mismatches and propose prioritized next issues.
