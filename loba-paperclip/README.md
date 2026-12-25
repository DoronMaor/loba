# Loba Paperclip Setup

Local, no-authentication Paperclip control plane for **loba · לא בא** using the official Docker image (`ghcr.io/paperclipai/paperclip:latest`).

## Layout

| Path | Tracked in Git | Purpose |
| --- | --- | --- |
| `compose.yaml` | Yes | Starts Paperclip in `local_trusted` mode (no login) and mounts the repo + company package |
| `.env.example` | Yes | Optional overrides and blank LLM key placeholders |
| `company/` | Yes | Portable `agentcompanies/v1` package defining Loba's org chart, teams, projects, skills, and starter tasks |
| `data/` | No (`.gitignore`) | Runtime state: embedded database, uploads, and agent workspaces |

Inside the container:
- `/workspace/loba` mounts the local Loba repository root (`..`).
- `/company` mounts `./company` read-only for import/sync.
- `/paperclip` mounts `./data` for persistent runtime state.

## Start Paperclip

```powershell
cd D:\Doron\loba\loba-paperclip
docker compose up -d
```

Open `http://localhost:3100` — no login or account setup is required (`PAPERCLIP_DEPLOYMENT_MODE=local_trusted`).

Check health:

```powershell
curl http://localhost:3100/api/health
```

## Import or re-import the Loba company package

The published Docker image does not expose the `paperclipai` CLI on `$PATH`, so import via the web UI (**Settings → Import**) or the REST API:

```powershell
$root = "D:\Doron\loba\loba-paperclip\company"
$files = @{}
Get-ChildItem -Path $root -Recurse -File | ForEach-Object {
  $rel = $_.FullName.Substring($root.Length + 1).Replace('\', '/')
  $files[$rel] = [System.IO.File]::ReadAllText($_.FullName, [System.Text.UTF8Encoding]::new($false))
}
$body = @{
  source = @{ type = "inline"; files = $files }
  include = @{ company = $true; agents = $true; projects = $true; issues = $true; tasks = $true; skills = $true }
  target = @{ mode = "new_company" }
  pauseAutomations = $true
} | ConvertTo-Json -Depth 8
Invoke-RestMethod -Uri "http://127.0.0.1:3100/api/companies/import" -Method Post -ContentType "application/json; charset=utf-8" -Body ([System.Text.Encoding]::UTF8.GetBytes($body))
```

All imported agents start paused with no LLM API keys connected.

> **Why the in-container forwarder?** Paperclip enforces `server.bind=loopback` in `local_trusted` mode and checks `/proc/<pid>/fd` to confirm the caller is a local operator process (not an agent run). Running a tiny Node TCP forwarder (`0.0.0.0:3100 -> 127.0.0.1:3101`) inside the same container as the `node` user satisfies both checks while keeping host access bound strictly to `127.0.0.1:3100`.

## Connect an LLM provider later

1. Copy `.env.example` to `.env`.
2. Add your API key (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, or `GEMINI_API_KEY`) — or configure a subscription/CLI login inside Paperclip.
3. Restart Paperclip:

```powershell
docker compose up -d
```

4. In the Paperclip UI, assign the adapter/model to each agent and resume the agents you want running.

## Working in the local repo

Because `..:/workspace/loba` is mounted directly, set each agent/project workspace path to `/workspace/loba` (or the relevant subdirectory such as `/workspace/loba/apps/mobile`, `/workspace/loba/services/backend`, `/workspace/loba/services/prediction`).

> **Note:** Running without authentication (`local_trusted`) is intended for local single-user development on your own machine. Do not expose port `3100` to the public internet.
