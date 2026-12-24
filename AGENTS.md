# Working in loba

Read [Product](docs/PRODUCT.md), [Decisions](docs/DECISIONS.md), and the spec for your task before changing behavior. Follow folder-level instructions if the repository adds them.

- Work from the assigned issue and its acceptance criteria. Surface conflicts between specs in the issue and record resolved decisions in the decision log.
- Keep changes reviewable. Run available checks through the feature's normal entry point and record the commands, results, and any untested paths.
- Keep Hebrew RTL, live-data degradation, and consent defaults in scope when a change touches those flows.
- Use synthetic or appropriately licensed fixtures. Keep secrets and identifiable trip or location data out of Git, logs, and task descriptions.
- Update the canonical spec when a behavior or contract changes. Link related issues, code, and verification in the handoff.
- Route production deploys, public communications, purchases, and commitments to the founder for approval. See [Paperclip](docs/PAPERCLIP.md) for ownership and escalation.
- Before implementing a product screen, match it to the named image under `docs/design/mockups/`. Tell the user if the reference is missing or the filename is ambiguous.

## Backend conventions

- Go core backend lives in `services/backend/` (`cmd/{api,ingest,worker,migrate}`, `internal/`, `migrations/`).
- Python prediction service lives in `services/prediction/` (`src/loba_prediction/`, `tests/`) managed with `uv`.
- Shared OpenAPI 3.1 contracts live in `contracts/openapi/`.
- Track backend milestones, architectural reconciliations, and threat model updates in [Backend plan](docs/BACKEND_PLAN.md).
- Zen Mode is explicitly out of scope; do not add endpoints, models, services, or tests for it.
- Never commit secrets, credentials, or raw passenger location data; redact sensitive fields in logs and error responses.
