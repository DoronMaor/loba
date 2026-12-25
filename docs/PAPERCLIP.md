# Paperclip operating model

The founder owns product priorities, budget, and consequential approvals. The CEO coordinates delivery and reports blockers, spending, and milestone evidence.

## Authorized team

| Role | Reports to | Primary deliverable |
| --- | --- | --- |
| CEO | Founder | Company priorities, assigned initiatives, roadmap, executive reports |
| CTO | CEO | Working backend/infrastructure and reviewed technical changes |
| Software Engineer | CTO | Working application features, tests, and implementation evidence |
| Product Lead | CEO | Requirements, acceptance criteria, usability, accessibility, and MVP scope |
| QA & Security Engineer | CEO | Independent test, defect, privacy, security, and release evidence |

Exactly these five Paperclip agents are authorized. The founder remains a human and is not a Paperclip agent. Do not hire additional agents without founder approval.

## Workflow

Create a task with its objective, owner, source links, dependencies, priority, acceptance criteria, deliverables, and verification requirements. Product work leads when requirements are needed; the CTO owns technical approach; implementation belongs to engineering; QA verifies independently; the CEO receives and reports the verified result.

Use least privilege, isolated workspaces, and meaningful commits. Preserve founder and peer changes. Do not create work merely to occupy agents. A task is complete only after its acceptance criteria and review evidence are satisfied.

## Approvals

Routine development, testing, research, and documentation are agent-authorized. Require founder approval before hiring, paid services, production deployment, destructive infrastructure operations, major architecture migrations, publication, legal commitments, production-secret access, or relaxed security permissions.

## Reproducible setup

The portable company package is [`paperclip/company/`](../paperclip/company/). Detailed startup, security, resource, workflow, backup, restore, and troubleshooting instructions are in [Paperclip Company](PAPERCLIP_COMPANY.md). The isolated Paperclip container definition is in [`infra/paperclip/`](../infra/paperclip/).

[Building Loba AI Team](https://chatgpt.com/c/6b22ee86-9498-83eb-8310-0ed9539c44a0)
