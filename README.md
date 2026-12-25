# loba · לא בא

loba is a planned Israeli public transit app. It helps riders decide when to leave, whether they can make a connection, and what to do when a trip changes.

The [mobile frontend](apps/mobile/README.md) includes a runnable Expo shell and Windows setup commands.

| Start here | Covers |
| --- | --- |
| [Product](docs/PRODUCT.md) · [Design](docs/DESIGN.md) | Rider experience and scope |
| [Architecture](docs/ARCHITECTURE.md) · [Transit data](docs/TRANSIT_DATA.md) · [Routing](docs/ROUTING.md) | System design and feasibility |
| [Decisions](docs/DECISIONS.md) | Approved choices and open decisions |
| [API](docs/API.md) · [Testing](docs/TESTING.md) · [Operations](docs/OPERATIONS.md) | Implementation and release |
| [Legal](docs/LEGAL.md) · [Partnerships](docs/PARTNERSHIPS.md) · [Marketing](docs/MARKETING.md) | Privacy, integrations, and launch |
| [Agent instructions](AGENTS.md) · [Paperclip](docs/PAPERCLIP.md) · [Paperclip company](docs/PAPERCLIP_COMPANY.md) | How contributors and the autonomous company work |

## Repository layout

| Directory | Ownership |
| --- | --- |
| apps/mobile/ | Expo / React Native application. App-specific TypeScript lives here. |
| services/backend/ | One Go module boundary for the API and ingestion commands. Private Go packages belong in internal/. |
| services/prediction/ | Reserved for a Python prediction service with importable code in src/loba_prediction/ and its own tests. |
| contracts/openapi/ | Versioned API contracts shared by clients and services. |
| tests/e2e/ and tests/fixtures/ | Cross-component scenarios and synthetic or approved fixtures. Keep component unit tests with their component. |
| infra/ | Shared environment and deployment configuration after infrastructure decisions land. |
| .github/workflows/ | GitHub Actions workflows, added once there are runnable component checks. |
| docs/ | Product, design, engineering, operations, and launch specifications. |

Keep dependency manifests with the component they build. The mobile app manages its npm dependencies locally. Add a root JavaScript workspace when there is a shared JavaScript package or another JavaScript app. Use the Go backend as one module until an independent Go module is needed. Keep Python package configuration at the prediction service root if that service is introduced. Empty directories use Git placeholders.

[Expo monorepo guide](https://docs.expo.dev/guides/monorepos/) · [Go module layout](https://go.dev/doc/modules/layout) · [Python src layout](https://packaging.python.org/en/latest/discussions/src-layout-vs-flat-layout/) · [GitHub Actions workflow layout](https://docs.github.com/en/actions/concepts/workflows-and-actions/workflows)
