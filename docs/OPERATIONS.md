# Operations

Start with local development and staging. Record production topology and actual commands after infrastructure is selected. Keep credentials environment-scoped and out of the repository.

| Signal | Initial response |
| --- | --- |
| Schedule import fails validation | Keep the previous validated schedule, inspect fixture and calendar changes, retry after correction |
| Real-time observation age rises | Check upstream status and ingestion lag, expire stale predictions, verify schedule fallback |
| Route error or latency rises | Correlate by release and data version, isolate the failing boundary, roll back if warranted |
| Privacy control or deletion fails | Contain the affected operation, preserve appropriate evidence, and escalate through the legal owner |

Before a production release, rehearse rollback and restore, verify monitoring and feed fallback, confirm environment-specific configuration, and attach the release evidence for founder approval. Track incidents with timeline, impact, mitigation, and follow-up.
