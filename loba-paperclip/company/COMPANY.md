---
name: loba
description: Israeli public transit app helping riders decide when to leave, what they can realistically catch, and how to recover when transit changes.
slug: loba
schema: agentcompanies/v1
version: 0.1.0
license: Proprietary
authors:
  - name: Doron Maor
tags:
  - transit
  - israel
  - mobile
  - go
  - python
  - rtl
goals:
  - Help riders in Israel decide when to leave, what they can realistically catch, and how to recover mid-trip.
  - Keep Hebrew RTL default layout, live-data freshness disclosures, and opt-in consent defaults intact across every change.
  - Deliver a reliable anonymous pilot covering mobile (Expo/RN), Go core API, and Python prediction service.
  - Never count a scheduled fallback as a successful live prediction.
---

**loba · לא בא** is an Israeli public transit app. The primary rider journey starts with a destination and continues through arrival.

## Local workspace

All agents operate against the local Loba repository mounted at `/workspace/loba`.

Key repository boundaries:
- `apps/mobile/` — Native-only Expo / React Native app (Android and iOS, MapLibre, Hebrew RTL default).
- `services/backend/` — Single Go module boundary for the API, ingest, worker, and migrate commands (`cmd/{api,ingest,worker,migrate}`, `internal/`, `migrations/`).
- `services/prediction/` — Private Python prediction service (`src/loba_prediction/`, `tests/`) managed with `uv`.
- `contracts/openapi/` — Shared OpenAPI 3.1 contracts (`loba-v1.yaml`).
- `docs/` — Canonical specs (`PRODUCT.md`, `DECISIONS.md`, `DESIGN.md`, `FRONTEND.md`, `BACKEND_PLAN.md`, `ARCHITECTURE.md`, `ROUTING.md`, `TRANSIT_DATA.md`, `TESTING.md`).

## Non-negotiable rules

- Read `docs/PRODUCT.md`, `docs/DECISIONS.md`, and the relevant spec before changing behavior.
- Zen Mode is explicitly out of scope; do not add endpoints, models, services, or tests for it.
- Never commit secrets, credentials, or raw passenger location data; redact sensitive fields in logs and error responses.
- Keep the app light regardless of device appearance and native-only (no browser target).
- Match any product screen change to the named image under `docs/design/mockups/` before implementing.
- Route production deploys, public communications, purchases, and external commitments to the founder for approval.
