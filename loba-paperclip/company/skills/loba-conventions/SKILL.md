---
name: loba-conventions
description: Repository rules, architecture boundaries, Hebrew RTL, privacy, and scope guardrails for loba.
---

Follow these rules on every Loba task:

1. Read `docs/PRODUCT.md`, `docs/DECISIONS.md`, and the task's canonical spec before changing behavior.
2. Keep changes reviewable and update the canonical spec when behavior or contracts change.
3. Keep Hebrew RTL (default), English switching, mixed-direction text, live-data freshness degradation, and opt-in consent defaults in scope whenever touched.
4. Keep the mobile app native-only (Android & iOS, no browser support) and light-themed regardless of device appearance.
5. Before implementing any product screen, match it to the named image under `docs/design/mockups/`; flag missing or ambiguous references.
6. Go (`services/backend/`) is the single public API entry point; Python (`services/prediction/`) stays private to the backend network.
7. Zen Mode is explicitly out of scope — never add endpoints, models, services, or tests for it.
8. Never commit secrets, credentials, or raw passenger location data; redact sensitive fields in logs and error responses.
9. Never count a scheduled fallback as a successful live prediction.
10. Route production deploys, public communications, purchases, and commitments to the founder for approval.
