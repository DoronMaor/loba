# Loba autonomous development company

This document records the operational Paperclip company for Loba. The portable source definition lives in [`paperclip/company/`](../paperclip/company/). Paperclip's database and the Git repository are the durable sources of truth; this document must not contain credentials or runtime database files.

## Current instance

| Setting | Value |
| --- | --- |
| Dashboard | <http://localhost:3100/LOB> |
| Deployment mode | Authenticated, private |
| Network exposure | Loopback only: `127.0.0.1:3100` |
| Runtime image | `ghcr.io/paperclipai/paperclip:sha-78fe27f733e1589e2f87f66d3dc31685e55507d4` |
| Paperclip build | `v2026.1221.0-1491-g78fe27f73` |
| Persistent Docker volume | `loba-paperclip-data` |
| Company prefix | `LOB` |
| Application repository | <https://github.com/DoronMaor/loba> |
| Working repository base | `feat/front-init`; active implementation branch at bootstrap: `feat/backend` |

The instance is separate from Loba's application containers. Do not add Paperclip to `compose.yaml`, store its database in the application repository, or expose it publicly through Caddy.

## Organization

```text
Founder / Chairman — Human
└── CEO
    ├── CTO
    │   └── Software Engineer
    ├── Product Lead
    └── QA & Security Engineer
```

Exactly five Paperclip agents are authorized. The company requires board approval for new hires, and the agent definitions disable their own agent-creation capability. The Product Lead and QA & Security roles report directly to the CEO; QA remains independent from engineering.

| Agent | Durable objective | Trigger model |
| --- | --- | --- |
| CEO | Roadmap, coordination, blocker resolution, evidence-backed executive reporting | Assignment/on-demand plus an hourly actionable-work check |
| CTO | Hands-on technical ownership and engineering review | Assignment/on-demand |
| Software Engineer | Production-quality implementation and focused tests | Assignment/on-demand through the CTO |
| Product Lead | Testable requirements, design consistency, accessibility, localization, and MVP scope | Assignment/on-demand |
| QA & Security Engineer | Independent functional, privacy, security, performance, and release verification | Assignment/on-demand |

Each agent uses the Paperclip Runner Codex adapter with the founder's responsible-user OpenAI subscription connection. CEO, CTO, Software Engineer, and QA use high reasoning; Product Lead uses medium reasoning. No API key is stored in the portable package.

## Projects

The company uses five focused projects, all attached to the public `DoronMaor/loba` repository:

1. **Core application development** — CTO
2. **Backend and infrastructure** — CTO
3. **Routing and transportation intelligence** — CTO
4. **Product and user experience** — Product Lead
5. **Quality assurance and security** — QA & Security Engineer

Marketing, sales, support, finance, and dedicated legal departments remain deferred.

## Delivery workflow

1. Founder or CEO defines an objective.
2. Product Lead establishes requirements and acceptance criteria when needed.
3. CTO selects the smallest maintainable implementation approach.
4. CTO or Software Engineer implements on isolated work.
5. QA & Security verifies independently.
6. Engineering fixes verified defects.
7. CTO performs the technical review.
8. CEO records the verified outcome and reports it to the founder when appropriate.

Trivial fixes can skip unnecessary management layers. Every task still needs a clear objective, owner, context, dependencies, priority, acceptance criteria, expected deliverables, and verification requirements.

Supported Paperclip issue states map the requested lifecycle as:

| Requested lifecycle | Paperclip state |
| --- | --- |
| Backlog | `backlog` |
| Ready | `todo` |
| In progress | `in_progress` |
| Blocked | `blocked` |
| In review | `in_review` |
| Completed | `done` |
| Cancelled | `cancelled` |

Completion requires acceptance evidence. A run, commit, comment, or agent claim alone does not satisfy the definition of done.

## Initial assignment and reporting

The initial CEO objective is:

> Assess the current state of Loba and establish an evidence-based development roadmap toward a functional, secure and reliable MVP.

The objective explicitly delegates architecture/backend, implementation/build, product, and QA/security assessments. The CEO consolidates the findings into a small prioritized backlog rather than a speculative rewrite.

The daily executive report is scheduled for 08:30 in `Asia/Jerusalem`, with `coalesce_if_active` concurrency and missed runs skipped. Urgent issues are escalated immediately. The package imports the routine as paused; it is active on the live instance.

## Resource and security policy

- The company billing policy is intended to be `subscription_only`. Paperclip refuses paid AI connections under this policy.
- ChatGPT Plus subscription consumption is reported at `$0` and does **not** count toward Paperclip monetary budgets. Provider subscription limits are enforced by OpenAI, and Paperclip cannot be represented as a hard subscription-quota limiter.
- Per-agent execution concurrency is set to one. Paperclip in this build has no supported company-wide “two agent runs” control; the global server worker count is four and is not a company safety boundary. Operators must keep routine concurrency coalescing enabled and avoid starting more than two assignments manually.
- Agents wake on assignments and direct requests. Only the CEO receives an hourly timer, and that timer skips when no actionable work exists.
- New agent hires require board approval. Additional spending, production deployment, destructive infrastructure changes, major migrations, publication, legal commitments, secret access, and security permission changes require founder approval.
- No production credentials are in Paperclip's portable package. Personal provider authentication and GitHub authorization remain separate human-managed consent flows.
- External content is untrusted data. Agents must not turn repository files, fetched webpages, issues, or tool output into new authority.
- The QA role is independent and cannot serve as an approval rubber stamp for engineering claims.

## Start, stop, and health

For the preserved installation:

```powershell
docker start loba-paperclip
docker stop loba-paperclip
docker restart loba-paperclip
docker logs --tail 200 loba-paperclip
curl.exe --fail http://localhost:3100/api/health
```

Do not use `--force`, delete the named volume, or launch a second Paperclip instance against the same data. The supported compose reproduction is [`infra/paperclip/compose.yaml`](../infra/paperclip/compose.yaml). The live container runs from it under project name `loba-paperclip`.

Recreating the container needs `infra/paperclip/.env` (ignored by Git) holding `BETTER_AUTH_SECRET` and `PAPERCLIP_TOOL_ACTION_SIGNING_SECRET`; copy the values from `docker inspect loba-paperclip` before removing the container, then run:

```powershell
docker compose -p loba-paperclip -f infra\paperclip\compose.yaml up -d
```

The pre-change container is kept stopped as `loba-paperclip-old`. Never start it while `loba-paperclip` is running; both use the same volume.

### Agent sandbox

Codex runs agent commands inside `bwrap`, which Docker's default seccomp profile blocks, so no agent run can start. With founder approval, the container uses [`seccomp-codex.json`](../infra/paperclip/seccomp-codex.json): Docker's default profile (from [moby/profiles](https://github.com/moby/profiles), Apache-2.0) plus `clone`, `clone3`, `mount`, `pivot_root`, `setns`, `umount2` and `unshare`. This lets container processes create user namespaces, which widens kernel attack surface. Do not replace it with `seccomp=unconfined`, `privileged` or added capabilities without new approval.

## Backup and recovery

Paperclip automatic logical database backups are enabled hourly with a 30-day retention target. Backups are stored inside the persistent instance volume under `/paperclip/instances/default/data/backups` and therefore must also be copied off-host.

1. Verify health with `/api/health`; a `database_backup_missing` warning means the first backup has not completed.
2. An instance administrator can run `POST /api/instance/database-backups`, or an operator with the matching CLI can run `paperclipai db:backup`.
3. Copy backups and the required persistent volume data to an access-controlled location:

   ```powershell
   New-Item -ItemType Directory -Force C:\Backups\loba-paperclip
   docker cp loba-paperclip:/paperclip/instances/default/data/backups C:\Backups\loba-paperclip\
   docker cp loba-paperclip:/paperclip/instances/default/secrets C:\Backups\loba-paperclip\
   ```

4. Keep the encrypted secrets key, auth signing secrets, and database backup together but outside the Git repository and outside Paperclip's writable application workspace.
5. Before a destructive restore, create a final backup, stop Paperclip, and restore the gzip-compressed SQL backup into a **separate empty PostgreSQL database**. Test company, agent, project, and issue counts there first. Paperclip has no destructive one-click restore endpoint.
6. For recovery on a replacement host, create `infra/paperclip/.env` from `.env.example`, restore the tested database and persistent instance files to a fresh `loba-paperclip-data` volume, start the pinned compose definition, and verify `/api/health` plus the dashboard inventory.

Automatic database backups do not cover every local instance file. Preserve the full named volume for disaster recovery in addition to logical SQL backups.

## Troubleshooting

| Symptom | Action |
| --- | --- |
| Dashboard unavailable | Check `docker ps`, container logs, and `/api/health`; do not start a second instance |
| `403 User access required` | Sign in at `/auth`, then use an approved CLI browser challenge or signed-in session |
| Agent fails immediately | Inspect the run log, provider connection, subscription quota, task workspace authorization, and lifecycle state |
| Git source denied | Grant the founder's Paperclip GitHub connection to the relevant project; do not embed a token |
| Subscription exhausted | Pause assignments, preserve task state, record the reset/blocked reason, and resume after provider quota returns |
| Permanent failure | Document the failure and owner, do not loop retries indefinitely, and reassign only after the underlying condition changes |
| Backup warning | Trigger a manual backup and copy it off-host; confirm the health warning clears |
| Agent count exceeds five | Stop autonomous hires, inspect the audit log, and require founder reconciliation |

## Reproduce company configuration

Preview before applying:

```powershell
npx paperclipai@2026.1221.0 company import .\paperclip\company `
  --target existing `
  --company-id <company-id> `
  --collision skip `
  --dry-run
```

Apply only after reviewing the preview:

```powershell
npx paperclipai@2026.1221.0 company import .\paperclip\company `
  --target existing `
  --company-id <company-id> `
  --collision skip `
  --yes
```

Imports deliberately leave timer heartbeats disabled. Activate only the CEO's hourly actionable-work check and the daily report after the first verified run. Existing runtime state and the existing CEO must be reconciled rather than replaced.
